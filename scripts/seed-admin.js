import 'dotenv/config';
import { createAppPool } from '../config/database.js';
import { hashPassword, isValidPassword } from '../lib/password.js';

const username = String(process.env.ADMIN_USER || '').trim();
const password = process.env.ADMIN_PASSWORD;
const fullName = String(process.env.ADMIN_FULL_NAME || 'System Administrator').trim();

if (!/^[A-Za-z0-9._-]{3,100}$/.test(username)) {
  throw new Error('ADMIN_USER must be 3-100 characters using letters, numbers, dot, dash, or underscore');
}
if (!isValidPassword(password)) {
  throw new Error('ADMIN_PASSWORD must be 12-128 characters');
}
if (!fullName || fullName.length > 255) {
  throw new Error('ADMIN_FULL_NAME must be 1-255 characters');
}

const pool = createAppPool();
if (!pool) {
  throw new Error('APP_DB_HOST, APP_DB_USER, and APP_DB_PASSWORD are required');
}

try {
  const [existing] = await pool.execute('SELECT id FROM users WHERE username = ? LIMIT 1', [username]);
  if (existing.length) {
    throw new Error('The requested admin username already exists; provisioning does not overwrite accounts');
  }

  const passwordHash = await hashPassword(password);
  await pool.execute(
    "INSERT INTO users (username, password_hash, full_name, role, is_active) VALUES (?, ?, ?, 'admin', 1)",
    [username, passwordHash, fullName]
  );
  console.log('Initial admin account created.');
} finally {
  await pool.end();
}
