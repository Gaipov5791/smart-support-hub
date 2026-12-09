import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { generateEmbeddings } from '@/lib/ai/embedding';
import { getSessionUser, unauthorized } from '@/lib/auth';
import { UploadRateLimiter, getClientIp } from '@/lib/rate-limit';
import { withOrg } from '@/lib/with-org';
import { splitTextIntoChunks } from '@/lib/utils/chunking';
import { detectFileType, extractTextFromBuffer } from '@/lib/utils/extract-text';

export const runtime = 'nodejs';
export const maxDuration = 120;

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const CHUNK_INSERT_BATCH_SIZE = 50;

function isAiRateLimit(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as {
    statusCode?: number;
    message?: string;
    lastError?: { statusCode?: number; message?: string };
  };
  if (candidate.statusCode === 429 || candidate.lastError?.statusCode === 429) return true;
  const message = `${candidate.message ?? ''} ${candidate.lastError?.message ?? ''}`;
  return /quota|rate limit|resource_exhausted/i.test(message);
}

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
    const user = await getSessionUser(req);
    if (!user) return unauthorized();

    const formData = await req.formData();
    const fileValue = formData.get('file');
    const file = fileValue instanceof File ? fileValue : null;

    if (!file) {
      return NextResponse.json({ error: 'Файл обязателен' }, { status: 400 });
    }

    const fileType = detectFileType(file);
    if (!fileType) {
      return NextResponse.json(
        { error: 'Поддерживаются только PDF и DOCX файлы' },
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
    const extractedText = await extractTextFromBuffer(buffer, fileType);

    if (!extractedText || !extractedText.trim()) {
      return NextResponse.json(
        { error: `Не удалось извлечь текст из ${fileType} файла` },
        { status: 400 }
      );
    }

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

    const document = await withOrg(user.organizationId, async (tx) => {
      const created = await tx.document.create({
        data: {
          title: file.name,
          fileType,
          organizationId: user.organizationId,
        },
      });

      for (let i = 0; i < chunksText.length; i += CHUNK_INSERT_BATCH_SIZE) {
        const batchEnd = Math.min(i + CHUNK_INSERT_BATCH_SIZE, chunksText.length);
        const values = [];

        for (let chunkIndex = i; chunkIndex < batchEnd; chunkIndex++) {
          const embedding = embeddings[chunkIndex];
          if (!embedding || embedding.some((value) => !Number.isFinite(value))) {
            throw new Error('Получен некорректный эмбеддинг для фрагмента документа');
          }

          values.push(
            Prisma.sql`(gen_random_uuid(), ${created.id}, ${user.organizationId}, ${chunksText[chunkIndex]}, ${`[${embedding.join(',')}]`}::vector, NOW())`
          );
        }

        await tx.$executeRaw`
          INSERT INTO "DocumentChunk" ("id", "documentId", "organizationId", "content", "embedding", "createdAt")
          VALUES ${Prisma.join(values)};
        `;
      }

      return created;
    }, { maxWait: 15_000, timeout: 120_000 });

    return NextResponse.json({
      success: true,
      documentId: document.id,
      chunksCount: chunksText.length,
    });
  } catch (error: unknown) {
    console.error('Ошибка при обработке документа:', error);
    if (isAiRateLimit(error)) {
      return NextResponse.json(
        { error: 'Лимит Gemini на эмбеддинги исчерпан. Повторите через минуту.' },
        { status: 429 }
      );
    }
    return NextResponse.json(
      { error: 'Внутренняя ошибка сервера при обработке файла' },
      { status: 500 }
    );
  }
}
