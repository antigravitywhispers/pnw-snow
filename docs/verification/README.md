# PNW Snow Hub — Verification Strategy, Performance Audit & Cross-Validation Report

This folder preserves the automated verification strategy, reproducible scripts, test results, live performance benchmarks, before/after source cross-validation proof, and captured screenshots for **PNW Snow Hub** (`https://pnw-snow.pages.dev/`).

---

## 1. Three-Stage Verification, Performance & Cross-Validation Strategy

Every feature and change passes three verification stages (documented in `outdoor-conditions-pwa/SKILL.md`):

1. **Stage 1 — Pure Domain & Upstream Parser Unit Tests (`tests/suite-core.mjs` / `tests/snow-engine.test.mjs`):**
   - 10 parameterized & fixture-based suites verifying 2026–27 Stevens Select & Snoqualmie Off-Peak pass rules, non-double-black terrain closure tiers (`yellow` / `orange <75%` / `red <50%`), all 5 disciplines, Kongsbergers XC verdicts (including honest `unknown` fallback when feed is missing), Mazda CX-50 WSDOT traction rules, Mon/Fri vs. Weekend Night planner, 30-minute SWR client cache TTL (`readValidClientCache`), Pacific PST/PDT UTC conversion, Open-Meteo `hourly_units` (`ft` vs. `m`), Snoqualmie full untruncated report + `blog.stevenspass.com` WordPress JSON + HTML entity decoding, strict `/api/cam-proxy` SSRF allowlist, and `/api/intel*` 2h cooldown + 6/day cap + kill switch.
2. **Stage 2 — Deterministic Offline UI/UX & 30m Cache Verification (`?demo=1`, `scripts/verify-local.py`):**
   - Headless **Firefox Marionette** (`MOZ_DISABLE_CONTENT_SANDBOX=1`) across Mobile (`390×844`) & Desktop (`1280×800`), Daylight & Dusk themes on all 5 tabs: **0 uncaught JS errors**, **0 horizontal overflow**, WCAG dark-mode contrast (`rgb(7, 27, 36)` on `rgb(56, 191, 212)`), plus live browser proof that a `5m` cached snapshot hydrates immediately while a `45m` expired snapshot is purged and never rendered.
3. **Stage 3 — Live Production Verification, Performance Audit & Source Cross-Validation (`https://pnw-snow.pages.dev/`):**
   - **Performance Audit (`scripts/verify-live.py`):** Cold + warm Edge API latency (`curl -s -w`), cold + warm browser Navigation & Paint timing (`FCP`, `DOMContentLoaded`, `loadEvent`), Resource Waterfall audit (`0` duplicate `/api/*` or cam fetches, `0` off-tab cams/iframes on Now boot, `0` `demo-data.js` loaded on live boot), plus live desktop/mobile screenshots.
   - **End-to-End Source Cross-Validation (`scripts/verify-cross-validate.py --strict`):** Opens both `https://pnw-snow.pages.dev/` AND each authoritative upstream page (`stevenspass.com/mountain-cams.aspx`, `blog.stevenspass.com`, `summitatsnoqualmie.com/mountain-report`, `kongsbergers.org/GroomingReport.html`, WSDOT US-2 & I-90 pass pages) in headless Firefox, captures paired browser screenshots, and asserts live cam stream parity, full blog/report completeness (zero mid-word truncation, zero raw HTML entities), and exact WSDOT condition matches.

---

## 2. Live Performance Audit Evidence (`https://pnw-snow.pages.dev/`, Commit `64712a8`)

### Browser Navigation, Paint Timing & Resource Waterfall
| Load Type | FCP | DOMContentLoaded | `loadEvent` | Resources | `/api/*` Calls | Off-Tab Cams / Hidden Iframes | `demo-data.js` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Target (Warm)** | `< 250 ms` | `< 300 ms` | `< 1,000 ms` | Minimal | Unique only | `0 / 0` | `False` |
| **Cold (Empty Cache)** | **225 ms** | **538 ms** | **538 ms** | 12 | 5 (unique 5) | `0 / 0` (2 visible live streams) | `False` |
| **Warm (30m SWR + Browser)** | **183 ms** | **241 ms** | **280 ms** | 13 | 5 (unique 5) | `0 / 0` (2 visible live streams) | `False` |

### Edge API Latency (Before vs. After PoP `caches.default` + NWAC `/map-layer/NWAC` Optimization)
| Endpoint | Baseline Before | Optimized Cold (MISS) | Optimized Warm (HIT) | Budget (`<2s` cold / `<1s` warm) |
| :--- | :---: | :---: | :---: | :---: |
| `/api/resorts` | 5.717s | **0.697s** | **0.207s** | **PASS (27× faster warm)** |
| `/api/forecast?mode=all` | 0.368s | 0.601s | **0.224s** | **PASS** |
| `/api/history` | 2.804s | **1.678s** | **0.162s** | **PASS (17× faster warm)** |
| `/api/drive` | 0.890s | **0.864s** | **0.117s** | **PASS (7.6× faster warm)** |
| `/api/intel` (`INTEL_KV=true`) | 0.207s | 0.196s | **0.119s** | **PASS** |
| `/api/cam-proxy` (WSDOT / blocked) | 0.131s | 0.118s (`200`) | **0.103s** (`200` / `403` blocked) | **PASS** |

---

## 3. End-to-End Source Cross-Validation Proof (Before vs. After)

Running `scripts/verify-cross-validate.py` against the **old** live deploy (before fixes) caught **all 4 real production defects** automatically (`1/5 passed`), and re-running after deploy (`2ab61ef`) verified **5/5 passed**:

| Cross-Validation Check | BEFORE Fixes (Old Deploy) | AFTER Fixes (`2ab61ef`) |
| :--- | :--- | :--- |
| **1. Stevens Pass Live Courtyard Cam** | **FAIL** — `app embed='MISSING (stale still)'` (OnTheSnow S3 frozen at 4:03 PM PST vs 5 live Brownrice streams on `stevenspass.com`) | **PASS** — Exact live Brownrice stream `player.brownrice.com/embed/stevenspasscourtyard` (matching night-time live feed!) |
| **2. Stevens Pass Official Blog** | **FAIL** — `appLen=163`, `tailMatched=False` (short placeholder instead of official blog) | **PASS** — Full untruncated `Winter Update: Dec. 18, 2026` from `blog.stevenspass.com` (`tailMatched=True`, earlier posts in `<details>`) |
| **3. Summit at Snoqualmie Report** | **FAIL** — `endsClean=False` (`tail='ble winter season! Stay tuned and k'` — sliced mid-word at 2,400 chars!) | **PASS** — Full Saturday report (`endsClean=True`, `tail='View current road conditions.'`), earlier report in `<details>` |
| **4. Kongsbergers XC Grooming** | **FAIL** — `cleanEntities=False` (`tail='Think snow&hellip; \| \|'`) | **PASS** — Full report + `Saturday, Dec 19, 2026 4:36 am PST`, `cleanEntities=True`, retry + PoP fallback + honest unavailable badge |
| **5. WSDOT US-2 & I-90 Passes** | **PASS** — Matched official WSDOT restrictions & road conditions | **PASS** — Word-for-word match with WSDOT Stevens (`Compact snow and ice`, `Traction Tires Advised`) & Snoqualmie (`Bare and wet`, `No restrictions`) |

---

## 4. Captured Screenshots

### Paired Cross-Validation Screenshots (`cross-validation/`)
- **Live Featured Cams (App — Snoqualmie Silver Fir + Stevens Courtyard Live Night Streams):** ![App Featured Cams](cross-validation/01_app_featured_cams.png)
- **Live Resort Blogs (App — Full Snoqualmie + Full Stevens Pass Official Blog):** ![App Blogs](cross-validation/02_app_blogs_and_grooming.png)
- **Upstream Source — Stevens Pass Official Blog:** ![Source Stevens Blog](cross-validation/02_src_stevens_blog.png)
- **Upstream Source — Kongsbergers Official Grooming Report:** ![Source Kongsbergers](cross-validation/02_src_kongsbergers.png)
- **Live Drive Tab (App — WSDOT US-2 & I-90):** ![App Drive Passes](cross-validation/03_app_drive_passes.png)
- **Upstream Source — WSDOT Stevens Pass US-2:** ![Source WSDOT Stevens](cross-validation/03_src_wsdot_stevens.png)

### Full Live Production App Screenshots (`screenshots/`)
- ![Live Desktop Now](screenshots/live_desktop_now.png)
- ![Live Desktop Now Dusk](screenshots/live_desktop_now_dusk.png)
- ![Live Mobile Now Dusk](screenshots/live_mobile_now_dusk.png)
- ![Live Desktop Cams](screenshots/live_desktop_cams.png)
- ![Live Desktop History](screenshots/live_desktop_history.png)
- ![Live Desktop Plan](screenshots/live_desktop_plan.png)
- ![Live Desktop Drive](screenshots/live_desktop_drive.png)
- ![Live Desktop AI 6-Model Switcher](screenshots/live_desktop_ai_briefing.png)
- ![Live Desktop AI Side-by-Side Compare](screenshots/live_desktop_ai_compare.png)
- ![Live Mobile AI Switcher Dusk](screenshots/live_mobile_ai_switcher_dusk.png)

---

## 5. AI Briefing Quality Rubric & 6-Model Benchmark
See **[ai-briefing-rubric.md](ai-briefing-rubric.md)** for the full 100-point snow intelligence rubric, blind evaluation protocol, head-to-head **Gemini Neon (XHigh) vs. Gemini Helium (XHigh)** audit, 6-model leaderboard, and Dec 1 – Apr 30 seasonal scheduling policy.

---

## 6. Re-Running All Verification Stages
```bash
# Stage 1 (Unit/Parser) + Stage 2 (Offline ?demo=1 UI + 30m SWR cache test)
python3 scripts/verify-local.py

# Stage 3a (Live Edge API Latency + Cold/Warm Browser Perf Audit + Live Screenshots)
python3 scripts/verify-live.py

# Stage 3b (Strict End-to-End Source Cross-Validation + Paired Screenshots)
python3 scripts/verify-cross-validate.py --strict
```
