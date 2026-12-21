import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { AuthGuard } from './auth.guard.js';
import type { AuthService } from './auth.service.js';
import { Role } from './entities/user.entity.js';

function createContext(opts: {
  method: string;
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
  isPublic?: boolean;
  roles?: Role[];
}) {
  const setHeader = vi.fn();
  const req = {
    method: opts.method,
    cookies: opts.cookies ?? {},
    get: (name: string) => opts.headers?.[name.toLowerCase()],
  };
  const ctx = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => ({ setHeader }),
    }),
  } as unknown as ExecutionContext;

  const reflector = {
    getAllAndOverride: vi.fn((key: string) => {
      if (key === 'public') return opts.isPublic ?? false;
      if (key === 'roles') return opts.roles;
      return undefined;
    }),
  } as unknown as Reflector;

  return { ctx, req, reflector, setHeader };
}

describe('AuthGuard', () => {
  const config = {
    getOrThrow: vi.fn((key: string) => {
      if (key === 'CORS_ORIGIN')
        return 'http://localhost:3000,https://app.physiogo.vn';
      if (key === 'ACCESS_COOKIE_NAME') return 'phy_access';
      if (key === 'REFRESH_COOKIE_NAME') return 'phy_refresh';
      return '';
    }),
  } as unknown as ConfigService;

  it('sets Cache-Control: no-store and skips CSRF check for GET/HEAD/OPTIONS', async () => {
    const authenticate = vi.fn().mockResolvedValue({
      id: 'u-1',
      email: 'user@test.com',
      role: Role.Client,
    });
    const auth = { authenticate } as unknown as AuthService;

    for (const method of ['GET', 'HEAD', 'OPTIONS']) {
      const { ctx, reflector, setHeader } = createContext({
        method,
        cookies: { phy_access: 'cookie-jwt' },
      });
      const guard = new AuthGuard(reflector, auth, config);
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
      expect(setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    }
  });

  it('allows browser POST with allowed Origin and x-csrf: 1', async () => {
    const authenticate = vi.fn().mockResolvedValue({
      id: 'u-1',
      email: 'user@test.com',
      role: Role.Client,
    });
    const auth = { authenticate } as unknown as AuthService;

    const { ctx, reflector } = createContext({
      method: 'POST',
      headers: { origin: 'https://app.physiogo.vn', 'x-csrf': '1' },
      cookies: { phy_access: 'cookie-jwt' },
    });

    const guard = new AuthGuard(reflector, auth, config);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(authenticate).toHaveBeenCalledWith('cookie-jwt');
  });

  it('blocks browser POST with disallowed Origin or missing x-csrf header', async () => {
    const auth = { authenticate: vi.fn() } as unknown as AuthService;

    const badOrigin = createContext({
      method: 'POST',
      headers: { origin: 'https://evil.com', 'x-csrf': '1' },
      isPublic: true,
    });
    await expect(
      new AuthGuard(badOrigin.reflector, auth, config).canActivate(
        badOrigin.ctx,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const missingCsrf = createContext({
      method: 'POST',
      headers: { origin: 'http://localhost:3000' },
      isPublic: true,
    });
    await expect(
      new AuthGuard(missingCsrf.reflector, auth, config).canActivate(
        missingCsrf.ctx,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows Bearer token on POST without Origin header', async () => {
    const authenticate = vi.fn().mockResolvedValue({
      id: 'u-1',
      email: 'user@test.com',
      role: Role.Client,
    });
    const auth = { authenticate } as unknown as AuthService;

    const { ctx, req, reflector } = createContext({
      method: 'POST',
      headers: { authorization: 'Bearer valid-jwt-token' },
    });

    const guard = new AuthGuard(reflector, auth, config);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(authenticate).toHaveBeenCalledWith('valid-jwt-token');
    expect((req as unknown as { principal: { id: string } }).principal.id).toBe(
      'u-1',
    );
  });

  it('blocks POST with session cookie when Origin is missing even with mobile headers', async () => {
    const auth = { authenticate: vi.fn() } as unknown as AuthService;
    const { ctx, reflector } = createContext({
      method: 'POST',
      headers: { 'x-csrf': '1', 'x-client-platform': 'mobile' },
      cookies: { phy_access: 'browser-cookie-token' },
    });

    const guard = new AuthGuard(reflector, auth, config);
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('allows native mobile POST on @Public route without Origin or cookies', async () => {
    const auth = { authenticate: vi.fn() } as unknown as AuthService;
    const { ctx, reflector } = createContext({
      method: 'POST',
      headers: { 'x-csrf': '1', 'x-client-platform': 'mobile' },
      isPublic: true,
    });

    const guard = new AuthGuard(reflector, auth, config);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('propagates UnauthorizedException when authentication fails', async () => {
    const authenticate = vi
      .fn()
      .mockRejectedValue(new UnauthorizedException());
    const auth = { authenticate } as unknown as AuthService;

    const { ctx, reflector } = createContext({
      method: 'GET',
      headers: { authorization: 'Bearer bad-token' },
    });

    const guard = new AuthGuard(reflector, auth, config);
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('enforces @Roles metadata (blocks mismatch, allows match)', async () => {
    const authenticate = vi.fn().mockResolvedValue({
      id: 'u-2',
      email: 'client@test.com',
      role: Role.Client,
    });
    const auth = { authenticate } as unknown as AuthService;

    const denied = createContext({
      method: 'GET',
      headers: { authorization: 'Bearer token' },
      roles: [Role.Owner],
    });
    await expect(
      new AuthGuard(denied.reflector, auth, config).canActivate(denied.ctx),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const allowed = createContext({
      method: 'GET',
      headers: { authorization: 'Bearer token' },
      roles: [Role.Client, Role.Expert],
    });
    await expect(
      new AuthGuard(allowed.reflector, auth, config).canActivate(allowed.ctx),
    ).resolves.toBe(true);
  });
});
