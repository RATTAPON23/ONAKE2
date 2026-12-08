-- Optional: run on the MySQL server that will host the app database.
-- Requires a database-admin account. This creates a separate schema; it does not touch `hos`.
CREATE DATABASE IF NOT EXISTS onakae_app
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
