import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// GET: Получить список всех документов организации
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const organizationId = searchParams.get('organizationId') || 'demo-org-123';

    const documents = await prisma.document.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: { chunks: true },
        },
      },
    });

    return NextResponse.json({ documents });
  } catch (error: unknown) {
    console.error('Ошибка получения документов:', error);
    return NextResponse.json({ error: 'Ошибка сервера' }, { status: 500 });
  }
}

// DELETE: Каскадное удаление документа и его векторных чанков
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const documentId = searchParams.get('id');

    if (!documentId) {
      return NextResponse.json({ error: 'ID документа обязателен' }, { status: 400 });
    }

    // Векторы в DocumentChunk удалятся автоматически благодаря ON DELETE CASCADE в Prisma
    await prisma.document.delete({
      where: { id: documentId },
    });

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error('Ошибка удаления документа:', error);
    return NextResponse.json({ error: 'Ошибка сервера' }, { status: 500 });
  }
}