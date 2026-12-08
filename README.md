# ONAKAE JavaScript web app

This is a JavaScript replacement workspace for the PHP application in `../onakae`. It serves the web UI and API from one Node.js process. It reads patient and medication data from the existing HOSxP database and stores its own queue/settings/report tables and application accounts in a separate application database.

## Included workflows

- HOSxP staff sign-in (checks the legacy `opduser.passweb` MD5 value) and application-account sign-in for `admin`/`staff`.
- Admin-only user management; application passwords are stored as scrypt hashes in the separate app database.
- Today's OPD queue, active IPD list, patient lookup, allergy and visit history, future appointments, and prescription details.
- Patient call queue and a public TV display at `/display.html`.
- Dashboard queue controls for calling, next waiting queue, recall, hold, and completion. Queue workflow state is stored in the separate app database.
- Per-workstation receiving-channel and sticker-printer selection.
- Female offline announcement clips for numeric queues, Thai Google TTS for lettered queues with an offline digit-clip fallback, synchronized queue announcements, and shared playback-rate controls.
- Dispensing-time, drug-instruction, and Med Error API routes.
- Active UI markup/entry points are under `public/`; design tokens and screen/component styles/scripts are under `home/`, with workflow/API modules under `frontend/`. The imported React/Next.js CMS is retained under `legacy/home-cms/` and is not served by Express.

## Run locally

1. Install Node.js 20 or newer.
2. In this folder, run `npm install`.
3. Ask the database administrator to create a separate database/schema named `onakae_app` (or another name) on the same or a different MySQL server. They can review and run `create_app_database.sql` on that MySQL server. Do not create it inside the HOSxP `hos` database.
4. Copy `.env.example` to `.env`; fill in both sets of connection values: `HOSXP_DB_*` for read access to HOSxP, and `APP_DB_*` for the separate app database. Set a long random `SESSION_SECRET` too.
5. On startup, the app checks `schema.sql` against the separate queue database before listening for requests. Existing tables are left untouched; missing tables or supported columns are created only when needed. If the account lacks the required permission, the app warns and continues starting, and a database administrator can apply the schema.
6. This automatic initialization targets only `APP_DB_NAME`; it never runs against HOSxP. For older databases, the existing migration files remain available for review and manual application by the database administrator.
7. Set `ADMIN_USER`, `ADMIN_PASSWORD` (12-128 characters), and optionally `ADMIN_FULL_NAME` in `.env` to create the initial admin automatically if no active admin exists. Without those credentials, the app does not invent a default password; run `npm run seed:admin` with configured credentials when provisioning is needed.
8. Run `npm start`, then open `http://localhost:3000`.

The application intentionally does not embed the old PHP database password. The HOSxP account needs read access to the clinical tables and, only if the drug-instruction editor is used, update access to the existing `opitemrece` table. The separate queue application database account needs read/write access to its own schema; schema initialization is best-effort and existing tables are left untouched. All application-owned `rx_*` tables are accessed through the separate app database connection, not HOSxP. For production, serve through HTTPS, set `NODE_ENV=production`, use a private `SESSION_SECRET`, and use a managed session store. The included in-memory session store is intended for local/single-process evaluation; sessions end when the process restarts. Lettered queue TTS sends only the approved queue-number/channel announcement phrase to Google Translate; it does not send patient names or clinical details. Set `DISABLE_TTS=true` to disable this external request in any environment.

## Test the queue with no backup records

For a local demo without any HOSxP visits, set `DEMO_MODE=true` in `.env`, stop the app with `Ctrl+C`, and start it again with `npm start`. Sign in with username `demo` and password `demo`. The app supplies clearly synthetic OPD/IPD patients and sample medication details. Calls and dispense confirmations exist only in server memory and disappear when the app restarts. Demo mode makes no database connections or writes, even if database settings are present. It is automatically disabled when `NODE_ENV=production`.

## API overview

`/api/health` reports connection status for both HOSxP and the separate app database. `/api/auth/app-login` signs in application accounts; `/api/admin/users` is admin-only. Existing HOSxP login and queue/patient/call/dispensing routes remain in place. Workstation settings remain admin-only; speech playback is fixed at 1.20x. The legacy `/api/settings/voice-rate` endpoint remains for compatibility but always returns the fixed rate. Authenticated staff can update TV audio enablement through `PUT /api/settings` with only `{ "voiceEnabled": true|false }`. `/api/display`, `/api/display/settings`, `/api/display/stream`, and `/display.html` expose only masked display data or voice settings so a TV browser can work without signing in.

Run `npm test` for the local unit tests. Do not run `npm run seed:admin` or apply a migration against a database without confirming that the target is the separate application database.

If automatic initialization fails, inspect the startup error and confirm `APP_DB_NAME` points to the separate application database and that its account can create tables and add columns. The optional `npm run db:migrate:queue-workflow` command applies only migration `002` through the configured application database connection; it does not connect to or modify HOSxP.

## Migration notes

This is a new implementation, not a line-by-line port of every PHP endpoint. Existing HOSxP query routines and their stored functions remain a dependency where referenced (for example `DoctorName`). The legacy sticker-printer queue code referenced a `sticker_print_data.php` endpoint that is not present in the supplied source folder; the new app can save the workstation's sticker printer selection but does not yet submit full legacy `doctor_order_print` sticker jobs. Numeric queue IDs use the included female offline audio clips. Lettered IDs first use the approved Thai TTS endpoint, then fall back to the digits in the queue ID and the female offline clips when TTS is unavailable. The staff test button and TV share the same audio player. Speech playback is fixed at 1.20x, regardless of previously stored rates; the bell plays at its normal 1.00x speed.
