import { Prisma } from '@prisma/client';

export const publicUserSelect = {
  id: true,
  email: true,
  emailVerifiedAt: true,
  firstName: true,
  lastName: true,
  phone: true,
  role: true,
  status: true,
  avatarMediaId: true,
  avatar: { select: { publicUrl: true } },
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export const userWithPermissionsSelect = {
  ...publicUserSelect,
  roleAssignments: {
    select: {
      role: {
        select: {
          permissions: {
            select: {
              permission: { select: { key: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.UserSelect;

type PublicUserRow = Prisma.UserGetPayload<{ select: typeof publicUserSelect }>;
export type PublicUser = PublicUserRow & { avatarUrl?: string | null };

export interface PermissionAssignmentShape {
  roleAssignments: Array<{
    role: {
      permissions: Array<{ permission: { key: string } }>;
    };
  }>;
}

export function collectPermissions(user: PermissionAssignmentShape): string[] {
  const permissions = new Set<string>();
  for (const assignment of user.roleAssignments) {
    for (const rolePermission of assignment.role.permissions) {
      permissions.add(rolePermission.permission.key);
    }
  }
  return [...permissions].sort();
}

export function toPublicUser(user: PublicUserRow): PublicUser {
  return {
    id: user.id,
    email: user.email,
    emailVerifiedAt: user.emailVerifiedAt,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    role: user.role,
    status: user.status,
    avatarMediaId: user.avatarMediaId,
    avatar: user.avatar,
    avatarUrl: user.avatar?.publicUrl ?? null,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function toUserWithPermissions(
  user: PublicUserRow & PermissionAssignmentShape,
): PublicUser & { permissions: string[] } {
  return {
    ...toPublicUser(user),
    permissions: collectPermissions(user),
  };
}
