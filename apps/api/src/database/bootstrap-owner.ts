import { isEmail } from 'class-validator';
import { hash } from 'argon2';
import db from './data-source.js';
import { User, Role } from '../modules/auth/entities/user.entity.js';
const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
const password = process.env.OWNER_PASSWORD;
if (
  !email ||
  !isEmail(email) ||
  !password ||
  password.length < 12 ||
  password.length > 128
)
  throw Error('Set OWNER_EMAIL and OWNER_PASSWORD (12–128 characters)');
await db.initialize();
try {
  await db.transaction(async (tx) => {
    await tx.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
    if (await tx.existsBy(User, { role: Role.Owner }))
      throw Error('Owner already exists');
    await tx.insert(User, {
      email,
      passwordHash: await hash(password),
      role: Role.Owner,
    });
  });
} finally {
  await db.destroy();
}
