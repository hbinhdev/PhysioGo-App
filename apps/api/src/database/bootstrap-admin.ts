import { isEmail } from 'class-validator';
import { hash } from 'argon2';
import db from './data-source.js';
import { User, Role } from '../modules/auth/entities/user.entity.js';
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
if (
  !email ||
  !isEmail(email) ||
  !password ||
  password.length < 12 ||
  password.length > 128
)
  throw Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (12–128 characters)');
await db.initialize();
try {
  await db.transaction(async (tx) => {
    await tx.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
    if (await tx.existsBy(User, { role: Role.Admin }))
      throw Error('Admin already exists');
    await tx.insert(User, {
      email,
      passwordHash: await hash(password),
      role: Role.Admin,
    });
  });
} finally {
  await db.destroy();
}
