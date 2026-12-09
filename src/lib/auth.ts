import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import type { SessionUser } from '@/lib/session-user';
import { getSessionSecret, readSession, SESSION_COOKIE } from '@/lib/session';

export type { SessionUser };

export function unauthorized() {
  return NextResponse.json({ error: 'Требуется вход' }, { status: 401 });
}

export async function getSessionUser(req: NextRequest): Promise<SessionUser | null> {
  const secret = getSessionSecret();
  if (!secret) return null;

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = readSession(token, secret);
  if (!session) return null;

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    include: { organization: { select: { name: true } } },
  });
  if (!user) return null;

  return {
    id: user.id,
    email: user.email,
    organizationId: user.organizationId,
    organizationName: user.organization.name,
  };
}
