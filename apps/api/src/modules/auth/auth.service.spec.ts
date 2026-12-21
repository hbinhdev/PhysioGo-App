import { createHmac, createHash } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { hash } from 'argon2';
import { DataSource, QueryFailedError } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';
import { LoginOtp } from './entities/otp.entity.js';
import { Session } from './entities/session.entity.js';
import { Role, User } from './entities/user.entity.js';
import type { FirebaseAuthService } from './firebase-auth.service.js';
import type { OtpMailer } from './otp-mailer.js';

const SECRET = 'test-secret-key-with-at-least-43-characters-long';

const makeMac = (challengeId: string, code: string) =>
  createHmac('sha256', SECRET)
    .update(`phy-login-otp:${challengeId}:${code}`)
    .digest('hex');

const makeDigest = (value: string) =>
  createHash('sha256').update(value).digest('hex');

function createHarness() {
  const userRepo = {
    findOne: vi.fn(),
    save: vi.fn(),
  };
  const otpRepo = {
    update: vi.fn().mockResolvedValue({}),
  };
  const sessionRepo = {
    findOne: vi.fn(),
    delete: vi.fn().mockResolvedValue({}),
  };

  const tx = {
    findOne: vi.fn(),
    findOneBy: vi.fn(),
    upsert: vi.fn().mockResolvedValue({}),
    increment: vi.fn().mockResolvedValue({}),
    update: vi.fn().mockResolvedValue({ affected: 1 }),
    delete: vi.fn().mockResolvedValue({}),
    create: vi.fn((_entity: unknown, data: Record<string, unknown>) => ({
      ...data,
    })),
    insert: vi.fn().mockResolvedValue({}),
    save: vi.fn(),
  };

  const db = {
    getRepository: vi.fn((entity: unknown) => {
      if (entity === User) return userRepo;
      if (entity === LoginOtp) return otpRepo;
      if (entity === Session) return sessionRepo;
      return {};
    }),
    transaction: vi.fn((fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  } as unknown as DataSource;

  const verifyJwt = vi.fn();
  const jwt = {
    sign: vi.fn((_payload: unknown, opts: { audience: string }) =>
      `signed-${opts.audience}-jwt`,
    ),
    verify: verifyJwt,
  } as unknown as JwtService;

  const sendMail = vi.fn().mockResolvedValue(undefined);
  const mailer = {
    send: sendMail,
  } as unknown as OtpMailer;

  const config = {
    getOrThrow: vi.fn().mockReturnValue(SECRET),
  } as unknown as ConfigService;

  const verifyFirebaseToken = vi.fn();
  const firebaseAuth = {
    verifyIdToken: verifyFirebaseToken,
  } as unknown as FirebaseAuthService;

  const service = new AuthService(db, jwt, mailer, config, firebaseAuth);
  return {
    service,
    userRepo,
    otpRepo,
    sessionRepo,
    tx,
    verifyJwt,
    sendMail,
    verifyFirebaseToken,
  };
}

describe('AuthService', () => {
  describe('login', () => {
    it('throws UnauthorizedException when user does not exist', async () => {
      const { service, userRepo } = createHarness();
      userRepo.findOne.mockResolvedValue(null);

      await expect(
        service.login({ email: 'nobody@test.com', password: 'password123' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('throws UnauthorizedException when password is wrong', async () => {
      const { service, userRepo } = createHarness();
      userRepo.findOne.mockResolvedValue({
        id: 'u-1',
        passwordHash: await hash('correct-password'),
      });

      await expect(
        service.login({ email: 'u@test.com', password: 'wrong-password' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('throws 429 when OTP was requested less than 60s ago for staff/admin', async () => {
      const { service, userRepo, tx } = createHarness();
      const pwHash = await hash('correct-password');
      userRepo.findOne.mockResolvedValue({
        id: 'u-1',
        passwordHash: pwHash,
        role: Role.Owner,
      });
      tx.findOne.mockResolvedValue({ id: 'u-1', email: 'u@test.com' });
      tx.findOneBy.mockResolvedValue({
        userId: 'u-1',
        sentAt: new Date(Date.now() - 15_000),
      });

      await expect(
        service.login({ email: 'u@test.com', password: 'correct-password' }),
      ).rejects.toBeInstanceOf(HttpException);
    });

    it('invalidates OTP and rethrows if mailer fails for staff/admin', async () => {
      const { service, userRepo, tx, otpRepo, sendMail } = createHarness();
      const pwHash = await hash('correct-password');
      userRepo.findOne.mockResolvedValue({
        id: 'u-1',
        passwordHash: pwHash,
        role: Role.Technician,
      });
      tx.findOne.mockResolvedValue({ id: 'u-1', email: 'u@test.com' });
      tx.findOneBy.mockResolvedValue(null);
      sendMail.mockRejectedValue(new Error('SMTP down'));

      await expect(
        service.login({ email: 'u@test.com', password: 'correct-password' }),
      ).rejects.toThrow('SMTP down');
      expect(otpRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ challengeId: expect.any(String) }),
        { mac: '', attempts: 5 },
      );
    });

    it('sends OTP email and returns challenge metadata for internal staff/admin', async () => {
      const { service, userRepo, tx, sendMail } = createHarness();
      const pwHash = await hash('correct-password');
      userRepo.findOne.mockResolvedValue({
        id: 'u-1',
        passwordHash: pwHash,
        role: Role.Owner,
      });
      tx.findOne.mockResolvedValue({ id: 'u-1', email: 'u@test.com' });
      tx.findOneBy.mockResolvedValue(null);

      const res = await service.login({
        email: 'U@TEST.COM',
        password: 'correct-password',
      });

      expect(res.requiresOtp).toBe(true);
      if (res.requiresOtp) {
        expect(res.expiresIn).toBe(300);
        expect(res.resendAfter).toBe(60);
        expect(res.challengeId).toBeTruthy();
      }
      expect(sendMail).toHaveBeenCalledWith(
        'u@test.com',
        expect.stringMatching(/^\d{6}$/),
      );
    });

    it('issues session directly without OTP for CLIENT and EXPERT roles', async () => {
      const { service, userRepo, tx, sendMail } = createHarness();
      const pwHash = await hash('correct-password');
      userRepo.findOne.mockResolvedValue({
        id: 'u-c1',
        passwordHash: pwHash,
        role: Role.Client,
      });
      tx.findOne.mockResolvedValue({
        id: 'u-c1',
        email: 'client@test.com',
        role: Role.Client,
        active: true,
      });

      const res = await service.login({
        email: 'client@test.com',
        password: 'correct-password',
      });

      expect(res.requiresOtp).toBe(false);
      if (!res.requiresOtp) {
        expect(res.access).toBe('signed-access-jwt');
        expect(res.user.role).toBe(Role.Client);
      }
      expect(sendMail).not.toHaveBeenCalled();
    });
  });

  describe('verifyOtp', () => {
    it('throws UnauthorizedException when OTP is expired or attempts >= 5', async () => {
      const { service, tx } = createHarness();
      const challengeId = '11111111-1111-4111-8111-111111111111';

      tx.findOneBy.mockResolvedValue({ userId: 'u-1', challengeId });
      tx.findOne
        .mockResolvedValueOnce({ id: 'u-1', active: true })
        .mockResolvedValueOnce({
          challengeId,
          mac: makeMac(challengeId, '123456'),
          attempts: 5,
          sentAt: new Date(),
        });

      await expect(
        service.verifyOtp({ challengeId, code: '123456' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('increments attempts and throws UnauthorizedException on wrong code', async () => {
      const { service, tx } = createHarness();
      const challengeId = '11111111-1111-4111-8111-111111111111';

      tx.findOneBy.mockResolvedValue({ userId: 'u-1', challengeId });
      tx.findOne
        .mockResolvedValueOnce({ id: 'u-1', active: true })
        .mockResolvedValueOnce({
          challengeId,
          mac: makeMac(challengeId, '654321'),
          attempts: 1,
          sentAt: new Date(),
        });

      await expect(
        service.verifyOtp({ challengeId, code: '123456' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(tx.increment).toHaveBeenCalledWith(
        LoginOtp,
        { challengeId },
        'attempts',
        1,
      );
    });

    it('issues session tokens and consumes OTP on valid code', async () => {
      const { service, tx } = createHarness();
      const challengeId = '11111111-1111-4111-8111-111111111111';

      tx.findOneBy.mockResolvedValue({ userId: 'u-1', challengeId });
      tx.findOne
        .mockResolvedValueOnce({
          id: 'u-1',
          email: 'u@test.com',
          role: Role.Client,
          active: true,
        })
        .mockResolvedValueOnce({
          challengeId,
          mac: makeMac(challengeId, '123456'),
          attempts: 0,
          sentAt: new Date(),
        });

      const res = await service.verifyOtp({ challengeId, code: '123456' });
      expect(res.user).toEqual({
        id: 'u-1',
        email: 'u@test.com',
        role: Role.Client,
      });
      expect(res.access).toBe('signed-access-jwt');
      expect(res.refresh).toBe('signed-refresh-jwt');
      expect(tx.update).toHaveBeenCalledWith(
        LoginOtp,
        { challengeId },
        { mac: '' },
      );
      expect(tx.insert).toHaveBeenCalled();
    });
  });

  describe('firebaseLogin', () => {
    it('creates a new user with requested role when not found', async () => {
      const { service, tx, verifyFirebaseToken } = createHarness();
      verifyFirebaseToken.mockResolvedValue({
        uid: 'fb-1',
        email: 'new@test.com',
        provider: 'GOOGLE',
      });
      tx.findOne.mockResolvedValue(null);
      tx.save.mockResolvedValue({
        id: 'u-new',
        email: 'new@test.com',
        role: Role.Expert,
        active: true,
        firebaseUid: 'fb-1',
        authProvider: 'GOOGLE',
      });

      const res = await service.firebaseLogin({
        idToken: 'x'.repeat(30),
        role: Role.Expert,
      });

      expect(tx.save).toHaveBeenCalledWith(
        User,
        expect.objectContaining({
          email: 'new@test.com',
          role: Role.Expert,
          firebaseUid: 'fb-1',
          authProvider: 'GOOGLE',
        }),
      );
      expect(res.user.role).toBe(Role.Expert);
      expect(res.access).toBe('signed-access-jwt');
      expect(res.isNewUser).toBe(true);
    });

    it('rejects disabled user even with valid Firebase token', async () => {
      const { service, tx, verifyFirebaseToken } = createHarness();
      verifyFirebaseToken.mockResolvedValue({
        uid: 'fb-2',
        email: 'banned@test.com',
        provider: 'GOOGLE',
      });
      tx.findOne.mockResolvedValue({
        id: 'u-banned',
        email: 'banned@test.com',
        role: Role.Client,
        active: false,
        firebaseUid: 'fb-2',
      });

      await expect(
        service.firebaseLogin({ idToken: 'x'.repeat(30) }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('links existing unlinked active user without changing their role', async () => {
      const { service, tx, verifyFirebaseToken } = createHarness();
      verifyFirebaseToken.mockResolvedValue({
        uid: 'fb-3',
        email: 'existing@test.com',
        provider: 'GOOGLE',
      });
      tx.findOne.mockResolvedValue({
        id: 'u-exist',
        email: 'existing@test.com',
        role: Role.Technician,
        active: true,
        firebaseUid: null,
        authProvider: 'LOCAL',
      });

      const res = await service.firebaseLogin({
        idToken: 'x'.repeat(30),
        role: Role.Client,
      });

      expect(tx.update).toHaveBeenCalledWith(User, 'u-exist', {
        firebaseUid: 'fb-3',
        authProvider: 'GOOGLE',
      });
      expect(res.user.role).toBe(Role.Technician);
      expect(res.isNewUser).toBe(false);
    });
  });

  describe('authenticate & refresh & logout', () => {
    it('authenticate throws UnauthorizedException if session is expired', async () => {
      const { service, verifyJwt, sessionRepo } = createHarness();
      verifyJwt.mockReturnValue({
        sub: 'u-1',
        sid: 's-1',
        exp: 9999999999,
      });
      sessionRepo.findOne.mockResolvedValue({
        id: 's-1',
        expiresAt: new Date(Date.now() - 1000),
        user: { id: 'u-1', email: 'u@test.com', role: Role.Client, active: true },
      });

      await expect(service.authenticate('jwt')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('refresh revokes session and throws on token replay', async () => {
      const { service, verifyJwt, tx } = createHarness();
      verifyJwt.mockReturnValue({
        sub: 'u-1',
        sid: 's-1',
        exp: 9999999999,
      });
      tx.findOne.mockResolvedValue({
        id: 'u-1',
        email: 'u@test.com',
        role: Role.Client,
        active: true,
      });
      tx.findOneBy.mockResolvedValue({
        id: 's-1',
        userId: 'u-1',
        refreshHash: makeDigest('different-token'),
        expiresAt: new Date(Date.now() + 60_000),
      });

      await expect(service.refresh('replayed-token')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(tx.delete).toHaveBeenCalledWith(Session, 's-1');
    });

    it('logout deletes session for valid tokens and ignores invalid tokens', async () => {
      const { service, verifyJwt, sessionRepo } = createHarness();
      verifyJwt
        .mockReturnValueOnce({ sub: 'u-1', sid: 's-1', exp: 9999 })
        .mockImplementationOnce(() => {
          throw new Error('bad token');
        });

      await expect(
        service.logout('valid-access', 'bad-refresh'),
      ).resolves.toBeUndefined();
      expect(sessionRepo.delete).toHaveBeenCalledWith({
        id: 's-1',
        userId: 'u-1',
      });
    });
  });

  describe('create, status & change', () => {
    it('create throws ConflictException on duplicate email (23505)', async () => {
      const { service, userRepo } = createHarness();
      const driverError = Object.assign(new Error('dup'), { code: '23505' });
      userRepo.save.mockRejectedValue(
        new QueryFailedError('INSERT', [], driverError),
      );

      await expect(
        service.create({
          email: 'dup@test.com',
          password: 'very-strong-password',
          role: Role.Technician,
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('status throws NotFoundException or ForbiddenException for Owner', async () => {
      const { service, tx } = createHarness();
      tx.findOneBy.mockResolvedValueOnce(null);
      await expect(service.status('missing', false)).rejects.toBeInstanceOf(
        NotFoundException,
      );

      tx.findOneBy.mockResolvedValueOnce({ id: 'o-1', role: Role.Owner });
      await expect(service.status('o-1', false)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('status revokes OTPs and sessions when deactivating user', async () => {
      const { service, tx } = createHarness();
      tx.findOneBy.mockResolvedValue({ id: 't-1', role: Role.Technician });

      await service.status('t-1', false);
      expect(tx.update).toHaveBeenCalledWith(User, 't-1', { active: false });
      expect(tx.delete).toHaveBeenCalledWith(LoginOtp, { userId: 't-1' });
      expect(tx.delete).toHaveBeenCalledWith(Session, { userId: 't-1' });
    });

    it('change rejects Firebase-only user with null passwordHash', async () => {
      const { service, userRepo } = createHarness();
      userRepo.findOne.mockResolvedValue({ passwordHash: null });

      await expect(
        service.change('u-fb', {
          currentPassword: 'old',
          newPassword: 'new-strong-password',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe('register', () => {
    it('creates user with default CLIENT role, sends OTP, and returns challenge', async () => {
      const { service, tx, sendMail } = createHarness();
      tx.save.mockResolvedValue({ id: 'u-reg-1', email: 'new@test.com' });

      const res = await service.register({
        email: ' New@Test.com ',
        password: 'password123',
      });

      expect(tx.save).toHaveBeenCalledWith(
        User,
        expect.objectContaining({
          email: 'new@test.com',
          role: Role.Client,
          authProvider: 'LOCAL',
        }),
      );
      expect(sendMail).toHaveBeenCalledWith(
        'new@test.com',
        expect.stringMatching(/^\d{6}$/),
      );
      expect(res.expiresIn).toBe(300);
      expect(res.resendAfter).toBe(60);
    });

    it('throws ConflictException when email is already registered (23505)', async () => {
      const { service, tx } = createHarness();
      const driverError = Object.assign(new Error('dup'), { code: '23505' });
      tx.save.mockRejectedValue(
        new QueryFailedError('INSERT', [], driverError),
      );

      await expect(
        service.register({
          email: 'dup@test.com',
          password: 'password123',
          role: Role.Expert,
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('invalidates OTP and rethrows if mailer fails during registration', async () => {
      const { service, tx, otpRepo, sendMail } = createHarness();
      tx.save.mockResolvedValue({ id: 'u-reg-2', email: 'fail@test.com' });
      sendMail.mockRejectedValue(new Error('SMTP error'));

      await expect(
        service.register({
          email: 'fail@test.com',
          password: 'password123',
        }),
      ).rejects.toThrow('SMTP error');
      expect(otpRepo.update).toHaveBeenCalledWith(
        expect.objectContaining({ challengeId: expect.any(String) }),
        { mac: '', attempts: 5 },
      );
    });
  });
});
