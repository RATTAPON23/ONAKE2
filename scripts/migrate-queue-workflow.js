import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { createAppPool } from '../config/database.js';
import { applyAppDatabaseMigration } from '../services/appDatabaseMigrations.js';

let pool;

try {
  pool = createAppPool();
  if (!pool) {
    throw new Error('APP_DB_HOST, APP_DB_USER, and APP_DB_PASSWORD are required');
  }

  const migrationSql = await readFile(
    new URL('../migrations/002_create_queue_workflow.sql', import.meta.url),
    'utf8'
  );
  await applyAppDatabaseMigration(pool, migrationSql);
  console.log(`Queue workflow migration applied to ${process.env.APP_DB_NAME || 'onakae_app'}.`);
} catch (error) {
  console.error('Queue workflow migration failed:', error.message);
  process.exitCode = 1;
} finally {
  if (pool) await pool.end();
}
