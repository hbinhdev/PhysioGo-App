import { LoginOtp } from './entities/otp.entity.js';
import { OtpMailer } from './otp-mailer.js';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import {
  ConflictException,
  HttpException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { DataSource, LessThanOrEqual, QueryFailedError } from 'typeorm';
import { randomUUID, createHash } from 'node:crypto';
import { hash, verify } from 'argon2';
import {
  Role,
  User,
  effectiveStatus,
  UserStatus,
  type Principal,
} from './entities/user.entity.js';
import { Session } from './entities/session.entity.js';
import { FirebaseAuthService } from './firebase-auth.service.js';
import type {
  LoginDto,
  RegisterDto,
  FirebaseLoginDto,
  OtpDto,
  ResendOtpDto,
  ChangePasswordDto,
} from './dto/auth.dto.js';
const digest = (value: string) =>
  createHash('sha256').update(value).digest('hex');
const profile = ({ id, email, role }: User): Principal => ({ id, email, role });
type Claims = { sub: string; sid: string; exp: number };
@Injectable()
export class AuthService {
  private readonly dummy = hash(randomUUID());
  constructor(
    private db: DataSource,
    private jwt: JwtService,
    private mailer: OtpMailer,
    private config: ConfigService,
    private firebaseAuth: FirebaseAuthService,
  ) {}
  private claims(token: string, kind: 'access' | 'refresh') {
    try {
      return this.jwt.verify<Claims>(token, {
        algorithms: ['HS256'],
        issuer: 'phy-api',
        audience: kind,
      });
    } catch {
      throw new UnauthorizedException();
    }
  }
  private issue(s: Session, user: User) {
    const remaining = Math.ceil((s.expiresAt.getTime() - Date.now()) / 1000);
    if (remaining <= 0 || effectiveStatus(user) !== UserStatus.Active)
      throw new UnauthorizedException();
    const sign = (audience: string, expiresIn: number) =>
      this.jwt.sign(
        { sid: s.id },
        {
          subject: user.id,
          issuer: 'phy-api',
          audience,
          jwtid: randomUUID(),
          expiresIn,
          algorithm: 'HS256',
        },
      );
    const accessSeconds = Math.min(86400, remaining);
    const refresh = sign('refresh', remaining);
    s.refreshHash = digest(refresh);
    return {
      access: sign('access', accessSeconds),
      refresh,
      accessSeconds,
      remaining,
      user: profile(user),
    };
  }
  async login(input: LoginDto) {
    const users = this.db.getRepository(User);
    const user = await users.findOne({
      where: { email: input.email.toLowerCase() },
      select: { id: true, passwordHash: true, role: true },
    });
    const valid = await verify(
      user?.passwordHash ?? (await this.dummy),
      input.password,
    );
    if (!valid || !user) throw new UnauthorizedException();

    const requiresOtp =
      user.role !== Role.Client && user.role !== Role.Expert;

    if (!requiresOtp) {
      const tokens = await this.db.transaction(async (tx) => {
        const current = await tx.findOne(User, {
          where: {
            id: user.id,
            active: true,
            email: input.email.toLowerCase(),
          },
          lock: { mode: 'pessimistic_write' },
        });
        if (!current || !user.passwordHash) throw new UnauthorizedException();
        await tx.delete(Session, { expiresAt: LessThanOrEqual(new Date()) });
        const s = tx.create(Session, {
          id: randomUUID(),
          userId: current.id,
          expiresAt: new Date(Date.now() + 7 * 86400000),
        });
        const issued = this.issue(s, current);
        await tx.insert(Session, s);
        return issued;
      });
      return { requiresOtp: false as const, ...tokens };
    }

    const code = randomInt(1000000).toString().padStart(6, '0');
    const challengeId = randomUUID();
    const email = await this.db.transaction(async (tx) => {
      const current = await tx.findOne(User, {
        where: {
          id: user.id,
          active: true,
          email: input.email.toLowerCase(),
        },
        lock: { mode: 'pessimistic_write' },
      });
      if (
        !current ||
        !user.passwordHash ||
        effectiveStatus(current) !== UserStatus.Active
      )
        throw new UnauthorizedException();
      const previous = await tx.findOneBy(LoginOtp, { userId: user.id });
      if (previous && Date.now() - previous.sentAt.getTime() < 60000)
        throw new HttpException('Wait before requesting another code', 429);
      await tx.upsert(
        LoginOtp,
        {
          userId: user.id,
          challengeId,
          mac: this.mac(challengeId, code),
          attempts: 0,
          sentAt: new Date(),
        },
        ['userId'],
      );
      return current.email;
    });
    try {
      await this.mailer.send(email, code);
    } catch (error) {
      await this.db
        .getRepository(LoginOtp)
        .update({ challengeId }, { mac: '', attempts: 5 });
      throw error;
    }
    return {
      requiresOtp: true as const,
      challengeId,
      expiresIn: 300,
      resendAfter: 60,
    };
  }
  async register(input: RegisterDto) {
    const email = input.email.toLowerCase().trim();
    const passwordHash = await hash(input.password);
    const code = randomInt(1000000).toString().padStart(6, '0');
    const challengeId = randomUUID();

    try {
      await this.db.transaction(async (tx) => {
        const user = await tx.save(User, {
          email,
          passwordHash,
          role: input.role ?? Role.Client,
          active: true,
          firebaseUid: null,
          authProvider: 'LOCAL',
        });
        await tx.upsert(
          LoginOtp,
          {
            userId: user.id,
            challengeId,
            mac: this.mac(challengeId, code),
            attempts: 0,
            sentAt: new Date(),
          },
          ['userId'],
        );
      });
    } catch (e) {
      if (
        e instanceof QueryFailedError &&
        Reflect.get(e.driverError, 'code') === '23505'
      ) {
        throw new ConflictException('Email is already registered');
      }
      throw e;
    }

    try {
      await this.mailer.send(email, code);
    } catch (error) {
      await this.db
        .getRepository(LoginOtp)
        .update({ challengeId }, { mac: '', attempts: 5 });
      throw error;
    }

    return { challengeId, expiresIn: 300, resendAfter: 60 };
  }
  async resendOtp({ challengeId }: ResendOtpDto) {
    const code = randomInt(1000000).toString().padStart(6, '0');
    const nextChallengeId = randomUUID();

    const email = await this.db.transaction(async (tx) => {
      const otp = await tx.findOne(LoginOtp, {
        where: { challengeId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!otp) throw new UnauthorizedException();

      const user = await tx.findOne(User, {
        where: { id: otp.userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!user || effectiveStatus(user) !== UserStatus.Active)
        throw new UnauthorizedException();

      if (Date.now() - otp.sentAt.getTime() < 60000)
        throw new HttpException('Wait before requesting another code', 429);

      await tx.update(
        LoginOtp,
        { userId: user.id },
        {
          challengeId: nextChallengeId,
          mac: this.mac(nextChallengeId, code),
          attempts: 0,
          sentAt: new Date(),
        },
      );
      return user.email;
    });

    try {
      await this.mailer.send(email, code);
    } catch (error) {
      await this.db
        .getRepository(LoginOtp)
        .update({ challengeId: nextChallengeId }, { mac: '', attempts: 5 });
      throw error;
    }

    return { challengeId: nextChallengeId, expiresIn: 300, resendAfter: 60 };
  }
  private mac(challengeId: string, code: string) {
    return createHmac(
      'sha256',
      this.config.getOrThrow<string>('ACCESS_TOKEN_SECRET'),
    )
      .update('phy-login-otp:' + challengeId + ':' + code)
      .digest('hex');
  }
  async firebaseLogin(input: FirebaseLoginDto) {
    const identity = await this.firebaseAuth.verifyIdToken(input.idToken);
    const defaultRole = input.role ?? Role.Client;

    return this.db.transaction(async (tx) => {
      let isNewUser = false;
      let user = await tx.findOne(User, {
        where: [{ firebaseUid: identity.uid }, { email: identity.email }],
        lock: { mode: 'pessimistic_write' },
      });

      if (!user) {
        isNewUser = true;
        user = await tx.save(User, {
          email: identity.email,
          role: defaultRole,
          active: true,
          passwordHash: null,
          firebaseUid: identity.uid,
          authProvider: identity.provider,
        });
      } else {
        if (!user.active) throw new UnauthorizedException();
        if (!user.firebaseUid) {
          await tx.update(User, user.id, {
            firebaseUid: identity.uid,
            authProvider: identity.provider,
          });
          user.firebaseUid = identity.uid;
          user.authProvider = identity.provider;
        }
      }

      await tx.delete(Session, { expiresAt: LessThanOrEqual(new Date()) });
      const s = tx.create(Session, {
        id: randomUUID(),
        userId: user.id,
        expiresAt: new Date(Date.now() + 7 * 86400000),
      });
      const tokens = this.issue(s, user);
      await tx.insert(Session, s);
      return { ...tokens, isNewUser };
    });
  }
  async verifyOtp({ challengeId, code }: OtpDto) {
    const result = await this.db.transaction(async (tx) => {
      const pending = await tx.findOneBy(LoginOtp, { challengeId });
      if (!pending) return null;
      const current = await tx.findOne(User, {
        where: { id: pending.userId },
        lock: { mode: 'pessimistic_write' },
      });
      const otp = await tx.findOne(LoginOtp, {
        where: { challengeId },
        lock: { mode: 'pessimistic_write' },
      });
      if (
        !current ||
        effectiveStatus(current) !== UserStatus.Active ||
        !otp ||
        !otp.mac ||
        otp.attempts >= 5 ||
        Date.now() - otp.sentAt.getTime() >= 300000
      )
        return null;
      if (
        !timingSafeEqual(
          Buffer.from(otp.mac),
          Buffer.from(this.mac(challengeId, code)),
        )
      ) {
        await tx.increment(LoginOtp, { challengeId }, 'attempts', 1);
        return null;
      }
      await tx.update(LoginOtp, { challengeId }, { mac: '' });
      await tx.delete(Session, { expiresAt: LessThanOrEqual(new Date()) });
      const s = tx.create(Session, {
        id: randomUUID(),
        userId: current.id,
        verifiedAt: new Date(),
        expiresAt: new Date(Date.now() + 7 * 86400000),
      });
      const tokens = this.issue(s, current);
      await tx.insert(Session, s);
      return tokens;
    });
    if (!result) throw new UnauthorizedException();
    return result;
  }
  async authenticate(token: string) {
    const c = this.claims(token, 'access');
    const s = await this.db.getRepository(Session).findOne({
      where: { id: c.sid, userId: c.sub },
      relations: { user: true },
    });
    if (
      !s ||
      effectiveStatus(s.user) !== UserStatus.Active ||
      s.expiresAt <= new Date()
    )
      throw new UnauthorizedException();
    return { principal: profile(s.user), sessionId: s.id };
  }
  async refresh(token: string) {
    const c = this.claims(token, 'refresh');
    const result = await this.db.transaction(async (tx) => {
      const user = await tx.findOne(User, {
        where: { id: c.sub },
        lock: { mode: 'pessimistic_write' },
      });
      const s = await tx.findOneBy(Session, { id: c.sid, userId: c.sub });
      if (!user || !s) return null;
      // Commit revocation before reporting replay to the client.
      if (s.refreshHash !== digest(token)) {
        await tx.delete(Session, s.id);
        return null;
      }
      const tokens = this.issue(s, user);
      await tx.update(Session, s.id, { refreshHash: s.refreshHash });
      return tokens;
    });
    if (!result) throw new UnauthorizedException();
    return result;
  }
  async logout(access: string, refresh: string) {
    for (const kind of ['access', 'refresh'] as const) {
      try {
        const c = this.claims(kind === 'access' ? access : refresh, kind);
        await this.db
          .getRepository(Session)
          .delete({ id: c.sid, userId: c.sub });
      } catch (error) {
        if (!(error instanceof UnauthorizedException)) throw error;
      }
    }
  }
  async change(id: string, input: ChangePasswordDto) {
    const user = await this.db
      .getRepository(User)
      .findOne({ where: { id }, select: { passwordHash: true } });
    if (!user?.passwordHash || !(await verify(user.passwordHash, input.currentPassword)))
      throw new UnauthorizedException();
    const passwordHash = await hash(input.newPassword);
    await this.db.transaction(async (tx) => {
      const result = await tx.update(
        User,
        { id, passwordHash: user.passwordHash },
        { passwordHash },
      );
      if (!result.affected) throw new UnauthorizedException();
      await tx.delete(LoginOtp, { userId: id });
      await tx.delete(Session, { userId: id });
    });
  }
}
