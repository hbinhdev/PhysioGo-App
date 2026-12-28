import { DocumentStorage } from '../dist/modules/providers/document-storage.js';
import { providerTests } from './providers.integration.mjs';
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
const adminUser = {
  email: randomUUID() + '@example.org',
  password: randomUUID(),
};
const second = { email: randomUUID() + '@example.org', password: randomUUID() };
const customer = {
  email: randomUUID() + '@example.org',
  password: randomUUID(),
};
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
const images = new Map();
const storage = app.get(DocumentStorage);
storage.upload = async (bytes) => {
  const id = randomUUID();
  images.set(id, bytes);
  return id;
};
storage.download = async (id) => images.get(id);
storage.remove = async (id) => images.delete(id);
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
    email: adminUser.email,
    passwordHash: await hash(adminUser.password),
    role: Role.Admin,
  });
  await me('').expect(401);
  await api.post(base + 'logout').expect(403);
  await post('login')
    .send({ ...adminUser, password: 'wrong' })
    .expect(401);
  const login = await signIn(adminUser);
  assert.equal(login.body.role, 'ADMIN');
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
  const admin = '/api/v1/admin/';
  const get = (route, cookie = a) =>
    api.get(admin + route).set('Cookie', cookie);
  const write = (route, data, cookie = a) =>
    api
      .post(admin + route)
      .set(headers)
      .set('Cookie', cookie)
      .send(data);
  await get('users', '').expect(401);
  await get('users?limit=101').expect(400);
  await get('users?sortBy=passwordHash').expect(400);
  await write('users/' + login.body.id + '/ban', { reason: 'self' }).expect(
    403,
  );
  await write('admins', { ...second, role: 'PROVIDER' }).expect(400);
  const created = await write('admins', second).expect(201);
  assert.equal(created.body.data.role, 'ADMIN');
  assert.ok(!('passwordHash' in created.body.data));
  await write('admins', second).expect(409);
  const list = await get(
    'admins?search=' + encodeURIComponent(second.email),
  ).expect(200);
  assert.equal(list.body.meta.totalItems, 1);
  const member = await users.save({
    email: customer.email,
    passwordHash: await hash(customer.password),
    role: Role.Customer,
  });
  const b = cookies(await signIn(customer));
  await get('users', b).expect(403);
  await write('admins', second, b).expect(403);
  await providerTests({
    customerId: member.id,
    images,
    storage,
    db: app.get(DataSource),
    api,
    admin,
    headers,
    get,
    write,
    a,
    b,
  });
  const path = 'users/' + member.id;
  const sessions = await get(path + '/sessions').expect(200);
  assert.equal(sessions.body.meta.totalItems, 1);
  assert.ok(!('refreshHash' in sessions.body.data[0]));
  await write(path + '/suspend', {
    reason: 'expired',
    suspendedUntil: new Date(0).toISOString(),
  }).expect(400);
  await write(path + '/suspend', {
    reason: 'manual review',
    suspendedUntil: new Date(Date.now() + 60000).toISOString(),
  }).expect(200);
  await me(b).expect(401);
  await post('refresh', b).expect(401);
  assert.equal((await get(path).expect(200)).body.data.status, 'SUSPENDED');
  await write(path + '/reactivate', { reason: 'approved' }).expect(200);
  await write(path + '/ban', { reason: 'test' }).expect(200);
  await write(path + '/ban', { reason: 'duplicate' }).expect(409);
  await write(path + '/reactivate', { reason: 'reviewed' }).expect(200);
  await write(path + '/revoke-sessions', { reason: 'test' }).expect(200);
  const activity = await get(path + '/activity').expect(200);
  assert.equal(activity.body.meta.totalItems, 5);
  await get('audit-logs/' + activity.body.data[0].id).expect(200);
  await get('audit-logs?targetId=' + member.id).expect(200);
  await app
    .get(DataSource)
    .query(
      'UPDATE auth_sessions SET "verifiedAt"=now()-interval \'6 minutes\' WHERE "userId"=$1',
      [login.body.id],
    );
  await write('users/' + created.body.data.id + '/ban', {
    reason: 'stale',
  }).expect(403);
  const rotated = cookies(await post('refresh', a).expect(200));
  await me(rotated).expect(200);
  await post('refresh', a).expect(401);
  await me(rotated).expect(401);
  const fresh = cookies(await signIn(adminUser));
  await post('logout', fresh).expect(204);
  await me(fresh).expect(401);
  const final = cookies(await signIn(adminUser));
  await post('password', final)
    .send({ currentPassword: adminUser.password, newPassword: randomUUID() })
    .expect(204);
  await me(final).expect(401);
  await post('login').send(adminUser).expect(429);
  console.log('Auth integration passed');
} finally {
  const actor = await users.findOneBy({ email: adminUser.email });
  if (actor)
    await app
      .get(DataSource)
      .query('DELETE FROM audit_logs WHERE "actorId"=$1', [actor.id]);
  await users.delete([
    { email: adminUser.email },
    { email: customer.email },
    { email: second.email },
  ]);
  await app.close();
}
