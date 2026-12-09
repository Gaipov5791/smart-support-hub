import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { verifyPassword } from '@/lib/password';
import {
  getSessionSecret,
  SESSION_COOKIE,
  sessionCookieOptions,
  signSession,
} from '@/lib/session';

export const runtime = 'nodejs';

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export async function POST(req: NextRequest) {
  try {
    const secret = getSessionSecret();
    if (!secret) {
      console.error('SESSION_SECRET не задан или короче 16 символов');
      return NextResponse.json({ error: 'Ошибка сервера' }, { status: 500 });
    }

    const body: unknown = await req.json().catch(() => null);
    const email =
      body && typeof body === 'object' && 'email' in body && typeof body.email === 'string'
        ? body.email.trim().toLowerCase()
        : '';
    const password =
      body && typeof body === 'object' && 'password' in body && typeof body.password === 'string'
        ? body.password
        : '';

    if (!email || !password || email.length > 200 || password.length > 200) {
      return NextResponse.json({ error: 'Неверный email или пароль' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: { organization: { select: { name: true } } },
    });

    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return NextResponse.json({ error: 'Неверный email или пароль' }, { status: 401 });
    }

    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        organizationId: user.organizationId,
        organizationName: user.organization.name,
      },
    });
    response.cookies.set(
      SESSION_COOKIE,
      signSession(user.id, secret),
      sessionCookieOptions(SESSION_MAX_AGE_SECONDS)
    );
    return response;
  } catch (error: unknown) {
    console.error('Ошибка входа:', error);
    return NextResponse.json({ error: 'Ошибка сервера' }, { status: 500 });
  }
}
