-- Apply to the separate application database (APP_DB_NAME), never to HOSxP.
-- Announcement event IDs are derived from call metadata; no rx_call_ptname column is required.
CREATE TABLE IF NOT EXISTS rx_display_settings (
  setting_id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  voice_rate DECIMAL(3,2) NOT NULL DEFAULT 1.20,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO rx_display_settings (setting_id, voice_rate) VALUES (1, 1.20);
