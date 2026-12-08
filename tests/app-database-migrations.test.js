import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  applyAppDatabaseMigration,
  databaseErrorMessage,
  initializeAppDatabase,
  initializeAppDatabaseSafely,
} from '../services/appDatabaseMigrations.js';

test('applies the supplied migration once through the application database pool', async () => {
  const statements = [];
  const pool = {
    async query(sql) {
      statements.push(sql);
    }
  };
  const migrationSql = 'CREATE TABLE IF NOT EXISTS rx_queue_workflow (vn VARCHAR(100) PRIMARY KEY)';

  await applyAppDatabaseMigration(pool, migrationSql);

  assert.deepEqual(statements, [migrationSql]);
});

test('reports invalid migration input instead of silently skipping it', async () => {
  await assert.rejects(applyAppDatabaseMigration(null, 'CREATE TABLE test (id INT)'), /pool is required/);
  await assert.rejects(applyAppDatabaseMigration({ query() {} }, ''), /non-empty string/);
});

test('initializes all application tables and keeps the default display setting idempotent', async () => {
  const schemaSql = await readFile(new URL('../schema.sql', import.meta.url), 'utf8');
  const queries = [];
  const pool = {
    async query(sql) {
      queries.push(sql);
      if (sql.includes('INFORMATION_SCHEMA.TABLES')) return [[], []];
      if (sql.includes('INFORMATION_SCHEMA.COLUMNS')) return [[{ COLUMN_NAME: 'present' }], []];
      return [{ affectedRows: 1 }, []];
    },
    async execute(sql) {
      queries.push(sql);
      return [[], []];
    }
  };

  const result = await initializeAppDatabase(pool, schemaSql);

  assert.equal(result.adminStatus, 'not-configured');
  assert.ok(result.tableCount >= 8);
  assert.match(schemaSql, /displayscreen VARCHAR\(1\) NULL DEFAULT '1'/);
  assert.ok(queries.some(sql => /CREATE TABLE IF NOT EXISTS rx_display_settings/.test(sql)));
  assert.ok(queries.some(sql => /CREATE TABLE IF NOT EXISTS rx_queue_workflow/.test(sql)));
  assert.ok(queries.some(sql => /CREATE TABLE IF NOT EXISTS rx_disp_time/.test(sql)));
  assert.ok(queries.some(sql => /CREATE TABLE IF NOT EXISTS rx_call_disp_pcsetchanel/.test(sql)));
  assert.ok(queries.some(sql => /CREATE TABLE IF NOT EXISTS rx_tv_display/.test(sql)));
  assert.ok(queries.some(sql => /INSERT IGNORE INTO rx_display_settings/.test(sql)));
  assert.ok(queries.findIndex(sql => /CREATE TABLE IF NOT EXISTS rx_display_settings/.test(sql))
    < queries.findIndex(sql => /INSERT IGNORE INTO rx_display_settings/.test(sql)));
});

test('adds missing compatibility columns without changing existing schema columns', async () => {
  const queries = [];
  const pool = {
    async query(sql, params) {
      queries.push({ sql, params });
      if (sql.includes('INFORMATION_SCHEMA.TABLES')) return [[{ TABLE_NAME: params[0] }], []];
      if (sql.includes('INFORMATION_SCHEMA.COLUMNS')) {
        return [['audio_enabled', 'announcement_id'].includes(params[1]) ? [] : [{ COLUMN_NAME: params[1] }], []];
      }
      return [{ affectedRows: 1 }, []];
    },
    async execute() {
      return [[{ id: 1 }], []];
    }
  };

  await initializeAppDatabase(pool, 'CREATE TABLE IF NOT EXISTS rx_display_settings (setting_id TINYINT PRIMARY KEY);');

  const alters = queries.filter(item => item.sql.startsWith('ALTER TABLE'));
  assert.deepEqual(alters.map(item => item.sql), [
    'ALTER TABLE `rx_display_settings` ADD COLUMN `audio_enabled` TINYINT(1) NOT NULL DEFAULT 1',
  ]);
  assert.ok(!queries.some(item => /announcement_id/.test(item.sql)));
  assert.ok(!queries.some(item => /CREATE TABLE IF NOT EXISTS rx_display_settings/.test(item.sql)));
});

test('skips CREATE statements for tables already present in the queue application database', async () => {
  const queries = [];
  const pool = {
    async query(sql, params = []) {
      queries.push({ sql, params });
      if (sql.includes('INFORMATION_SCHEMA.TABLES')) return [[{ TABLE_NAME: params[0] }], []];
      if (sql.includes('INFORMATION_SCHEMA.COLUMNS')) return [[{ COLUMN_NAME: params[1] }], []];
      return [{ affectedRows: 1 }, []];
    },
    async execute() {
      return [[{ id: 1 }], []];
    }
  };
  const schemaSql = await readFile(new URL('../schema.sql', import.meta.url), 'utf8');

  await initializeAppDatabase(pool, schemaSql);

  assert.equal(queries.filter(item => item.sql.startsWith('CREATE TABLE')).length, 0);
  assert.ok(!queries.some(item => /CREATE TABLE IF NOT EXISTS rx_call_disp_pcsetchanel/.test(item.sql)));
  assert.ok(!queries.some(item => /CREATE TABLE IF NOT EXISTS rx_tv_display/.test(item.sql)));
});

test('creates an initial administrator only from explicitly configured credentials', async () => {
  const calls = [];
  const pool = {
    async query(sql) {
      calls.push({ sql });
      if (sql.includes('INFORMATION_SCHEMA.TABLES')) return [[], []];
      return [[{ COLUMN_NAME: 'present' }], []];
    },
    async execute(sql, params = []) {
      calls.push({ sql, params });
      if (sql.startsWith('SELECT id FROM users WHERE role')) return [[], []];
      if (sql.startsWith('SELECT id FROM users WHERE username')) return [[], []];
      if (sql.startsWith('INSERT INTO users')) return [{ affectedRows: 1 }, []];
      return [[], []];
    }
  };

  const result = await initializeAppDatabase(
    pool,
    'CREATE TABLE IF NOT EXISTS users (id INT PRIMARY KEY);',
    { username: 'admin.test', password: 'correct horse battery staple', fullName: 'ผู้ดูแลทดสอบ' }
  );

  const insert = calls.find(call => call.sql.startsWith('INSERT INTO users'));
  assert.equal(result.adminStatus, 'created');
  assert.equal(insert.params[0], 'admin.test');
  assert.notEqual(insert.params[1], 'correct horse battery staple');
});

test('translates missing-table and connection errors for the user interface', () => {
  assert.match(databaseErrorMessage({ code: 'ER_NO_SUCH_TABLE' }), /ขาดตารางที่จำเป็น/);
  assert.match(databaseErrorMessage({ code: 'ER_TABLEACCESS_DENIED_ERROR' }), /ไม่มีสิทธิ์สร้างตาราง/);
  assert.match(databaseErrorMessage({ code: 'ECONNREFUSED' }), /เชื่อมต่อฐานข้อมูลไม่สำเร็จ/);
  assert.equal(databaseErrorMessage({ code: 'OTHER_ERROR' }), null);
});

test('allows startup to continue when the app database account cannot create a missing table', async () => {
  const warnings = [];
  const accessDenied = Object.assign(new Error('CREATE denied'), { code: 'ER_TABLEACCESS_DENIED_ERROR' });
  const pool = {
    async query(sql) {
      if (sql.includes('INFORMATION_SCHEMA.TABLES')) return [[], []];
      throw accessDenied;
    },
    async execute() {
      return [[], []];
    }
  };
  const logger = { warn: (...args) => warnings.push(args) };

  const result = await initializeAppDatabaseSafely(
    pool,
    'CREATE TABLE IF NOT EXISTS rx_queue_workflow (vn VARCHAR(100) PRIMARY KEY);',
    {},
    logger
  );

  assert.equal(result.initialized, false);
  assert.equal(result.error, accessDenied);
  assert.match(warnings[0][0], /App DB cannot create or alter its schema/);
});
