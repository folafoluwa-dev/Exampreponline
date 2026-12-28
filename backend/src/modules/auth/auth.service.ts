import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  AuthTokenType,
  Prisma,
  TeacherVerificationStatus,
  UserRole,
  UserStatus,
} from '@prisma/client';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  AccessTokenPayload,
  AuthenticatedUser,
  RequestMetadata,
} from '../../common/interfaces/authenticated-user.interface';
import { isUuid } from '../../common/utils/uuid';
import {
  publicUserSelect,
  toPublicUser,
  toUserWithPermissions,
  userWithPermissionsSelect,
} from '../../common/utils/user-select';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResendVerificationDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from './dto/auth.dto';
import { AuthEmailService } from './services/auth-email.service';
import { PasswordService } from './services/password.service';

const GENERIC_RECOVERY_MESSAGE =
  'If an account with that email address exists, a password reset email has been sent.';
const GENERIC_VERIFICATION_MESSAGE =
  'If an unverified account with that email address exists, a verification email has been sent.';
const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';
const INVALID_REFRESH_MESSAGE = 'Invalid or expired refresh token';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: Date;
  refreshTokenExpiresAt: Date;
}

export interface AuthSessionResult {
  user: ReturnType<typeof toUserWithPermissions>;
  tokens: AuthTokens;
}

const refreshUserSelect = {
  ...userWithPermissionsSelect,
  deletedAt: true,
} satisfies Prisma.UserSelect;

type RefreshUser = Prisma.UserGetPayload<{ select: typeof refreshUserSelect }>;

class ConcurrentRefreshError extends Error {
  constructor(
    readonly userId: string,
    readonly familyId: string,
  ) {
    super('Concurrent refresh token rotation');
  }
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly accessTtlSeconds: number;
  private readonly refreshTtlDays: number;
  private readonly emailVerificationTtlHours: number;
  private readonly passwordResetTtlMinutes: number;

  constructor(
    private readonly prisma: PrismaService,
    configService: ConfigService,
    private readonly passwordService: PasswordService,
    private readonly emailService: AuthEmailService,
    private readonly jwtService: JwtService,
  ) {
    this.accessTtlSeconds = configService.getOrThrow<number>('auth.accessTtlSeconds');
    this.refreshTtlDays = configService.getOrThrow<number>('auth.refreshTtlDays');
    this.emailVerificationTtlHours = configService.getOrThrow<number>(
      'auth.emailVerificationTtlHours',
    );
    this.passwordResetTtlMinutes = configService.getOrThrow<number>('auth.passwordResetTtlMinutes');
  }

  async register(
    dto: RegisterDto,
  ): Promise<{ message: string; user: ReturnType<typeof toPublicUser> }> {
    const role = dto.role ?? UserRole.STUDENT;
    const now = new Date();
    const passwordHash = await this.passwordService.hash(dto.password);
    const verificationToken = this.generateOpaqueToken();
    const tokenHash = this.hashOpaqueToken(verificationToken);
    const expiresAt = this.addHours(now, this.emailVerificationTtlHours);

    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const profile =
          role === UserRole.STUDENT
            ? { studentProfile: { create: {} } }
            : {
                teacherProfile: {
                  create: {
                    verificationStatus: TeacherVerificationStatus.PENDING,
                    verificationSubmittedAt: now,
                  },
                },
              };

        const created = await tx.user.create({
          data: {
            email: dto.email,
            passwordHash,
            firstName: dto.firstName,
            lastName: dto.lastName,
            phone: dto.phone ?? null,
            role,
            status: UserStatus.PENDING_VERIFICATION,
            ...profile,
          },
          select: publicUserSelect,
        });

        await tx.authToken.create({
          data: {
            userId: created.id,
            type: AuthTokenType.EMAIL_VERIFICATION,
            tokenHash,
            expiresAt,
          },
        });

        return created;
      });

      try {
        await this.emailService.sendVerificationEmail({
          to: user.email,
          firstName: user.firstName,
          token: verificationToken,
          expiresAt,
        });
      } catch (error) {
        this.logger.error(`Failed to send verification email for user ${user.id}`, error);
      }

      return {
        message: 'Registration successful. Please check your email to verify your account.',
        user,
      };
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException('An account with this email or phone already exists');
      }
      throw error;
    }
  }

  async login(dto: LoginDto, metadata: RequestMetadata): Promise<AuthSessionResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: {
        ...userWithPermissionsSelect,
        passwordHash: true,
        deletedAt: true,
      },
    });

    const passwordValid = await this.passwordService.verify(user?.passwordHash, dto.password);
    if (!user || !passwordValid) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    if (
      user.deletedAt ||
      user.status === UserStatus.DISABLED ||
      user.status === UserStatus.SUSPENDED
    ) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    if (user.status === UserStatus.PENDING_VERIFICATION) {
      throw new ForbiddenException('Please verify your email address before logging in');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const now = new Date();
    const familyId = randomUUID();
    const refreshToken = this.generateOpaqueToken();
    const refreshTokenHash = this.hashOpaqueToken(refreshToken);
    const refreshTokenExpiresAt = this.addDays(now, this.refreshTtlDays);

    await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: refreshTokenHash,
          familyId,
          expiresAt: refreshTokenExpiresAt,
          userAgent: metadata.userAgent ?? null,
          ipAddress: metadata.ipAddress ?? null,
        },
      });
      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: now },
      });
    });

    const accessToken = await this.signAccessToken(user.id, familyId, user.role);
    return {
      user: { ...toUserWithPermissions(user), lastLoginAt: now },
      tokens: {
        accessToken,
        refreshToken,
        accessTokenExpiresAt: this.addSeconds(now, this.accessTtlSeconds),
        refreshTokenExpiresAt,
      },
    };
  }

  async logout(input: { refreshToken?: string; accessToken?: string }): Promise<void> {
    let familyId: string | undefined;
    let userId: string | undefined;

    if (input.refreshToken) {
      const token = await this.prisma.refreshToken.findUnique({
        where: { tokenHash: this.hashOpaqueToken(input.refreshToken) },
        select: { familyId: true, userId: true },
      });
      if (token) {
        familyId = token.familyId;
        userId = token.userId;
      }
    }

    if (!familyId && input.accessToken) {
      try {
        const payload = await this.jwtService.verifyAsync<AccessTokenPayload>(input.accessToken);
        if (payload.type === 'access' && isUuid(payload.sid) && isUuid(payload.sub)) {
          familyId = payload.sid;
          userId = payload.sub;
        }
      } catch {
        // Logout is idempotent; an expired/invalid access token does not prevent clearing cookies.
      }
    }

    if (!familyId || !userId) {
      return;
    }

    await this.prisma.refreshToken.updateMany({
      where: { familyId, userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'LOGOUT' },
    });
  }

  async refresh(
    rawRefreshToken: string | undefined,
    metadata: RequestMetadata,
  ): Promise<AuthSessionResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException(INVALID_REFRESH_MESSAGE);
    }

    const tokenHash = this.hashOpaqueToken(rawRefreshToken);
    const now = new Date();
    let outcome:
      | { kind: 'invalid' | 'reuse' | 'expired' | 'inactive' }
      | {
          kind: 'ok';
          user: RefreshUser;
          familyId: string;
          refreshToken: string;
          refreshTokenExpiresAt: Date;
        };

    try {
      outcome = await this.prisma.$transaction(async (tx) => {
        const existing = await tx.refreshToken.findUnique({
          where: { tokenHash },
          include: {
            user: {
              select: refreshUserSelect,
            },
          },
        });

        if (!existing) {
          return { kind: 'invalid' as const };
        }

        if (existing.revokedAt) {
          await tx.refreshToken.updateMany({
            where: { familyId: existing.familyId, revokedAt: null },
            data: { revokedAt: now, revokedReason: 'REFRESH_TOKEN_REUSE' },
          });
          return { kind: 'reuse' as const };
        }

        if (existing.expiresAt <= now) {
          await tx.refreshToken.updateMany({
            where: { id: existing.id, revokedAt: null },
            data: { revokedAt: now, revokedReason: 'EXPIRED' },
          });
          return { kind: 'expired' as const };
        }

        const user = existing.user;
        const unavailable = user.deletedAt !== null || user.status !== UserStatus.ACTIVE;
        if (unavailable) {
          await tx.refreshToken.updateMany({
            where: { userId: user.id, revokedAt: null },
            data: { revokedAt: now, revokedReason: 'ACCOUNT_UNAVAILABLE' },
          });
          return { kind: 'inactive' as const };
        }

        const newRefreshToken = this.generateOpaqueToken();
        const newTokenId = randomUUID();
        const newExpiresAt = this.addDays(now, this.refreshTtlDays);

        await tx.refreshToken.create({
          data: {
            id: newTokenId,
            userId: user.id,
            tokenHash: this.hashOpaqueToken(newRefreshToken),
            familyId: existing.familyId,
            expiresAt: newExpiresAt,
            userAgent: metadata.userAgent ?? null,
            ipAddress: metadata.ipAddress ?? null,
          },
        });

        const rotated = await tx.refreshToken.updateMany({
          where: { id: existing.id, revokedAt: null },
          data: {
            revokedAt: now,
            revokedReason: 'ROTATED',
            replacedByTokenId: newTokenId,
            lastUsedAt: now,
          },
        });

        if (rotated.count !== 1) {
          throw new ConcurrentRefreshError(user.id, existing.familyId);
        }

        return {
          kind: 'ok' as const,
          user,
          familyId: existing.familyId,
          refreshToken: newRefreshToken,
          refreshTokenExpiresAt: newExpiresAt,
        };
      });
    } catch (error) {
      if (error instanceof ConcurrentRefreshError) {
        await this.prisma.refreshToken.updateMany({
          where: { familyId: error.familyId, userId: error.userId, revokedAt: null },
          data: { revokedAt: new Date(), revokedReason: 'REFRESH_TOKEN_REUSE' },
        });
        throw new UnauthorizedException(INVALID_REFRESH_MESSAGE);
      }
      throw error;
    }

    if (outcome.kind !== 'ok') {
      throw new UnauthorizedException(INVALID_REFRESH_MESSAGE);
    }

    const accessToken = await this.signAccessToken(
      outcome.user.id,
      outcome.familyId,
      outcome.user.role,
    );

    return {
      user: toUserWithPermissions(outcome.user),
      tokens: {
        accessToken,
        refreshToken: outcome.refreshToken,
        accessTokenExpiresAt: this.addSeconds(now, this.accessTtlSeconds),
        refreshTokenExpiresAt: outcome.refreshTokenExpiresAt,
      },
    };
  }

  async verifyEmail(dto: VerifyEmailDto): Promise<{ message: string }> {
    const tokenHash = this.hashOpaqueToken(dto.token);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const record = await tx.authToken.findUnique({
        where: { tokenHash },
        include: {
          user: {
            select: { id: true, status: true, deletedAt: true, emailVerifiedAt: true },
          },
        },
      });

      if (
        !record ||
        record.type !== AuthTokenType.EMAIL_VERIFICATION ||
        record.usedAt ||
        record.expiresAt <= now
      ) {
        throw new BadRequestException('Invalid or expired verification token');
      }

      if (
        record.user.deletedAt ||
        record.user.status === UserStatus.DISABLED ||
        record.user.status === UserStatus.SUSPENDED
      ) {
        throw new BadRequestException('Invalid or expired verification token');
      }

      const consumed = await tx.authToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: now },
      });
      if (consumed.count !== 1) {
        throw new BadRequestException('Invalid or expired verification token');
      }

      await tx.user.update({
        where: { id: record.user.id },
        data: {
          emailVerifiedAt: record.user.emailVerifiedAt ?? now,
          ...(record.user.status === UserStatus.PENDING_VERIFICATION
            ? { status: UserStatus.ACTIVE }
            : {}),
        },
      });
    });

    return { message: 'Email verified successfully.' };
  }

  async resendVerification(dto: ResendVerificationDto): Promise<{ message: string }> {
    const user = await this.prisma.user.findFirst({
      where: {
        email: dto.email,
        deletedAt: null,
        status: UserStatus.PENDING_VERIFICATION,
      },
      select: { id: true, email: true, firstName: true },
    });

    if (user) {
      const now = new Date();
      const token = this.generateOpaqueToken();
      const expiresAt = this.addHours(now, this.emailVerificationTtlHours);

      await this.prisma.$transaction(async (tx) => {
        await tx.authToken.updateMany({
          where: { userId: user.id, type: AuthTokenType.EMAIL_VERIFICATION, usedAt: null },
          data: { usedAt: now },
        });
        await tx.authToken.create({
          data: {
            userId: user.id,
            type: AuthTokenType.EMAIL_VERIFICATION,
            tokenHash: this.hashOpaqueToken(token),
            expiresAt,
          },
        });
      });

      try {
        await this.emailService.sendVerificationEmail({
          to: user.email,
          firstName: user.firstName,
          token,
          expiresAt,
        });
      } catch (error) {
        this.logger.error(`Failed to resend verification email for user ${user.id}`, error);
      }
    }

    return { message: GENERIC_VERIFICATION_MESSAGE };
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<{ message: string }> {
    const user = await this.prisma.user.findFirst({
      where: { email: dto.email, deletedAt: null, status: UserStatus.ACTIVE },
      select: { id: true, email: true, firstName: true },
    });

    if (user) {
      const now = new Date();
      const token = this.generateOpaqueToken();
      const expiresAt = this.addMinutes(now, this.passwordResetTtlMinutes);

      await this.prisma.$transaction(async (tx) => {
        await tx.authToken.updateMany({
          where: { userId: user.id, type: AuthTokenType.PASSWORD_RESET, usedAt: null },
          data: { usedAt: now },
        });
        await tx.authToken.create({
          data: {
            userId: user.id,
            type: AuthTokenType.PASSWORD_RESET,
            tokenHash: this.hashOpaqueToken(token),
            expiresAt,
          },
        });
      });

      try {
        await this.emailService.sendPasswordResetEmail({
          to: user.email,
          firstName: user.firstName,
          token,
          expiresAt,
        });
      } catch (error) {
        this.logger.error(`Failed to send password reset email for user ${user.id}`, error);
      }
    }

    return { message: GENERIC_RECOVERY_MESSAGE };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    const tokenHash = this.hashOpaqueToken(dto.token);
    const now = new Date();
    const passwordHash = await this.passwordService.hash(dto.newPassword);

    await this.prisma.$transaction(async (tx) => {
      const record = await tx.authToken.findUnique({
        where: { tokenHash },
        include: {
          user: { select: { id: true, status: true, deletedAt: true } },
        },
      });

      if (
        !record ||
        record.type !== AuthTokenType.PASSWORD_RESET ||
        record.usedAt ||
        record.expiresAt <= now ||
        record.user.deletedAt ||
        record.user.status !== UserStatus.ACTIVE
      ) {
        throw new BadRequestException('Invalid or expired password reset token');
      }

      const consumed = await tx.authToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: now },
      });
      if (consumed.count !== 1) {
        throw new BadRequestException('Invalid or expired password reset token');
      }

      await tx.user.update({
        where: { id: record.user.id },
        data: { passwordHash },
      });

      await tx.authToken.updateMany({
        where: {
          userId: record.user.id,
          type: AuthTokenType.PASSWORD_RESET,
          usedAt: null,
        },
        data: { usedAt: now },
      });

      await tx.refreshToken.updateMany({
        where: { userId: record.user.id, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'PASSWORD_RESET' },
      });
    });

    return {
      message: 'Password reset successfully. Please sign in with your new password.',
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<{ message: string }> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, passwordHash: true, status: true },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Account is not active');
    }
    if (!user.passwordHash) {
      throw new BadRequestException('Password change is not available for this account');
    }

    const currentValid = await this.passwordService.verify(user.passwordHash, dto.currentPassword);
    if (!currentValid) {
      throw new BadRequestException('Current password is incorrect');
    }

    const samePassword = await this.passwordService.verify(user.passwordHash, dto.newPassword);
    if (samePassword) {
      throw new BadRequestException('New password must be different from the current password');
    }

    const passwordHash = await this.passwordService.hash(dto.newPassword);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash },
      });
      await tx.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'PASSWORD_CHANGED' },
      });
    });

    return {
      message: 'Password changed successfully. Please sign in again.',
    };
  }

  getMe(user: AuthenticatedUser): Omit<AuthenticatedUser, 'sessionId'> {
    const { sessionId: _sessionId, ...safeUser } = user;
    void _sessionId;
    return safeUser;
  }

  private async signAccessToken(userId: string, familyId: string, role: UserRole): Promise<string> {
    const payload: Omit<AccessTokenPayload, 'iat' | 'exp'> = {
      sub: userId,
      sid: familyId,
      role,
      type: 'access',
    };
    return this.jwtService.signAsync(payload);
  }

  private generateOpaqueToken(): string {
    return randomBytes(32).toString('base64url');
  }

  private hashOpaqueToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }

  private addSeconds(date: Date, seconds: number): Date {
    return new Date(date.getTime() + seconds * 1000);
  }

  private addMinutes(date: Date, minutes: number): Date {
    return new Date(date.getTime() + minutes * 60 * 1000);
  }

  private addHours(date: Date, hours: number): Date {
    return new Date(date.getTime() + hours * 60 * 60 * 1000);
  }

  private addDays(date: Date, days: number): Date {
    return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
  }
}
