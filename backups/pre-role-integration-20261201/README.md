# ONAKAE JavaScript web app

This is a JavaScript replacement workspace for the PHP application in `../onakae`. It serves the web UI and API from one Node.js process. It reads patient and medication data from the existing HOSxP database and stores its own queue/settings/report tables in a separate application database.

## Included workflows

- HOSxP user sign-in (checks the legacy `opduser.passweb` MD5 value).
- Today's OPD queue, active IPD list, patient lookup, allergy and visit history, future appointments, and prescription details.
- Patient call queue and a public TV display at `/display.html`.
- Per-workstation receiving-channel and sticker-printer selection.
- Dispensing-time, drug-instruction, and Med Error API routes.

## Run locally

1. Install Node.js 20 or newer.
2. In this folder, run `npm install`.
3. Ask the database administrator to create a separate database/schema named `onakae_app` (or another name) on the same or a different MySQL server. They can review and run `create_app_database.sql` on that MySQL server. Do not create it inside the HOSxP `hos` database.
4. Copy `.env.example` to `.env`; fill in both sets of connection values: `HOSXP_DB_*` for read access to HOSxP, and `APP_DB_*` for the separate app database. Set a long random `SESSION_SECRET` too.
5. Ask the database administrator to run `schema.sql` while connected to the separate app database. It creates only the app-owned tables there.
6. Run `npm start`, then open `http://localhost:3000`.

The application intentionally does not embed the old PHP database password. The HOSxP account needs read access to the clinical tables and, only if the drug-instruction editor is used, update access to the existing `opitemrece` table. The separate app database account needs read/write access to its own schema. The app does not create or write `rx_*` tables in HOSxP. For production, serve through HTTPS, set `NODE_ENV=production`, use a private `SESSION_SECRET`, and use a managed session store. The included in-memory session store is intended for local/single-process evaluation; sessions end when the process restarts.

## Test the queue with no backup records

For a local demo without any HOSxP visits, set `DEMO_MODE=true` in `.env`, stop the app with `Ctrl+C`, and start it again with `npm start`. Sign in with username `demo` and password `demo`. The app supplies clearly synthetic OPD/IPD patients and sample medication details. Calls and dispense confirmations exist only in server memory and disappear when the app restarts. Demo mode makes no database connections or writes, even if database settings are present. It is automatically disabled when `NODE_ENV=production`.

## API overview

`/api/health` reports connection status for both HOSxP and the separate app database. Authenticated routes cover `/api/auth`, `/api/queue`, `/api/patients`, `/api/calls`, `/api/dispensing`, `/api/med-errors`, and `/api/settings`. `/api/display` is public so a TV browser can show the current call list without signing in.

## Migration notes

This is a new implementation, not a line-by-line port of every PHP endpoint. Existing HOSxP query routines and their stored functions remain a dependency where referenced (for example `DoctorName`). The legacy sticker-printer queue code referenced a `sticker_print_data.php` endpoint that is not present in the supplied source folder; the new app can save the workstation's sticker printer selection but does not yet submit full legacy `doctor_order_print` sticker jobs. The old server-side Google TTS pages are replaced with browser speech synthesis for call announcements.
