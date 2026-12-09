import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser, unauthorized } from '@/lib/auth';
import { withOrg } from '@/lib/with-org';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return unauthorized();

    const documents = await withOrg(user.organizationId, (tx) =>
      tx.document.findMany({
        where: { organizationId: user.organizationId },
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: { chunks: true },
          },
        },
      })
    );

    return NextResponse.json({ documents });
  } catch (error: unknown) {
    console.error('Ошибка получения документов:', error);
    return NextResponse.json({ error: 'Ошибка сервера' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getSessionUser(req);
    if (!user) return unauthorized();

    const documentId = new URL(req.url).searchParams.get('id');
    if (!documentId) {
      return NextResponse.json({ error: 'ID документа обязателен' }, { status: 400 });
    }

    const deleted = await withOrg(user.organizationId, (tx) =>
      tx.document.deleteMany({
        where: {
          id: documentId,
          organizationId: user.organizationId,
        },
      })
    );

    if (deleted.count === 0) {
      return NextResponse.json({ error: 'Документ не найден' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error('Ошибка удаления документа:', error);
    return NextResponse.json({ error: 'Ошибка сервера' }, { status: 500 });
  }
}
