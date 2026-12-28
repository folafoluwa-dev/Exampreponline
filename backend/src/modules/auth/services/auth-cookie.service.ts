import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CookieOptions, Request, Response } from 'express';
import { AUTH_COOKIE_NAMES } from '../auth.constants';
import { CsrfService } from './csrf.service';

export interface AuthTokenPair {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthCookieService {
  private readonly secure: boolean;
  private readonly sameSite: CookieOptions['sameSite'];
  private readonly domain: string | undefined;
  private readonly basePath: string;
  private readonly refreshPath: string;
  private readonly accessTtlMs: number;
  private readonly refreshTtlMs: number;

  constructor(
    configService: ConfigService,
    private readonly csrfService: CsrfService,
  ) {
    this.secure = configService.getOrThrow<boolean>('auth.cookie.secure');
    this.sameSite = configService.getOrThrow<CookieOptions['sameSite']>('auth.cookie.sameSite');
    this.domain = configService.get<string | undefined>('auth.cookie.domain');
    this.basePath = configService.getOrThrow<string>('auth.cookie.basePath');
    this.refreshPath = configService.getOrThrow<string>('auth.cookie.refreshPath');
    this.accessTtlMs = configService.getOrThrow<number>('auth.accessTtlSeconds') * 1000;
    this.refreshTtlMs =
      configService.getOrThrow<number>('auth.refreshTtlDays') * 24 * 60 * 60 * 1000;
  }

  setAuthCookies(response: Response, tokens: AuthTokenPair): string {
    const baseOptions = this.baseOptions();
    response.cookie(AUTH_COOKIE_NAMES.access, tokens.accessToken, {
      ...baseOptions,
      httpOnly: true,
      path: this.basePath,
      maxAge: this.accessTtlMs,
    });
    response.cookie(AUTH_COOKIE_NAMES.refresh, tokens.refreshToken, {
      ...baseOptions,
      httpOnly: true,
      path: this.refreshPath,
      maxAge: this.refreshTtlMs,
    });

    const csrfToken = this.csrfService.createToken();
    response.cookie(AUTH_COOKIE_NAMES.csrf, csrfToken, {
      ...baseOptions,
      httpOnly: false,
      path: this.basePath,
      maxAge: this.refreshTtlMs,
    });

    return csrfToken;
  }

  clearAuthCookies(response: Response): void {
    const baseOptions = this.baseOptions();
    response.clearCookie(AUTH_COOKIE_NAMES.access, {
      ...baseOptions,
      httpOnly: true,
      path: this.basePath,
    });
    response.clearCookie(AUTH_COOKIE_NAMES.refresh, {
      ...baseOptions,
      httpOnly: true,
      path: this.refreshPath,
    });
    response.clearCookie(AUTH_COOKIE_NAMES.csrf, {
      ...baseOptions,
      httpOnly: false,
      path: this.basePath,
    });
  }

  getRefreshToken(request: Request): string | undefined {
    return (request.cookies as Record<string, string | undefined> | undefined)?.[
      AUTH_COOKIE_NAMES.refresh
    ];
  }

  getAccessToken(request: Request): string | undefined {
    const authorization = request.headers.authorization;
    if (typeof authorization === 'string') {
      const [scheme, token] = authorization.split(' ');
      if (scheme?.toLowerCase() === 'bearer' && token) {
        return token;
      }
    }
    return (request.cookies as Record<string, string | undefined> | undefined)?.[
      AUTH_COOKIE_NAMES.access
    ];
  }

  private baseOptions(): CookieOptions {
    return {
      secure: this.secure,
      sameSite: this.sameSite,
      domain: this.domain,
    };
  }
}
