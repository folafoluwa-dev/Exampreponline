import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { SKIP_CSRF_KEY } from '../decorators/skip-csrf.decorator';
import { AUTH_COOKIE_NAMES, CSRF_HEADER_NAME } from '../../modules/auth/auth.constants';
import { CsrfService } from '../../modules/auth/services/csrf.service';

type RequestWithCookies = Request & { cookies?: Record<string, string | undefined> };

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly csrfService: CsrfService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<RequestWithCookies>();
    if (SAFE_METHODS.has(request.method.toUpperCase())) {
      return true;
    }

    const skipCsrf = this.reflector.getAllAndOverride<boolean>(SKIP_CSRF_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skipCsrf) {
      return true;
    }

    const authorization = request.headers.authorization;
    const usesBearer =
      typeof authorization === 'string' && /^Bearer\s+\S+$/i.test(authorization.trim());
    if (usesBearer) {
      return true;
    }

    const cookies = (request.cookies ?? {}) as Record<string, string | undefined>;
    const usesAuthCookie = Boolean(
      cookies[AUTH_COOKIE_NAMES.access] || cookies[AUTH_COOKIE_NAMES.refresh],
    );
    if (!usesAuthCookie) {
      return true;
    }

    const headerValue = request.headers[CSRF_HEADER_NAME];
    const csrfHeader: string | undefined = Array.isArray(headerValue) ? undefined : headerValue;
    const csrfCookie: string | undefined = cookies[AUTH_COOKIE_NAMES.csrf];

    if (!this.csrfService.matches(csrfHeader, csrfCookie)) {
      throw new ForbiddenException('Invalid or missing CSRF token');
    }

    return true;
  }
}
