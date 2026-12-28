import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { UserStatus } from '@prisma/client';
import { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import {
  AccessTokenPayload,
  AuthenticatedUser,
} from '../../../common/interfaces/authenticated-user.interface';
import { isUuid } from '../../../common/utils/uuid';
import {
  toUserWithPermissions,
  userWithPermissionsSelect,
} from '../../../common/utils/user-select';
import { PrismaService } from '../../../prisma/prisma.service';
import { AUTH_COOKIE_NAMES } from '../auth.constants';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        (request: Request) =>
          (request?.cookies as Record<string, string | undefined> | undefined)?.[
            AUTH_COOKIE_NAMES.access
          ] ?? null,
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('auth.accessSecret'),
      issuer: configService.getOrThrow<string>('auth.issuer'),
      audience: configService.getOrThrow<string>('auth.audience'),
      algorithms: ['HS256'],
    });
  }

  async validate(payload: AccessTokenPayload): Promise<AuthenticatedUser> {
    if (!payload || payload.type !== 'access' || !isUuid(payload.sub) || !isUuid(payload.sid)) {
      throw new UnauthorizedException('Invalid access token');
    }

    const user = await this.prisma.user.findFirst({
      where: { id: payload.sub, deletedAt: null },
      select: userWithPermissionsSelect,
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Account is not active');
    }

    const activeSession = await this.prisma.refreshToken.count({
      where: {
        familyId: payload.sid,
        userId: user.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (activeSession === 0) {
      throw new UnauthorizedException('Session has been revoked or expired');
    }

    return {
      ...toUserWithPermissions(user),
      sessionId: payload.sid,
    };
  }
}
