import { UserRole, UserStatus } from '@prisma/client';

export interface RequestMetadata {
  userAgent?: string;
  ipAddress?: string;
}

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  role: UserRole;
  type: 'access';
  iat?: number;
  exp?: number;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  emailVerifiedAt: Date | null;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: UserRole;
  status: UserStatus;
  avatarMediaId: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  permissions: string[];
  sessionId: string;
}
