import mysql from 'mysql2/promise';

export function createAppPool(env = process.env) {
  if (!env.APP_DB_HOST || !env.APP_DB_USER || !env.APP_DB_PASSWORD) return null;

  return mysql.createPool({
    host: env.APP_DB_HOST,
    port: Number(env.APP_DB_PORT || 3306),
    user: env.APP_DB_USER,
    password: env.APP_DB_PASSWORD,
    database: env.APP_DB_NAME || 'onakae_app',
    charset: 'utf8mb4',
    waitForConnections: true,
    connectionLimit: Number(env.APP_DB_CONNECTION_LIMIT || 5),
    queueLimit: 0,
    dateStrings: true,
    timezone: '+07:00'
  });
}
