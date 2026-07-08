# Dependency Audit — Rolling State

Last updated: 2026-07-08

## Overview

This file tracks the rolling state of dependency vulnerability audits for `api-demo-triage`. This is a client-side React + Vite + TypeScript SPA with no server-side runtime. The production build outputs static HTML/CSS/JS via `vite build`.

Package manager: npm (lockfile: `package-lock.json`)

## Current audit status

`npm audit` reports **0 vulnerabilities** as of 2026-07-08 (commit on branch `cursor/vulnerability-findings-processing-f39a`).

## Resolved advisories

| Advisory | CVE | Package | Severity | Tier | Disposition | Resolved |
|---|---|---|---|---|---|---|
| GHSA-fx2h-pf6j-xcff | CVE-2026-53571 | vite | high | P2 | Fixed — lockfile-only `npm update vite` (8.0.14 → 8.1.3) | 2026-07-08 |
| GHSA-v6wh-96g9-6wx3 | CVE-2026-53632 | vite (launch-editor) | moderate | P2 | Fixed — lockfile-only `npm update vite` (8.0.14 → 8.1.3) | 2026-07-08 |

### GHSA-fx2h-pf6j-xcff — vite `server.fs.deny` bypass on Windows alternate paths

- **Vulnerable code path**: Vite dev server fails to normalize NTFS Alternate Data Stream paths and 8.3 short names before checking `server.fs.deny`, allowing reads of `.env`, `*.pem` etc. via `/.env::$DATA?raw`.
- **Reachable here?** Dev-only (Vite dev server). Windows-only. Default config binds to localhost. No `.env` file committed. Not reachable in production (static build). P2 — dev tooling.
- **Fix**: Lockfile-only update. `^8.0.12` range admits 8.0.16+; `npm update vite` resolved to 8.1.3.

### GHSA-v6wh-96g9-6wx3 — launch-editor NTLMv2 hash disclosure via UNC paths on Windows

- **Vulnerable code path**: `launch-editor` (bundled in Vite) opens file paths including Windows UNC paths without validation, triggering NTLM auth to attacker-controlled SMB servers via `/__open-in-editor?file=\\attacker\share`.
- **Reachable here?** Dev-only. Windows-only. Requires dev server access + social engineering. Not reachable in production. P2 — dev tooling.
- **Fix**: Fixed transitively via vite 8.1.3 (includes launch-editor >= 2.14.1).

## Deferred / Ignored advisories

None.

## Notes

- `@tailwindcss/vite` is listed under `dependencies` but is a build-time Vite plugin. Vite itself does not run in production; the output is static files.
- No `pnpm-workspace.yaml` — this is a single-package npm project, not a pnpm monorepo.
