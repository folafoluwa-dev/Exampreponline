import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  TeacherVerificationStatus,
  UserRole,
  UserStatus,
  VerificationDocumentStatus,
} from '@prisma/client';
import {
  publicUserSelect,
  toUserWithPermissions,
  userWithPermissionsSelect,
} from '../../common/utils/user-select';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateAdminDto,
  ReviewTeacherDto,
  UpdateUserRolesDto,
  UpdateUserStatusDto,
} from './dto/admin-users.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { AdminUpdateUserDto } from './dto/admin-users.dto';
import { PasswordService } from '../auth/services/password.service';
import { AuditService } from '../audit/audit.service';
import { Request } from 'express';

export interface UserSessionSummary {
  id: string;
  current: boolean;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: Date;
  lastUsedAt: Date | null;
  expiresAt: Date;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly audit: AuditService,
  ) {}

  async getMe(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: userWithPermissionsSelect,
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return toUserWithPermissions(user);
  }

  async updateMe(userId: string, dto: UpdateMeDto) {
    const existing = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    const data: Prisma.UserUpdateInput = {};
    if (dto.firstName !== undefined) {
      data.firstName = dto.firstName;
    }
    if (dto.lastName !== undefined) {
      data.lastName = dto.lastName;
    }
    if (dto.phone !== undefined) {
      data.phone = dto.phone;
    }

    try {
      await this.prisma.user.update({ where: { id: userId }, data });
    } catch (error) {
      this.rethrowUniqueConflict(error);
    }

    return this.getMe(userId);
  }

  async deleteMe(userId: string): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.user.findFirst({
        where: { id: userId, deletedAt: null },
        select: { id: true },
      });
      if (!existing) {
        throw new NotFoundException('User not found');
      }

      await tx.user.update({
        where: { id: userId },
        data: {
          deletedAt: now,
          status: UserStatus.DISABLED,
          passwordHash: null,
        },
      });
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'ACCOUNT_DELETED' },
      });
      await tx.authToken.updateMany({
        where: { userId, usedAt: null },
        data: { usedAt: now },
      });
    });
  }

  async listSessions(userId: string, currentSessionId: string): Promise<UserSessionSummary[]> {
    const now = new Date();
    const tokens = await this.prisma.refreshToken.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: {
        familyId: true,
        createdAt: true,
        revokedAt: true,
        expiresAt: true,
        userAgent: true,
        ipAddress: true,
        lastUsedAt: true,
      },
    });

    const sessions = new Map<string, UserSessionSummary & { active: boolean }>();
    for (const token of tokens) {
      const existing = sessions.get(token.familyId);
      const active = token.revokedAt === null && token.expiresAt > now;
      if (!existing) {
        sessions.set(token.familyId, {
          id: token.familyId,
          current: token.familyId === currentSessionId,
          userAgent: token.userAgent,
          ipAddress: token.ipAddress,
          createdAt: token.createdAt,
          lastUsedAt: token.lastUsedAt,
          expiresAt: token.expiresAt,
          active,
        });
      } else {
        existing.userAgent = token.userAgent ?? existing.userAgent;
        existing.ipAddress = token.ipAddress ?? existing.ipAddress;
        if (active) {
          existing.active = true;
          existing.lastUsedAt = token.lastUsedAt ?? existing.lastUsedAt;
          existing.expiresAt = token.expiresAt;
        }
      }
    }

    return [...sessions.values()]
      .filter((session) => session.active)
      .map(({ active: _active, ...session }) => {
        void _active;
        return session;
      });
  }

  async revokeSession(
    userId: string,
    sessionId: string,
    currentSessionId: string,
  ): Promise<{ id: string; current: boolean }> {
    const now = new Date();
    const result = await this.prisma.refreshToken.updateMany({
      where: {
        userId,
        familyId: sessionId,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        revokedAt: now,
        revokedReason:
          sessionId === currentSessionId ? 'USER_LOGOUT_SESSION' : 'USER_REVOKED_SESSION',
      },
    });

    if (result.count === 0) {
      throw new NotFoundException('Session not found');
    }

    return { id: sessionId, current: sessionId === currentSessionId };
  }

  async createAdmin(actorId: string, dto: CreateAdminDto) {
    void actorId;
    const now = new Date();
    const passwordHash = await this.passwordService.hash(dto.password);
    const roleIds = await this.resolveStaffRoles(dto.staffRoleSlugs ?? []);

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email: dto.email,
            passwordHash,
            firstName: dto.firstName,
            lastName: dto.lastName,
            role: UserRole.ADMIN,
            status: UserStatus.ACTIVE,
            emailVerifiedAt: now,
          },
          select: { id: true },
        });

        if (roleIds.length > 0) {
          await tx.userRoleAssignment.createMany({
            data: roleIds.map((roleId) => ({ userId: user.id, roleId })),
            skipDuplicates: true,
          });
        }
        return user;
      });

      return this.getAdminUser(created.id);
    } catch (error) {
      this.rethrowUniqueConflict(error);
      throw error;
    }
  }

  async listUsers(query: ListUsersQueryDto) {
    const where: Prisma.UserWhereInput = { deletedAt: null };
    if (query.search) {
      const search = query.search.trim();
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (query.role) {
      where.role = query.role;
    }
    if (query.status) {
      where.status = query.status;
    }

    const skip = (query.page - 1) * query.limit;
    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        select: { ...userWithPermissionsSelect, deletedAt: true },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: users.map((user) => {
        const { deletedAt: _deletedAt, ...visible } = user;
        void _deletedAt;
        return toUserWithPermissions(visible);
      }),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async getAdminUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { ...userWithPermissionsSelect, deletedAt: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    const { deletedAt, ...visible } = user;
    return { ...toUserWithPermissions(visible), deletedAt };
  }

  async updateUser(actorId: string, userId: string, dto: AdminUpdateUserDto) {
    void actorId;
    await this.ensureUserExists(userId);

    const data: Prisma.UserUpdateInput = {};
    if (dto.firstName !== undefined) {
      data.firstName = dto.firstName;
    }
    if (dto.lastName !== undefined) {
      data.lastName = dto.lastName;
    }
    if (dto.phone !== undefined) {
      data.phone = dto.phone;
    }

    try {
      await this.prisma.user.update({ where: { id: userId }, data });
    } catch (error) {
      this.rethrowUniqueConflict(error);
    }

    return this.getAdminUser(userId);
  }

  async updateUserStatus(actorId: string, userId: string, dto: UpdateUserStatusDto) {
    if (actorId === userId) {
      throw new ForbiddenException('You cannot change your own account status');
    }
    await this.ensureUserExists(userId);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { status: dto.status },
      });
      if (dto.status !== UserStatus.ACTIVE) {
        await tx.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: now, revokedReason: `ACCOUNT_${dto.status}` },
        });
      }
    });

    return this.getAdminUser(userId);
  }

  async updateUserRoles(actorId: string, userId: string, dto: UpdateUserRolesDto) {
    if (actorId === userId) {
      throw new ForbiddenException('You cannot modify your own roles or permissions');
    }
    if (dto.role === undefined && dto.staffRoleSlugs === undefined) {
      throw new BadRequestException('Provide role or staffRoleSlugs to update');
    }

    await this.ensureUserExists(userId);
    const roleIds =
      dto.staffRoleSlugs !== undefined
        ? await this.resolveStaffRoles(dto.staffRoleSlugs)
        : undefined;
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      if (dto.role !== undefined) {
        await tx.user.update({
          where: { id: userId },
          data: { role: dto.role },
        });
      }

      if (roleIds !== undefined) {
        await tx.userRoleAssignment.deleteMany({ where: { userId } });
        if (roleIds.length > 0) {
          await tx.userRoleAssignment.createMany({
            data: roleIds.map((roleId) => ({ userId, roleId })),
            skipDuplicates: true,
          });
        }
      } else if (dto.role !== undefined && dto.role !== UserRole.ADMIN) {
        await tx.userRoleAssignment.deleteMany({ where: { userId } });
      }

      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'ROLES_CHANGED' },
      });
    });

    return this.getAdminUser(userId);
  }

  async reviewTeacher(actorId: string, userId: string, dto: ReviewTeacherDto, request: Request) {
    const teacher = await this.prisma.teacherProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        verificationStatus: true,
        identityLegalName: true,
        identityDocumentType: true,
        verificationSubmittedAt: true,
      },
    });
    if (!teacher) {
      throw new NotFoundException('Teacher profile not found for this user');
    }
    if (
      teacher.verificationStatus !== TeacherVerificationStatus.PENDING &&
      teacher.verificationStatus !== TeacherVerificationStatus.UNDER_REVIEW
    ) {
      throw new ConflictException('Teacher must submit or resubmit an application before review');
    }
    if (!teacher.verificationSubmittedAt) {
      throw new ConflictException('Teacher must submit or resubmit an application before review');
    }
    if (dto.status === TeacherVerificationStatus.REJECTED && !dto.rejectionReason) {
      throw new BadRequestException('rejectionReason is required when rejecting a teacher');
    }
    if (dto.status === TeacherVerificationStatus.VERIFIED) {
      if (!teacher.identityLegalName || !teacher.identityDocumentType) {
        throw new BadRequestException('Teacher identity details are required before approval');
      }
      const identityDocuments = await this.prisma.teacherVerificationDocument.count({
        where: { teacherProfileId: teacher.id, documentType: 'IDENTITY' },
      });
      if (!identityDocuments) {
        throw new BadRequestException(
          'An identity document is required before approving a teacher',
        );
      }
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const profile = await tx.teacherProfile.update({
        where: { id: teacher.id },
        data: {
          verificationStatus: dto.status,
          verifiedAt: dto.status === TeacherVerificationStatus.VERIFIED ? now : null,
          verifiedById: dto.status === TeacherVerificationStatus.VERIFIED ? actorId : null,
          reviewedAt: now,
          reviewNotes: dto.rejectionReason ?? null,
          rejectionReason:
            dto.status === TeacherVerificationStatus.REJECTED
              ? (dto.rejectionReason ?? null)
              : null,
        },
        select: {
          userId: true,
          verificationStatus: true,
          verifiedAt: true,
          verifiedById: true,
          rejectionReason: true,
        },
      });

      if (dto.status === TeacherVerificationStatus.REJECTED) {
        await tx.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: now, revokedReason: 'TEACHER_VERIFICATION_REJECTED' },
        });
      }

      await tx.teacherVerificationDocument.updateMany({
        where: { teacherProfileId: teacher.id },
        data: {
          status:
            dto.status === TeacherVerificationStatus.VERIFIED
              ? VerificationDocumentStatus.APPROVED
              : VerificationDocumentStatus.REJECTED,
          reviewedById: actorId,
          reviewedAt: now,
          reviewNotes: dto.rejectionReason ?? null,
        },
      });

      await this.audit.record(
        {
          actorId,
          action: `teacher.verification_${dto.status.toLowerCase()}`,
          entityType: 'TeacherProfile',
          entityId: teacher.id,
          metadata: { status: dto.status },
          request,
        },
        tx,
      );

      return profile;
    });

    return updated;
  }

  async findPublicUserByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
      select: publicUserSelect,
    });
  }

  private async ensureUserExists(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
  }

  private async resolveStaffRoles(slugs: string[]): Promise<string[]> {
    const uniqueSlugs = [...new Set(slugs)];
    if (uniqueSlugs.length === 0) {
      return [];
    }
    const roles = await this.prisma.role.findMany({
      where: { slug: { in: uniqueSlugs } },
      select: { id: true, slug: true },
    });
    if (roles.length !== uniqueSlugs.length) {
      throw new BadRequestException('One or more staff roles are invalid');
    }
    return roles.map((role) => role.id);
  }

  private rethrowUniqueConflict(error: unknown): void {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException('A user with this email or phone already exists');
    }
  }
}
