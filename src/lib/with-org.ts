import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

type WithOrgOptions = {
  maxWait?: number;
  timeout?: number;
};

export async function withOrg<T>(
  organizationId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: WithOrgOptions
): Promise<T> {
  if (!organizationId) {
    throw new Error('organizationId сессии пуст');
  }

  return prisma.$transaction(
    async (tx) => {
      // true = SET LOCAL: значение живёт только до конца транзакции и не остаётся на соединении пула.
      await tx.$executeRaw`SELECT set_config('app.organization_id', ${organizationId}, true)`;
      return fn(tx);
    },
    {
      // Удалённый Supabase часто отвечает дольше стандартных 5 с Prisma.
      maxWait: options?.maxWait ?? 10_000,
      timeout: options?.timeout ?? 20_000,
    }
  );
}
