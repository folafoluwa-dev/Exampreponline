import { Prisma } from '@prisma/client';
import { ALL_PERMISSION_KEYS, PERMISSION_DEFINITIONS, SYSTEM_ROLES } from './rbac.constants';

export async function seedRbac(prisma: Prisma.TransactionClient): Promise<void> {
  for (const permission of PERMISSION_DEFINITIONS) {
    await prisma.permission.upsert({
      where: { key: permission.key },
      create: permission,
      update: {
        name: permission.name,
        description: permission.description,
        category: permission.category,
      },
    });
  }

  for (const role of SYSTEM_ROLES) {
    await prisma.role.upsert({
      where: { slug: role.slug },
      create: {
        slug: role.slug,
        name: role.name,
        description: role.description,
        isSystem: true,
      },
      update: {
        name: role.name,
        description: role.description,
        isSystem: true,
      },
    });
  }

  const permissions = await prisma.permission.findMany({
    where: { key: { in: [...ALL_PERMISSION_KEYS] } },
    select: { id: true, key: true },
  });
  const permissionIdByKey = new Map(
    permissions.map((permission) => [permission.key, permission.id]),
  );

  const roles = await prisma.role.findMany({
    where: { slug: { in: SYSTEM_ROLES.map((role) => role.slug) } },
    select: { id: true, slug: true },
  });
  const roleIdBySlug = new Map(roles.map((role) => [role.slug, role.id]));

  const rolePermissions: Array<{ roleId: string; permissionId: string }> = [];
  for (const role of SYSTEM_ROLES) {
    const roleId = roleIdBySlug.get(role.slug);
    if (!roleId) {
      continue;
    }
    for (const permissionKey of role.permissions) {
      const permissionId = permissionIdByKey.get(permissionKey);
      if (permissionId) {
        rolePermissions.push({ roleId, permissionId });
      }
    }
  }

  if (rolePermissions.length > 0) {
    await prisma.rolePermission.createMany({
      data: rolePermissions,
      skipDuplicates: true,
    });
  }
}
