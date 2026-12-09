import { PrismaClient } from '@prisma/client';
import { DEMO_ACCOUNTS } from '../src/lib/demo-accounts';
import { hashPassword } from '../src/lib/password';

const prisma = new PrismaClient();

async function main() {
  for (const account of DEMO_ACCOUNTS) {
    await prisma.organization.upsert({
      where: { id: account.organizationId },
      update: { name: account.organizationName },
      create: {
        id: account.organizationId,
        name: account.organizationName,
      },
    });

    const passwordHash = await hashPassword(account.password);
    await prisma.user.upsert({
      where: { email: account.email },
      update: {
        name: account.name,
        passwordHash,
        organizationId: account.organizationId,
      },
      create: {
        email: account.email,
        name: account.name,
        passwordHash,
        organizationId: account.organizationId,
      },
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
