-- Run this once against the separate application database (APP_DB_NAME, default `onakae_app`).
-- These are tables for the separate queue application database.
-- Do NOT run this against the HOSxP `hos` database.
CREATE TABLE IF NOT EXISTS rx_call_disp_pcsetchanel (
  pcname VARCHAR(255) NOT NULL PRIMARY KEY,
  ipaddress VARCHAR(100) NULL,
  chanel VARCHAR(2) NULL,
  print_server VARCHAR(255) NULL,
  ptcall VARCHAR(1) NULL,
  displayscreen VARCHAR(1) NULL DEFAULT '1'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rx_call_ptname (
  hn VARCHAR(100) NOT NULL PRIMARY KEY,
  vn VARCHAR(100) NULL,
  calltime DATETIME NULL,
  ptname_call VARCHAR(255) NULL,
  ptname_tv_display VARCHAR(255) NULL,
  call_chanel VARCHAR(10) NULL,
  call1 VARCHAR(1) NULL,
  KEY ix_rx_call_time (calltime)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rx_tv_display (
  hn VARCHAR(100) NOT NULL PRIMARY KEY,
  ptname VARCHAR(255) NULL,
  calltime TIME NULL,
  chanel VARCHAR(100) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rx_display_settings (
  setting_id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  voice_rate DECIMAL(3,2) NOT NULL DEFAULT 1.20,
  audio_enabled TINYINT(1) NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO rx_display_settings (setting_id, voice_rate, audio_enabled) VALUES (1, 1.20, 1);

CREATE TABLE IF NOT EXISTS rx_queue_workflow (
  vn VARCHAR(100) NOT NULL PRIMARY KEY,
  hn VARCHAR(100) NOT NULL,
  queue_date DATE NOT NULL,
  queue_number VARCHAR(50) NULL,
  channel VARCHAR(10) NULL,
  status ENUM('waiting', 'called', 'hold', 'completed') NOT NULL DEFAULT 'waiting',
  call_revision BIGINT UNSIGNED NOT NULL DEFAULT 0,
  updated_by VARCHAR(100) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_rx_queue_workflow_date_status (queue_date, status),
  KEY ix_rx_queue_workflow_hn_date (hn, queue_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rx_disp_time (
  vn VARCHAR(100) NOT NULL PRIMARY KEY,
  hn VARCHAR(100) NULL,
  vstdate DATE NULL,
  vsttime TIME NULL,
  rxtime TIME NULL,
  cashiertime TIME NULL,
  stickertime TIME NULL,
  dispentime TIME NULL,
  calltime TIME NULL,
  pharmacy VARCHAR(255) NULL,
  updateflag VARCHAR(1) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rx_disp_report (
  vn VARCHAR(100) NOT NULL PRIMARY KEY,
  hn VARCHAR(100) NULL,
  vstdate DATE NULL,
  vsttime TIME NULL,
  rxtime TIME NULL,
  cashiertime TIME NULL,
  stickertime TIME NULL,
  dispentime TIME NULL,
  calltime TIME NULL,
  phar VARCHAR(255) NULL,
  updateflag VARCHAR(1) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rx_med_error_report (
  id VARCHAR(100) NOT NULL PRIMARY KEY,
  me_report_date DATETIME NULL,
  me_date DATE NULL,
  me_department VARCHAR(100) NULL,
  me_event VARCHAR(10) NULL,
  me_event_detail VARCHAR(10) NULL,
  me_drugname1 VARCHAR(255) NULL,
  me_drugname2 VARCHAR(255) NULL,
  me_icode1 VARCHAR(100) NULL,
  me_icode2 VARCHAR(100) NULL,
  me_level VARCHAR(10) NULL,
  me_solve VARCHAR(255) NULL,
  me_phar VARCHAR(100) NULL,
  updateflag VARCHAR(1) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rx_youtube_video (video_id TEXT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS rx_chanel_call (
  id VARCHAR(1) NOT NULL PRIMARY KEY,
  pcname VARCHAR(255) NULL,
  chanel VARCHAR(100) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  role ENUM('admin', 'staff') NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_username (username),
  KEY ix_users_role_active (role, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
