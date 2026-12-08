-- Apply only to the separate application database (APP_DB_NAME).
-- Keeps queue workflow state outside the HOSxP database and preserves existing queue records.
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
