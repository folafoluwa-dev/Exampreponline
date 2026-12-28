import { Request } from 'express';
import { RequestMetadata } from '../interfaces/authenticated-user.interface';

export function getRequestMetadata(request: Request): RequestMetadata {
  const userAgent = request.get('user-agent');
  return {
    userAgent: userAgent ? userAgent.slice(0, 500) : undefined,
    ipAddress: request.ip || request.socket.remoteAddress || undefined,
  };
}
