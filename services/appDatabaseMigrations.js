import { hashPassword, isValidPassword } from '../lib/password.js';

const COMPATIBILITY_COLUMNS = [
  { table: 'rx_display_settings', column: 'voice_rate', definition: 'DECIMAL(3,2) NOT NULL DEFAULT 1.20' },
  { table: 'rx_display_settings', column: 'audio_enabled', definition: 'TINYINT(1) NOT NULL DEFAULT 1' },
];

export function splitSqlStatements(sql) {
  if (typeof sql !== 'string' || !sql.trim()) {
    throw new TypeError('Schema SQL must be a non-empty string');
  }
  return sql.split(';').map(statement => statement.trim()).filter(Boolean);
}

export async function applyAppDatabaseMigration(pool, sql) {
  if (!pool || typeof pool.query !== 'function') {
    throw new TypeError('An application database pool is required');
  }
  if (typeof sql !== 'string' || !sql.trim()) {
    throw new TypeError('Migration SQL must be a non-empty string');
  }

  await pool.query(sql);
}

async function ensureCompatibilityColumns(pool) {
  for (const { table, column, definition } of COMPATIBILITY_COLUMNS) {
    const [rows] = await pool.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [table, column]
    );
    if (!rows.length) {
      await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
    }
  }
}

async function ensureInitialAdmin(pool, credentials = {}) {
  const username = String(credentials.username || '').trim();
  const password = credentials.password;

  if (!username && !password) {
    const [admins] = await pool.execute(
      "SELECT id FROM users WHERE role = 'admin' AND is_active = 1 LIMIT 1"
    );
    return admins.length ? 'existing' : 'not-configured';
  }

  if (!/^[A-Za-z0-9._-]{3,100}$/.test(username)) {
    throw new Error('ADMIN_USER must be 3-100 characters using letters, numbers, dot, dash, or underscore');
  }
  if (!isValidPassword(password)) {
    throw new Error('ADMIN_PASSWORD must be 12-128 characters');
  }

  const fullName = String(credentials.fullName || 'System Administrator').trim();
  if (!fullName || fullName.length > 255) {
    throw new Error('ADMIN_FULL_NAME must be 1-255 characters');
  }

  const [admins] = await pool.execute(
    "SELECT id FROM users WHERE role = 'admin' AND is_active = 1 LIMIT 1"
  );
  if (admins.length) return 'existing';

  const [existingUser] = await pool.execute(
    'SELECT id FROM users WHERE username = ? LIMIT 1',
    [username]
  );
  if (existingUser.length) {
    throw new Error('ADMIN_USER already exists; refusing to overwrite the account');
  }

  const passwordHash = await hashPassword(password);
  const [result] = await pool.execute(
    "INSERT INTO users (username, password_hash, full_name, role, is_active) VALUES (?, ?, ?, 'admin', 1)",
    [username, passwordHash, fullName]
  );
  return result.affectedRows === 1 ? 'created' : 'existing';
}

export async function initializeAppDatabase(pool, schemaSql, adminCredentials = {}) {
  if (!pool || typeof pool.query !== 'function' || typeof pool.execute !== 'function') {
    throw new TypeError('An application database pool is required');
  }

  const statements = splitSqlStatements(schemaSql);
  const createStatements = statements.filter(statement => /\bCREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\b/i.test(statement));
  const seedStatements = statements.filter(statement => !createStatements.includes(statement));
  if (!createStatements.length) {
    throw new Error('Schema SQL does not contain any CREATE TABLE IF NOT EXISTS statements');
  }

  for (const statement of createStatements) {
    const tableName = statement.match(/\bCREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+`?([A-Za-z0-9_]+)`?/i)?.[1];
    if (!tableName) throw new Error('Unable to identify a table in schema SQL');
    const [existingTables] = await pool.query(
      `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
      [tableName]
    );
    if (!existingTables.length) await pool.query(statement);
  }

  await ensureCompatibilityColumns(pool);

  for (const statement of seedStatements) {
    await pool.query(statement);
  }

  const adminStatus = await ensureInitialAdmin(pool, adminCredentials);
  return { adminStatus, tableCount: createStatements.length };
}

export async function initializeAppDatabaseSafely(pool, schemaSql, adminCredentials = {}, logger = console) {
  try {
    return {
      initialized: true,
      result: await initializeAppDatabase(pool, schemaSql, adminCredentials),
    };
  } catch (error) {
    if (['ER_TABLEACCESS_DENIED_ERROR', 'ER_DBACCESS_DENIED_ERROR'].includes(error?.code)) {
      logger.warn('[startup] App DB cannot create or alter its schema. Ask the database administrator to apply schema.sql to onakae_app or grant the APP_DB_* account the required privileges:', error.message);
    } else {
      logger.warn('[startup] Application database schema initialization was skipped; the server will still start:', error.code || '', error.message);
    }
    return { initialized: false, error };
  }
}

export function databaseErrorMessage(error) {
  if (error?.code === 'ER_NO_SUCH_TABLE') {
    return 'ฐานข้อมูลแอปยังขาดตารางที่จำเป็น กรุณาตรวจสอบการเตรียมฐานข้อมูล';
  }
  if (['ER_TABLEACCESS_DENIED_ERROR', 'ER_DBACCESS_DENIED_ERROR'].includes(error?.code)) {
    return 'บัญชีฐานข้อมูลแอปไม่มีสิทธิ์สร้างตาราง กรุณาให้ผู้ดูแลเตรียม schema ในฐานข้อมูล onakae_app';
  }
  if (['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'PROTOCOL_CONNECTION_LOST', 'ER_ACCESS_DENIED_ERROR'].includes(error?.code)) {
    return 'เชื่อมต่อฐานข้อมูลไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อและสิทธิ์ฐานข้อมูล';
  }
  return null;
}
