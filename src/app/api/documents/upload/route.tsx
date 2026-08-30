import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { generateEmbeddings } from '@/lib/ai/embedding';
import { UploadRateLimiter, getClientIp } from '@/lib/rate-limit';
import { splitTextIntoChunks } from '@/lib/utils/chunking';

export const runtime = 'nodejs';
export const maxDuration = 120;

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const CHUNK_INSERT_BATCH_SIZE = 50;

export async function POST(req: NextRequest) {
  try {
    await UploadRateLimiter.check(5, getClientIp(req));
  } catch {
    return NextResponse.json(
      { error: 'Слишком много загрузок. Попробуйте через минуту.' },
      { status: 429 }
    );
  }

  try {
    const formData = await req.formData();
    const fileValue = formData.get('file');
    const organizationIdValue = formData.get('organizationId');
    const file = fileValue instanceof File ? fileValue : null;
    const organizationId =
      typeof organizationIdValue === 'string' ? organizationIdValue.trim() : '';

    if (!file || !organizationId) {
      return NextResponse.json(
        { error: 'Файл и organizationId обязательны' },
        { status: 400 }
      );
    }

    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      return NextResponse.json(
        { error: 'Поддерживаются только PDF-файлы' },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'Размер файла не должен превышать 10 МБ' },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Подключаем напрямую обработчик библиотеки в обход инициализационного теста
    // The package entry point runs a browser compatibility check during import.
    // Use the server parser directly to avoid that check in the route.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const pdfParse = require('pdf-parse/lib/pdf-parse.js') as (
      data: Buffer
    ) => Promise<{ text: string }>;
    const pdfData = await pdfParse(buffer);
    const extractedText = pdfData.text;

    if (!extractedText || !extractedText.trim()) {
      return NextResponse.json(
        { error: 'Не удалось извлечь текст из PDF файла' },
        { status: 400 }
      );
    }

    await prisma.organization.upsert({
      where: { id: organizationId },
      update: {},
      create: {
        id: organizationId,
        name: 'Демо Организация',
      },
    });

    const chunksText = splitTextIntoChunks(extractedText, {
      maxChunkSize: 800,
      overlap: 100,
    });
    if (chunksText.length === 0) {
      return NextResponse.json(
        { error: 'После разбиения документа не осталось текстовых фрагментов' },
        { status: 400 }
      );
    }

    const embeddings = await generateEmbeddings(chunksText);
    if (embeddings.length !== chunksText.length) {
      throw new Error('Количество эмбеддингов не совпадает с количеством чанков');
    }

    // Интерактивные транзакции плохо живут с PgBouncer в transaction mode,
    // поэтому создаём документ и батчим чанки, а при ошибке откатываем документ.
    const document = await prisma.document.create({
      data: {
        title: file.name,
        fileType: 'PDF',
        organizationId,
      },
    });

    try {
      for (let i = 0; i < chunksText.length; i += CHUNK_INSERT_BATCH_SIZE) {
        const batchEnd = Math.min(i + CHUNK_INSERT_BATCH_SIZE, chunksText.length);
        const values = [];

        for (let chunkIndex = i; chunkIndex < batchEnd; chunkIndex++) {
          const embedding = embeddings[chunkIndex];
          if (!embedding || embedding.some((value) => !Number.isFinite(value))) {
            throw new Error('Получен некорректный эмбеддинг для фрагмента документа');
          }

          values.push(
            Prisma.sql`(gen_random_uuid(), ${document.id}, ${chunksText[chunkIndex]}, ${`[${embedding.join(',')}]`}::vector, NOW())`
          );
        }

        await prisma.$executeRaw`
          INSERT INTO "DocumentChunk" ("id", "documentId", "content", "embedding", "createdAt")
          VALUES ${Prisma.join(values)};
        `;
      }
    } catch (insertError) {
      await prisma.document.delete({ where: { id: document.id } }).catch(() => undefined);
      throw insertError;
    }

    return NextResponse.json({
      success: true,
      documentId: document.id,
      chunksCount: chunksText.length,
    });
  } catch (error: unknown) {
    console.error('Ошибка при обработке PDF:', error);
    return NextResponse.json(
      { error: 'Внутренняя ошибка сервера при обработке файла' },
      { status: 500 }
    );
  }
}
