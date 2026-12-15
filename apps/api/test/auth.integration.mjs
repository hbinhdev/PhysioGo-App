import { OtpMailer } from '../dist/modules/auth/otp-mailer.js';
import { LoginOtp } from '../dist/modules/auth/entities/otp.entity.js';
import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DataSource } from 'typeorm';
import cookieParser from 'cookie-parser';
import { hash } from 'argon2';
import { AppModule } from '../dist/app.module.js';
import { User, Role } from '../dist/modules/auth/entities/user.entity.js';
if (
  process.env.NODE_ENV === 'production' ||
  !['localhost', '127.0.0.1'].includes(
    new URL(process.env.DATABASE_URL).hostname,
  )
)
  throw Error('Local database only');
const app = await NestFactory.create(AppModule, { logger: ['error'] });
app.use(cookieParser());
app.setGlobalPrefix('api/v1');
app.useGlobalPipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
);
await app.init();
const users = app.get(DataSource).getRepository(User);
const owner = { email: randomUUID() + '@example.org', password: randomUUID() };
const staff = { email: randomUUID() + '@example.org', password: randomUUID() };
const api = request(app.getHttpServer()),
  base = '/api/v1/auth/';
const headers = {
  Origin: process.env.CORS_ORIGIN.split(',')[0],
  'X-CSRF': '1',
};
const post = (route, cookie = '') =>
  api
    .post(base + route)
    .set(headers)
    .set('Cookie', cookie);
const cookies = (r) =>
  r.headers['set-cookie'].map((v) => v.split(';')[0]).join('; ');
const inbox = new Map();
app.get(OtpMailer).send = async (email, code) => {
  inbox.set(email, code);
};
const otps = app.get(DataSource).getRepository(LoginOtp);
async function signIn(account) {
  const user = await users.findOneByOrFail({ email: account.email });
  await otps.update(
    { userId: user.id },
    { sentAt: new Date(Date.now() - 61000) },
  );
  const challenge = await post('login').send(account).expect(202);
  assert.equal(challenge.headers['set-cookie'], undefined);
  assert.deepEqual(Object.keys(challenge.body).sort(), [
    'challengeId',
    'expiresIn',
    'resendAfter',
  ]);
  const code = inbox.get(account.email);
  assert.match(code, /^[0-9]{6}$/);
  const challengeId = challenge.body.challengeId;
  await post('verify-otp')
    .send({ challengeId, code: code === '000000' ? '000001' : '000000' })
    .expect(401);
  const response = await post('verify-otp')
    .send({ challengeId, code })
    .expect(200);
  await post('verify-otp').send({ challengeId, code }).expect(401);
  return response;
}
const me = (c) => api.get(base + 'me').set('Cookie', c);
try {
  await users.insert({
    email: owner.email,
    passwordHash: await hash(owner.password),
    role: Role.Owner,
  });
  await me('').expect(401);
  await api.post(base + 'logout').expect(403);
  await post('login')
    .send({ ...owner, password: 'wrong' })
    .expect(401);
  const login = await signIn(owner);
  assert.equal(login.body.role, 'OWNER');
  assert.deepEqual(Object.keys(login.body).sort(), ['email', 'id', 'role']);
  assert.ok(
    login.headers['set-cookie'].every(
      (v) => v.includes('HttpOnly') && v.includes('SameSite=Strict'),
    ),
  );
  assert.match(login.headers['set-cookie'][0], /Max-Age=86400;/);
  assert.match(login.headers['set-cookie'][1], /Max-Age=604(800|799);/);
  const a = cookies(login);
  await me(a).expect(200);
  await post('staff', a)
    .send({ ...staff, role: 'OWNER' })
    .expect(400);
  const member = await post('staff', a)
    .send({ ...staff, role: 'TECHNICIAN' })
    .expect(201);
  const b = cookies(await signIn(staff));
  await post('staff', b).send({}).expect(403);
  await api
    .patch(base + 'staff/' + member.body.id)
    .set(headers)
    .set('Cookie', a)
    .send({ active: false })
    .expect(204);
  await me(b).expect(401);
  const rotated = cookies(await post('refresh', a).expect(200));
  await me(rotated).expect(200);
  await post('refresh', a).expect(401);
  await me(rotated).expect(401);
  const fresh = cookies(await signIn(owner));
  await post('logout', fresh).expect(204);
  await me(fresh).expect(401);
  const final = cookies(await signIn(owner));
  await post('password', final)
    .send({ currentPassword: owner.password, newPassword: randomUUID() })
    .expect(204);
  await me(final).expect(401);
  await post('login').send(owner).expect(429);
  console.log('Auth integration passed');
} finally {
  await users.delete([{ email: owner.email }, { email: staff.email }]);
  await app.close();
}
