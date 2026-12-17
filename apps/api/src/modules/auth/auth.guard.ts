import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service.js';
import type { Principal, Role } from './entities/user.entity.js';
export type AuthRequest = Request & { principal: Principal; sessionId: string };
export const Public = () => SetMetadata('public', true);
export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);
export const readCookie = (req: Request, name: string): string => {
  const value: unknown = req.cookies?.[name];
  return typeof value === 'string' ? value : '';
};
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private auth: AuthService,
    private config: ConfigService,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<AuthRequest>();
    ctx
      .switchToHttp()
      .getResponse<Response>()
      .setHeader('Cache-Control', 'no-store');
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.get('origin');
      if (
        !origin ||
        !this.config
          .getOrThrow<string>('CORS_ORIGIN')
          .split(',')
          .includes(origin) ||
        req.get('x-csrf') !== '1'
      )
        throw new ForbiddenException();
    }
    if (this.reflector.getAllAndOverride<boolean>('public', targets))
      return true;
    const identity = await this.auth.authenticate(
      readCookie(req, this.config.getOrThrow<string>('ACCESS_COOKIE_NAME')),
    );
    req.principal = identity.principal;
    req.sessionId = identity.sessionId;
    const roles = this.reflector.getAllAndOverride<Role[]>('roles', targets);
    if (roles && !roles.includes(req.principal.role))
      throw new ForbiddenException();
    return true;
  }
}
