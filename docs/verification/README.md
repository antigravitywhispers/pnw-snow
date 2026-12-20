# PNW Snow Hub — Verification Strategy & Latest Run Report

This folder preserves the automated verification strategy, reproducible scripts, test results, bugs caught via visual/live inspection, and captured screenshots for **PNW Snow Hub** (`https://pnw-snow.pages.dev/`).

---

## 1. Three-Stage Verification Strategy

Every feature and release passes three independent verification stages before shipping:

### Stage 1 — Pure Domain & Upstream Parser Unit Tests (`tests/suite-core.mjs` / `tests/snow-engine.test.mjs`)
- **Zero-DOM pure logic tests** (`public/js/snow-engine.js`): parameterized checks covering 2026–27 Stevens Pass Select Pass & Summit at Snoqualmie Off-Peak Pass hours/blackouts, non-double-black terrain closure tiers (`green`, `yellow`, `orange <75%`, `red <50%`), 5-discipline scoring (`Snowboard`, `Alpine Ski`, `Snowskate`, `Classic XC`, `Skate XC`), Kongsbergers XC grooming verdicts, Mazda CX-50 WSDOT traction evaluation, Mon/Fri vs. Weekend Night weekly trip planning, precipitation classification, storm window detection, history nearest-point scrubbing, freshness badges, and `data:` URI protection.
- **Live upstream fixture regression tests** (`functions/api/*.js`): Pacific PST/PDT wall-clock → UTC ISO conversion, Snoqualmie ReportPal JSON + CamStreamer embeds, Stevens Pass OnTheSnow RSC parser (cm→in), Kongsbergers trail/groomer HTML parser, Open-Meteo `hourly_units` (`ft` vs. `m`) freezing-level handling, WSDOT pass/cam/weather parsers (including WSDOT's `TemperatureFarhenheit` typo), strict `/api/cam-proxy` SSRF allowlist, and `/api/intel*` schema sanitization + 2-hour cooldown + 6/day cap + kill switch.
- **Runtime:** Executes identically under Node (`npm test`) and headless Firefox SpiderMonkey (`python3 scripts/verify-local.py`).

### Stage 2 — Deterministic Offline UI/UX Verification (`?demo=1`, `scripts/verify-local.py`)
- Launches a local static server + headless **Firefox Marionette** (`MOZ_DISABLE_CONTENT_SANDBOX=1`, `pageLoadStrategy: "eager"` — per Chrome→Firefox fallback preference).
- Exercises all **5 tabs** (`Now → Cams → History → Plan & Forecast → Drive`) across **Mobile (`390×844` / min portrait)** and **Desktop (`1280×800`)** viewports in both **Daylight** and **Dusk** themes:
  - Asserts **0 uncaught JS errors** and **0 unhandled promise rejections**.
  - Asserts **0 horizontal overflow** (`scrollWidth <= innerWidth`).
  - Verifies interactive controls: 2 featured cams on Now, AI briefing trigger cooldown state, webcam Lightbox open/close, History `24h / 48h / 72h / 7d` lookbacks + 3 synchronized SVG charts + click-to-inspect snapshot, Plan & Forecast model checkboxes + `Show all` + linkified `S1↓` storm window jump + per-model breakdown, unit toggles (`in/°F` ↔ `cm/°C`), and Dusk active pill contrast (`rgb(7, 27, 36)` on `rgb(56, 191, 212)`).
- Captures PNG screenshots for **mandatory visual inspection** to catch SVG label collisions, axis clipping, or dark-mode contrast defects that DOM assertions miss.

### Stage 3 — Live Production API & Browser Verification (`https://pnw-snow.pages.dev/`, `scripts/verify-live.py`)
- Spot-checks every deployed Cloudflare Pages Function with `curl -s` (`/api/resorts`, `/api/forecast?mode=all`, `/api/history`, `/api/drive`, `/api/intel` confirming `kvConfigured: true`, and `/api/cam-proxy` confirming HTTP `200 image/jpeg` for allowlisted WSDOT cams + HTTP `403` for disallowed hosts).
- Loads the **real production site** (`https://pnw-snow.pages.dev/`) in headless Firefox Marionette across all 5 tabs (Desktop Daylight & Dusk + Mobile Dusk), asserting real upstream data renders with **0 JS errors** and **0 horizontal overflows**, then visually inspects the live screenshots.

---

## 2. Latest Verification Evidence (2026-12-19 / Commit `c315803`, Deploy `b5c0fade`)

| Stage | Target | Result |
| :--- | :--- | :--- |
| **Stage 1** | `tests/suite-core.mjs` (10 parameterized & parser suites) | **10 passed, 0 failed** |
| **Stage 2** | Local `?demo=1` Mobile & Desktop, Daylight & Dusk (all 5 tabs) | **All passed · 0 JS errors · 0 overflow** |
| **Stage 3 (API)** | `/api/resorts`, `/api/forecast?mode=all`, `/api/history`, `/api/drive`, `/api/intel` (`INTEL_KV` bound), `/api/cam-proxy` (200 allowlisted / 403 blocked) | **All HTTP 200 / allowlist verified** |
| **Stage 3 (Live UI)** | `https://pnw-snow.pages.dev/` Desktop (all 5 tabs Daylight + Now Dusk) & Mobile (Now Dusk) | **All passed · 0 JS errors · 0 overflow** |

### Real Bugs Caught & Fixed by Visual + Live Verification
1. **SVG pill collision on Drive Route Map (`charts.js`):** `Hyak` and `Crystal Springs` pills overlapped in the first Dusk screenshot → replaced fixed offsets with iterative collision-push + connector lines.
2. **SVG X-axis tick clipping (`charts.js`):** History right-edge tick (`Sat, 12/19`) clipped the `9` and Forecast midday ticks (`Sat, 12/19Sun, 12/20`) touched → edge-anchored History ticks (`start`/`end`) and skipped Forecast ticks `< 62px` apart.
3. **`wrangler.toml` wiping Cloudflare Pages `INTEL_KV` binding:** First live `/api/intel` check returned `kvConfigured: false` → removed `wrangler.toml` so Cloudflare Pages Dashboard/MCP `INTEL_KV` bindings persist cleanly across production deploys.
4. **Sno-Park OSRM forest-road detour (`drive.js` / `snow-engine.js`):** First live `/api/drive` returned 85–101m for Crystal Springs & Cabin Creek → updated to exact I-90 Exit 62 (`47.3073, -121.3186`) & Exit 63 (`47.2965, -121.2886`) parking coordinates (bringing ETAs to realistic 75–77m).
5. **Open-Meteo `freezing_level_height` double `ft→ft` conversion (`forecast.js` / `history.js`):** Live Now/Plan screenshots showed `10,656 ft` freezing level at `26°F` because Open-Meteo returns `ft` directly when `precipitation_unit=inch` → now inspects `hourly_units` before converting (with regression test).
6. **False `"Pass / Road Closed"` from overnight exit-ramp notices (`snow-engine.js` / `app.js`):** Live Drive screenshot flagged all 5 passes red due to an I-405/I-90 off-ramp overnight construction notice (`RoadClosedFlag: 0`) → scoped alerts to highway corridor and excluded ramp-only construction notices (with regression test), plus anchored Next-12h snow & current freezing level to the current hour and added bottom SVG padding for `Cabin Creek`.

---

## 3. Captured Screenshots

### Live Production (`https://pnw-snow.pages.dev/`)
- **Desktop Now (Daylight):** ![Live Desktop Now](screenshots/live_desktop_now.png)
- **Desktop Now (Dusk Dark Mode):** ![Live Desktop Now Dusk](screenshots/live_desktop_now_dusk.png)
- **Mobile Now (Dusk Dark Mode):** ![Live Mobile Now Dusk](screenshots/live_mobile_now_dusk.png)
- **Desktop Cams (Live Stevens S3 + Snoqualmie CamStreamer + WSDOT):** ![Live Desktop Cams](screenshots/live_desktop_cams.png)
- **Desktop History (Live 48h SNOTEL + Rain/Snow Precip Type):** ![Live Desktop History](screenshots/live_desktop_history.png)
- **Desktop Plan & Forecast (Live 7-Day Multi-Model + Weekly Recommender):** ![Live Desktop Plan](screenshots/live_desktop_plan.png)
- **Desktop Drive (Live Kirkland Routes + Mazda CX-50 WSDOT Status):** ![Live Desktop Drive](screenshots/live_desktop_drive.png)

### Deterministic Offline Preview (`?demo=1`)
- **Demo Mobile Now (Daylight):** ![Demo Mobile Now](screenshots/demo_mobile_now_daylight.png)
- **Demo Desktop History (Dusk):** ![Demo Desktop History](screenshots/demo_desktop_history_dusk.png)
- **Demo Desktop Plan & Forecast (Dusk):** ![Demo Desktop Plan](screenshots/demo_desktop_plan_dusk.png)
- **Demo Desktop Drive (Dusk):** ![Demo Desktop Drive](screenshots/demo_desktop_drive_dusk.png)

---

## 4. Re-Running Verification Anytime
```bash
# Stage 1 (Unit/Parser) + Stage 2 (Offline ?demo=1 Mobile & Desktop UI/UX)
python3 scripts/verify-local.py

# Stage 3 (Live Production /api/* + Live Headless Firefox Screenshots)
python3 scripts/verify-live.py
```
