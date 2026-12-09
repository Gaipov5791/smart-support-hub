import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { SESSION_COOKIE, signSession } from '@/lib/session';

const SESSION_SECRET = 'test-session-secret';
const SESSION_USER_ID = 'user-a';
const SESSION_ORG_ID = 'demo-org-123';

const mocks = vi.hoisted(() => {
  const findUnique = vi.fn();
  const findMany = vi.fn();
  const deleteMany = vi.fn();
  const executeRaw = vi.fn();
  const transaction = vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
    fn({
      $executeRaw: executeRaw,
      document: { findMany, deleteMany },
    })
  );
  return { findUnique, findMany, deleteMany, executeRaw, transaction };
});

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findUnique: mocks.findUnique },
    $transaction: mocks.transaction,
  },
}));

import { DELETE, GET } from './route';

function sessionRequest(path: string) {
  return new NextRequest(`http://localhost${path}`, {
    headers: {
      cookie: `${SESSION_COOKIE}=${signSession(SESSION_USER_ID, SESSION_SECRET)}`,
    },
  });
}

beforeEach(() => {
  process.env.SESSION_SECRET = SESSION_SECRET;
  mocks.findUnique.mockReset();
  mocks.findMany.mockReset();
  mocks.deleteMany.mockReset();
  mocks.executeRaw.mockReset();
  mocks.transaction.mockClear();
  mocks.findUnique.mockResolvedValue({
    id: SESSION_USER_ID,
    email: 'company-a@demo.local',
    organizationId: SESSION_ORG_ID,
    organization: { name: 'Компания А' },
  });
  mocks.findMany.mockResolvedValue([]);
  mocks.deleteMany.mockResolvedValue({ count: 1 });
});

describe('document routes', () => {
  it('returns 401 for GET and DELETE without a session cookie', async () => {
    const listResponse = await GET(new NextRequest('http://localhost/api/documents'));
    const deleteResponse = await DELETE(
      new NextRequest('http://localhost/api/documents?id=doc-1', { method: 'DELETE' })
    );

    expect(listResponse.status).toBe(401);
    expect(deleteResponse.status).toBe(401);
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.findMany).not.toHaveBeenCalled();
    expect(mocks.deleteMany).not.toHaveBeenCalled();
  });

  it('lists documents for the session organization and ignores a client organizationId', async () => {
    const response = await GET(
      sessionRequest('/api/documents?organizationId=company-b')
    );

    expect(response.status).toBe(200);
    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: SESSION_ORG_ID },
      })
    );
    expect(mocks.executeRaw.mock.calls.flat()).toContain(SESSION_ORG_ID);
  });

  it('deletes only a document that belongs to the session organization', async () => {
    const response = await DELETE(
      sessionRequest('/api/documents?id=doc-1&organizationId=company-b')
    );

    expect(response.status).toBe(200);
    expect(mocks.deleteMany).toHaveBeenCalledWith({
      where: { id: 'doc-1', organizationId: SESSION_ORG_ID },
    });
    expect(mocks.executeRaw.mock.calls.flat()).toContain(SESSION_ORG_ID);
  });
});
