import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiHeader } from '@nestjs/swagger';
import { AUTH_COOKIE_NAMES, CSRF_HEADER_NAME } from '../../modules/auth/auth.constants';

export function ApiAuth(options: { csrf?: boolean } = {}) {
  const decorators: Array<MethodDecorator | ClassDecorator> = [
    ApiBearerAuth(),
    ApiCookieAuth(AUTH_COOKIE_NAMES.access),
  ];

  if (options.csrf) {
    decorators.push(
      ApiHeader({
        name: CSRF_HEADER_NAME,
        required: false,
        description: 'Required for cookie-authenticated state-changing requests',
      }),
    );
  }

  return applyDecorators(...decorators);
}
