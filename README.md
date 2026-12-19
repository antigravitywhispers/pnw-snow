# PNW Snow Hub

Zero-build, mobile-first outdoor conditions PWA for **Stevens Pass**, **Summit at Snoqualmie** (West, Central, East, Alpental), and **I-90 Sno-Parks** (**Cabin Creek**, **Crystal Springs / Erling Stordahl**, **Hyak**), built on Cloudflare Pages + Pages Functions.

## Features
- **5-Tab Mobile-First Layout (`Now → Cams → History → Plan & Forecast → Drive`):** Daylight & Dusk themes, persisted `in/°F` vs `cm/°C` toggle, and deterministic `?demo=1` preview mode.
- **5-Discipline Scoring:** Tailored to **Snowboard** (powder), **Alpine Ski** (firm/groomed), **Snowskate** (light powder or soft slush), **Classic XC** (powder/soft), and **Skate XC** (firm corduroy; avoids ice & washed-out tracks).
- **2026–27 Pass & Hour Reminders:** Tracks **Stevens Pass Select Pass**, **Summit at Snoqualmie Off-Peak Pass** (all areas), and **WA Sno-Park + Special Groomed Trails** rules with 9 AM–3 PM peak blackout reminders.
- **Terrain Closure Alerts (Ignoring Double Blacks):** Color-coded chips (`Yellow` any closed ≤1♦ lift/run, `Orange` `< 75%` open, `Red` `< 50%` open or closed) excluding double-black (`expert`) runs.
- **Live Cams (Stills + Video Embeds):** 2 featured cams on **Now** (Snoqualmie + Stevens), double-buffered zero-blanking refreshes, fullscreen Lightbox, and `> 5m` red stale badges.
- **7-Day History (`24h / 48h / 72h / 7d`):** Synchronized SNOTEL (`791`, `672`, `788`) + Open-Meteo past hourly snow depth, snow/mix/rain precip type, air temp (`32°F` freezing line), and wind/gusts.
- **7-Day Multi-Model Forecast & Weekly Trip Recommender:** HRRR, ECMWF, GFS, HRDPS hourly snowfall + freezing level + storm window chips (`S1↓`, `S2↓`), plus weekly scheduling that prefers **Monday** (default off) or **Friday** (shift) for resorts, flags **Weekend Nights (3 PM+)** when better, and matches **Weekend Days** to XC.
- **Kirkland Drive & Mazda CX-50 Status:** WSDOT US-2 / I-90 pass reports, chain/traction rules evaluated for **Mazda CX-50 (AWD + snow tires + chains carried)**, live traffic ETA (TomTom API when configured, OSRM baseline + 1-tap Google Maps fallback), interactive SVG route map, and outbound/return storm warnings.
- **AI & Reddit Briefing Contract (`/api/intel*`):** Rate-limited (2-hour global cooldown + 6/day on-demand cap), instruction-less trigger for a fixed remote Antigravity skill kept in a separate private repo (`antigravitywhispers/snowapp-intel-skill`).

## Cloudflare Pages Setup
- **Framework preset:** `None`
- **Build command:** *(empty)*
- **Build output directory:** `public`
- **Optional KV binding:** `INTEL_KV` (for AI/Reddit briefing storage, cooldown, and usage stats)
- **Optional environment secrets:**
  - `TOMTOM_API_KEY`: Free-tier TomTom Routing key for live traffic ETAs & polylines
  - `INTEL_UPLOAD_TOKEN`: Bearer token authorizing the remote Antigravity briefing skill to POST `/api/intel`
  - `INTEL_TRIGGER_ENABLED`: Set to `false` to pause on-demand triggers immediately

## Local Development & Testing
```bash
npm run dev      # Serves public/ + functions/api/* on http://127.0.0.1:8788
npm test         # Runs unit + upstream parser regression tests
```
Open `http://127.0.0.1:8788/?demo=1` for deterministic offline UI scenarios.
