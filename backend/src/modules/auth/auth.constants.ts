export const AUTH_COOKIE_NAMES = {
  access: 'access_token',
  refresh: 'refresh_token',
  csrf: 'csrf_token',
} as const;

export const CSRF_HEADER_NAME = 'x-csrf-token';

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;
export const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).+$/;
export const PASSWORD_MESSAGE =
  'Password must be 12-128 characters and include an uppercase letter, a lowercase letter, a number and a symbol';
