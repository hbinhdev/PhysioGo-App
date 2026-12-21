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
export type AuthRequest = Request & { principal: Principal; sessionId?: string };
export const Public = () => SetMetadata('public', true);
export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);

export const readCookie = (req: Request, name: string): string => {
  const value: unknown = req.cookies?.[name];
  return typeof value === 'string' ? value : '';
};

const readBearer = (req: Request): string => {
  const authHeader = req.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) return '';
  return authHeader.slice(7).trim();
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
    const bearerToken = readBearer(req);

    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !bearerToken) {
      const origin = req.get('origin');
      const accessCookie = readCookie(
        req,
        this.config.getOrThrow<string>('ACCESS_COOKIE_NAME'),
      );
      const refreshCookie = readCookie(
        req,
        this.config.getOrThrow<string>('REFRESH_COOKIE_NAME'),
      );
      const hasSessionCookies = Boolean(accessCookie || refreshCookie);
      const isNativeMobile =
        !origin &&
        !hasSessionCookies &&
        req.get('x-csrf') === '1' &&
        req.get('x-client-platform') === 'mobile';

      if (!isNativeMobile) {
        if (
          !origin ||
          !this.config
            .getOrThrow<string>('CORS_ORIGIN')
            .split(',')
            .includes(origin) ||
          req.get('x-csrf') !== '1'
        ) {
          throw new ForbiddenException();
        }
      }
    }

    if (this.reflector.getAllAndOverride<boolean>('public', targets))
      return true;
    const token =
      bearerToken ||
      readCookie(req, this.config.getOrThrow<string>('ACCESS_COOKIE_NAME'));
    const identity = (await this.auth.authenticate(token)) as
      | { principal: Principal; sessionId: string }
      | Principal;
    if ('principal' in identity) {
      req.principal = identity.principal;
      req.sessionId = identity.sessionId;
    } else {
      req.principal = identity;
    }
    const roles = this.reflector.getAllAndOverride<Role[]>('roles', targets);
    if (roles && !roles.includes(req.principal.role))
      throw new ForbiddenException();
    return true;
  }
}
