import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, UserRole, UserStatus } from '@prisma/client';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MESSAGE,
  PASSWORD_MIN_LENGTH,
  PASSWORD_PATTERN,
} from '../src/modules/auth/auth.constants';
import { PasswordService } from '../src/modules/auth/services/password.service';
import { seedRbac } from '../src/modules/auth/rbac.seed';

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required');
  }

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const firstName = process.env.ADMIN_FIRST_NAME?.trim();
  const lastName = process.env.ADMIN_LAST_NAME?.trim();

  if (!email || !password || !firstName || !lastName) {
    throw new Error(
      'ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_FIRST_NAME and ADMIN_LAST_NAME are required to bootstrap an admin account',
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('ADMIN_EMAIL must be a valid email address');
  }
  if (
    password.length < PASSWORD_MIN_LENGTH ||
    password.length > PASSWORD_MAX_LENGTH ||
    !PASSWORD_PATTERN.test(password)
  ) {
    throw new Error(PASSWORD_MESSAGE);
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    await seedRbac(prisma);
    const superAdminRole = await prisma.role.findUniqueOrThrow({
      where: { slug: 'super_admin' },
      select: { id: true },
    });
    const passwordHash = await new PasswordService().hash(password);
    const now = new Date();

    const user = await prisma.$transaction(async (tx) => {
      const admin = await tx.user.upsert({
        where: { email },
        create: {
          email,
          passwordHash,
          firstName,
          lastName,
          role: UserRole.ADMIN,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: now,
        },
        update: {
          passwordHash,
          firstName,
          lastName,
          role: UserRole.ADMIN,
          status: UserStatus.ACTIVE,
          deletedAt: null,
          emailVerifiedAt: now,
        },
        select: { id: true, email: true },
      });

      await tx.userRoleAssignment.upsert({
        where: { userId_roleId: { userId: admin.id, roleId: superAdminRole.id } },
        create: { userId: admin.id, roleId: superAdminRole.id },
        update: {},
      });

      return admin;
    });

    console.log(`Administrative account ready: ${user.email} (${user.id})`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('Admin bootstrap failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
