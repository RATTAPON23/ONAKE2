---
name: onakae-safe-validation
description: Use when selecting safe local run, test, build, or verification steps for the ONAKAE workspace.
---

# ONAKAE safe validation

## Scope

Use this skill to choose validation steps for the current Node.js workspace. It does not authorize connecting to a production database or changing application data.

## Evidence to consult

- `package.json` for supported scripts and Node engine
- `README.md` for setup and demo-mode behavior
- `.env.example` for names of configuration variables, never secret values
- `docs/development.md` and `docs/open-issues.md`

## Working rules

1. The declared runtime is Node.js `>=20`; the manifest scripts are `npm start` and `npm run dev`.
2. Do not claim a test, build, lint, or database integration command exists unless the manifest or repository provides it.
3. Before starting the server, determine whether environment configuration could connect to a real database. Never inspect `.env` values to guess.
4. If UI execution is authorized without a database, use the documented `DEMO_MODE` only outside production; demo state is in-memory and synthetic.
5. Do not install dependencies or tools without approval. Do not run schema scripts or mutate database data as a validation shortcut.
6. Distinguish static inspection from executed tests, and report unrun checks and their reasons.

## Verification

- Prefer the smallest command declared by the project that directly checks the change.
- Record the command and observed result.
- If no relevant test/build script exists, state that explicitly and do not report the change as tested.

## Maintenance

Update this skill when package scripts, runtime support, test commands, or safe demo setup changes.
