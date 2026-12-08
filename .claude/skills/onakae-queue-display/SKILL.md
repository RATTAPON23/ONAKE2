---
name: onakae-queue-display
description: Use when analyzing or changing ONAKAE OPD/IPD queues, patient calls, dispensing records, public display, or queue-related settings.
---

# ONAKAE queue and display workflow

## Scope

This skill covers the queue and dispensing flow evidenced in `server.js`, `schema.sql`, `public/app.js`, and `public/display.js`.

## Read before acting

- `server.js` routes for `/api/queue`, `/api/calls`, `/api/display`, `/api/display/stream`, `/api/display/settings`, `/api/dispensing`, and `/api/settings`
- `schema.sql` definitions for queue, display, workstation, and dispensing tables
- `migrations/003_display_announcements_and_voice_rate.sql` and `migrations/004_display_audio_enabled.sql` for persisted announcement IDs, voice rate, and display audio state
- `public/app.js`, `public/display.js`, and `home/home_user/display/announcement.js` for browser-side behavior
- `docs/system-overview.md` and `docs/open-issues.md`

## Working rules

1. Keep source-of-truth boundaries clear: patient/visit information is read from HOSxP; queue, call, workstation, and dispensing state is stored in the separate app database unless the code proves otherwise.
2. The public display receives immediate call events from `GET /api/display/stream` over SSE, with `GET /api/display` polling every second as call fallback. EventSource reconnects automatically; do not describe WebSocket behavior as existing.
3. The display endpoint is unauthenticated. Do not add patient or clinical details to its response without explicit privacy approval.
4. `GET /api/display` and `/api/display/stream` must use `services/nameMasker.js` and keep the display-field allowlist; never return HN, VN, contact, allergy, medication, or diagnosis data. Persist the per-call announcement ID so SSE and polling dedupe the same call.
5. Do not assume `channel` filters the OPD queue: the browser sends a channel query, but the current server handler does not use it. Treat this as an open product decision.
6. Preserve the existing demo/real-data distinction and do not use real patient information in examples or tests.
7. Before changing queue state or schema, trace both API writes and the tables read by the display.
8. Speech playback is fixed at 1.20x and ignores previously stored rates. Keep `PUT /api/settings/voice-rate` only for backward compatibility; it must not change playback speed. Bell/chime playback remains at 1.00x.
9. TV audio enablement is persisted in the application database, published over SSE, and also synchronized between same-browser tabs; do not reintroduce a click-to-unlock banner on the public display.

## Verification

- Verify API response fields against the frontend consumers and schema.
- If execution is authorized, use synthetic demo data or a designated non-production database.
- Report polling intervals and authentication boundaries from observed code, not assumptions.

## Maintenance

Review this skill when queue state transitions, display payload, channel behavior, or dispensing persistence changes.
