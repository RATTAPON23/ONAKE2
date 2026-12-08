-- Apply once to the separate application database (APP_DB_NAME), never to HOSxP.
-- Public displays default to enabled; authorized staff can change this setting from the dashboard.
ALTER TABLE rx_display_settings
  ADD COLUMN audio_enabled TINYINT(1) NOT NULL DEFAULT 1;
