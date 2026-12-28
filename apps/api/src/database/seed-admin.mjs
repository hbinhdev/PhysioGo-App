import 'dotenv/config';
import { hash } from 'argon2';
import pg from 'pg';

const email = (process.env.SEED_ADMIN_EMAIL || 'admin@gmail.com')
  .trim()
  .toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD || '123456';

const client = new pg.Client(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
        host: process.env.POSTGRES_HOST || 'localhost',
        port: Number(process.env.POSTGRES_PORT || 5432),
        user: process.env.POSTGRES_USER || 'postgres',
        password: process.env.POSTGRES_PASSWORD || 'postgres',
        database: process.env.POSTGRES_DB || 'app_db',
      }
);

await client.connect();
try {
  const colsRes = await client.query(
    `SELECT column_name FROM information_schema.columns WHERE table_name = 'users'`
  );
  const cols = new Set(colsRes.rows.map((r) => r.column_name));
  const passwordCol = cols.has('passwordHash')
    ? '"passwordHash"'
    : cols.has('password_hash')
      ? 'password_hash'
      : null;

  if (!passwordCol) {
    throw new Error(`Password column not found in users table: ${[...cols].join(', ')}`);
  }

  const passwordHash = await hash(password);
  const existing = await client.query(
    'SELECT id FROM users WHERE lower(email) = $1 LIMIT 1',
    [email]
  );

  if (existing.rowCount > 0) {
    const sets = [`${passwordCol} = $1`, `role = 'ADMIN'`];
    if (cols.has('active')) sets.push('active = true');
    if (cols.has('status')) sets.push(`status = 'ACTIVE'`);
    if (cols.has('suspendedUntil')) sets.push('"suspendedUntil" = NULL');
    await client.query(
      `UPDATE users SET ${sets.join(', ')} WHERE id = $2`,
      [passwordHash, existing.rows[0].id]
    );
    console.log(`Updated admin account: ${email}`);
  } else {
    const insertCols = ['email', passwordCol, 'role'];
    const insertVals = ['$1', '$2', `'ADMIN'`];
    if (cols.has('active')) {
      insertCols.push('active');
      insertVals.push('true');
    }
    if (cols.has('status')) {
      insertCols.push('status');
      insertVals.push(`'ACTIVE'`);
    }
    await client.query(
      `INSERT INTO users (${insertCols.join(', ')}) VALUES (${insertVals.join(', ')})`,
      [email, passwordHash]
    );
    console.log(`Created admin account: ${email}`);
  }
} finally {
  await client.end();
}
