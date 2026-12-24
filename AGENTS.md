# Repository Workflow & Guardrails — PNW Snow Hub

## Stack & Structure
- Zero-build static PWA under `public/` (`index.html`, `manifest.json`, `css/styles.css`, `js/*.js`).
- Cloudflare Pages Functions under `functions/api/*.js` (with shared helpers in `functions/api/_lib.js`).
- Zero-dependency local dev server in `dev-server.mjs` (plus `?demo=1` deterministic offline preview mode).
- Unit and parser tests in `tests/*.test.mjs`.

## Public Repository Hygiene
- This repository is **public**. NEVER commit API keys, Cloudflare KV tokens, `TOMTOM_API_KEY`, `INTEL_UPLOAD_TOKEN`, or private briefing skill prompts.
- Store secrets exclusively in Cloudflare Pages environment variables or local `.dev.vars` (gitignored).
- Keep the AI/Reddit briefing skill (`snow-intel-briefing`) in its separate private repository (`antigravitywhispers/snowapp-intel-skill`).

## Verification & Push Policy
- Run unit/parser tests and deterministic `?demo=1` mobile (`390x844`) + desktop (`1280x800`) Daylight & Dusk UI/UX checks before pushing.
- For any map or `<iframe>` embed change, verify framing on the widest/longest route variant (e.g., Kirkland → Stevens Pass) at narrow mobile width (`360–390px`) — including on the live embed when omitted in `?demo=1` — so pins, full route geometry, and floating ETA labels never clip before shipping.
- Push directly to `main` (which auto-deploys Cloudflare Pages) immediately after unit and UI/UX verification pass.
- After pushing, spot-check deployed `/api/*` endpoints with `curl -s` and confirm live rendering.
