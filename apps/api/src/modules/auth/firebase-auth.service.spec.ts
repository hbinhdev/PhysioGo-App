import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const verifyIdTokenMock = vi.fn();

vi.mock('firebase-admin/app', () => ({
  cert: vi.fn((c: unknown) => c),
  getApps: vi.fn(() => [{ name: 'mock-app' }]),
  initializeApp: vi.fn(() => ({ name: 'mock-app' })),
}));

vi.mock('firebase-admin/auth', () => ({
  getAuth: vi.fn(() => ({
    verifyIdToken: verifyIdTokenMock,
  })),
}));

import { getApps } from 'firebase-admin/app';
import { FirebaseAuthService } from './firebase-auth.service.js';

describe('FirebaseAuthService', () => {
  beforeEach(() => {
    verifyIdTokenMock.mockReset();
    vi.mocked(getApps).mockReturnValue([{ name: 'mock-app' }] as never);
  });

  it('throws ServiceUnavailableException when Firebase env vars are missing', async () => {
    vi.mocked(getApps).mockReturnValue([]);
    const config = {
      get: vi.fn().mockReturnValue(undefined),
    } as unknown as ConfigService;

    const service = new FirebaseAuthService(config);
    await expect(service.verifyIdToken('fake-token')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('throws UnauthorizedException when Firebase rejects the token', async () => {
    verifyIdTokenMock.mockRejectedValue(new Error('token expired'));
    const service = new FirebaseAuthService({} as ConfigService);

    await expect(service.verifyIdToken('expired')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('throws UnauthorizedException when email is missing or not verified', async () => {
    const service = new FirebaseAuthService({} as ConfigService);

    verifyIdTokenMock.mockResolvedValueOnce({
      uid: 'uid-1',
      email: 'user@test.com',
      email_verified: false,
    });
    await expect(service.verifyIdToken('tok')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    verifyIdTokenMock.mockResolvedValueOnce({
      uid: 'uid-2',
      email_verified: true,
    });
    await expect(service.verifyIdToken('tok')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('maps Google and Email OTP providers and normalizes email', async () => {
    const service = new FirebaseAuthService({} as ConfigService);

    verifyIdTokenMock.mockResolvedValueOnce({
      uid: 'uid-g',
      email: '  USER@Gmail.com ',
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
    });
    await expect(service.verifyIdToken('tok-g')).resolves.toEqual({
      uid: 'uid-g',
      email: 'user@gmail.com',
      provider: 'GOOGLE',
    });

    verifyIdTokenMock.mockResolvedValueOnce({
      uid: 'uid-e',
      email: 'otp@test.com',
      email_verified: true,
      firebase: { sign_in_provider: 'emailLink' },
    });
    await expect(service.verifyIdToken('tok-e')).resolves.toEqual({
      uid: 'uid-e',
      email: 'otp@test.com',
      provider: 'EMAIL_OTP',
    });
  });
});
