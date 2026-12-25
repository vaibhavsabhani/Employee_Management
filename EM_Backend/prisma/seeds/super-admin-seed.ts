import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

export async function seedSuperAdmin() {
  const firstName = process.env.SEED_SUPER_ADMIN_FIRST_NAME?.trim();
  const lastName = process.env.SEED_SUPER_ADMIN_LAST_NAME?.trim();
  const email = process.env.SEED_SUPER_ADMIN_EMAIL?.trim();
  const password = process.env.SEED_SUPER_ADMIN_PASSWORD;

  if (!firstName || !lastName || !email || !password?.trim()) {
    throw new Error(
      'Set SEED_SUPER_ADMIN_FIRST_NAME, SEED_SUPER_ADMIN_LAST_NAME, SEED_SUPER_ADMIN_EMAIL, and SEED_SUPER_ADMIN_PASSWORD in EM_Backend/.env',
    );
  }

  const superAdminRole = await prisma.role.findUnique({
    where: { name: 'super_admin' },
  });

  if (!superAdminRole) {
    throw new Error('super_admin role not found');
  }

  const existing = await prisma.user.findUnique({
    where: { email },
  });

  if (existing) {
    console.log('✅ Super admin already exists');
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  await prisma.user.create({
    data: {
      firstName,
      lastName,
      email,
      password: hashedPassword,
      roleId: superAdminRole.id,
      isActive: true,
    },
  });

  console.log('✅ Super admin seeded');
}
