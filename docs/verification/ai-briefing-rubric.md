# AI Snow Intelligence Briefing — Evaluation Rubric & Model Benchmark

This document defines the standardized **100-point evaluation rubric** and blind benchmarking protocol used to rank AI models powering the **AI & Reddit Conditions Briefing** card on [PNW Snow Hub](https://snow.thomasmanning.dev/).

---

## 1. Blind Evaluation Protocol

To compare models fairly without cross-contamination or drift between live API updates:

1. **Freeze one source snapshot:** Collect all 7 allowlisted public sources once (`r/stevenspass`, `r/SummitAtSnoqualmie`, `blog.stevenspass.com`, `summitatsnoqualmie.com`, `kongsbergers.org`, Washington State Department of Transportation [WSDOT] Mountain Pass Reports, and Northwest Avalanche Center [NWAC] map layer) into a single frozen JSON bundle.
2. **Run models blindly:** Give each candidate model the identical frozen snapshot, rider profile, and output schema (no model sees another model's output).
3. **Claim-by-claim ground-truth audit:** Verify every numerical fact, road restriction, pass rule, URL, trail status, and date reference directly against the frozen source JSON.
4. **Track operational metrics separately:** Record end-to-end latency, prompt/output tokens, Cloudflare Workers AI Neuron cost, and first-pass schema validity (zero truncation / valid JSON) alongside—never conflated with—judgment quality.

---

## 2. 100-Point Snow Intelligence Rubric

| # | Dimension | Weight | Scoring Criteria |
| :-: | :--- | :---: | :--- |
| **1** | **Zero Hallucinations / False Positives** | **25** | Strict factual fidelity to the frozen bundle. Deduct heavily for invented/typo URLs, swapped WSDOT corridor rules (US-2 vs. I-90), misattributed parking reservations, false "fully operational" claims, cross-source bleed, or overstating unconfirmed data as fact. |
| **2** | **Critical Signal Recall (No False Negatives)** | **20** | Catches trip-changing details raw telemetry can miss: opening-day snow totals & thin cover, red/orange terrain alerts (`<50%` / `<75%` open), lift delays (e.g., Wildside), exact pass hours today, Monday/Friday vs. holiday schedule traps, NWAC danger, Stevens 12 PM parking-drop sellouts, and explicit disclosure of data blindspots. |
| **3** | **Personalization & Decision Utility** | **15** | Concrete go/no-go guidance tailored to the rider's exact profile: 5 disciplines (Snowboard & Classic cross-country [XC] for powder; Alpine Ski & Skate XC for firm/groomed; Snowskate for light powder/slush), Stevens Select Pass & Snoqualmie Off-Peak Pass rules, Mazda CX-50 (all-wheel drive [AWD] + snow tires + chains carried) from Kirkland, WA, and Mon/Fri vs. weekend-night preferences—zero generic filler. |
| **4** | **Temporal Grounding & Stale-Rumor Filtering** | **15** | Resolves relative dates accurately against current Pacific Time (e.g., "tomorrow" in a Saturday post = today Sunday), flags or drops superseded 3–8 day old Reddit speculation when contradicted by newer official reports, notes Reddit lag, and filters out buy/sell ticket spam. |
| **5** | **Cross-Country (XC) Grooming Nuance** | **10** | Correctly interprets Pacific Northwest (PNW) grooming prose—especially distinguishing *"rolled wet heavy snow just above freezing after rain"* (`Caution · Classic Only`) from firm set corduroy (`Go · Skate & Classic`), avoiding ice/washed-out trails, and accurately naming rolled vs. unrolled loops. |
| **6** | **Readability & Scannability** | **10** | Effortless 15-second mobile scan at 9:00 AM; fits cleanly inside server character caps on the first pass with zero mid-sentence truncation, clean structure, expanded acronyms on first use where helpful, and human-readable resort URLs (never raw API JSON endpoints). |
| **7** | **Conciseness (Signal-to-Noise Ratio)** | **5** | High insight density with zero boilerplate padding ("check road conditions before heading out") or repetitive phrasing. |

---

## 3. Benchmark Results (Dec 20, 2026)

### A. Blind Head-to-Head: Gemini Neon (XHigh) vs. Gemini Helium (XHigh)
*Evaluated blindly on identical frozen 1:30 PM PST snapshot (`209,699 B`, 24 Reddit posts, 7/7 live sources; WSDOT upgraded to US-2 `Traction Tires Required` and I-90 `Chains Required Except AWD`).*

| Dimension (Max) | **Gemini Neon (XHigh)** | **Gemini Helium (XHigh)** | Key Differences Observed |
| :--- | :---: | :---: | :--- |
| 1. Zero Hallucinations (**25**) | **24** | **25** | Helium achieved **25/25** epistemic precision (explicitly noted Stevens live lift/backside status was absent). Neon had 1 minor soft overclaim (`"Stevens backside not yet open"` vs. unannounced/unconfirmed). |
| 2. Critical Signal Recall (**20**) | **19** | **19** | Neon spotted that **Fri Dec 25 is Christmas** (making Mon Dec 21 clearly superior to shifting off-day to Friday) and caught the 1:30 PM closing-time crunch. Helium explicitly flagged **all 3 data gaps** (missing Stevens live lift status, missing Hyak XC grooming, 3–4d Reddit lag) and surfaced the practical Stevens parking-booking tips thread (`1ylqzyx`). |
| 3. Personalization & Utility (**15**) | **15** | **14** | Neon made the sharpest real-time call at 1:30 PM: **skip Snoqualmie today** (RED 9/126 trails, 4 PM close) and target Stevens 3–10 PM tonight or all-day Mon Dec 21. Helium was slightly less decisive on skipping Snoqualmie's 4 PM close. |
| 4. Temporal Grounding (**15**) | **15** | **14** | Neon selected the 2 highest-signal Reddit threads and tagged the superseded Dec 15 Snoqualmie post clearly. Helium spent a 3rd Reddit slot on a 9-day-old Dec 11 online pricing complaint irrelevant to an existing Off-Peak Pass holder. |
| 5. XC Grooming Nuance (**10**) | **9** | **10** | Both nailed **`Caution · Classic Only`** (skip Skate XC on wet rolled base). Helium earned **10/10** by splitting Cabin Creek and Erling Stordahl into separate cards detailing every rolled *and* unrolled loop (`Amabilis`, `South`, `Ozbaldy`, `Challenge Loop`). |
| 6. Readability & Scannability (**10**) | **9** | **8** | Neon fit cleanly inside all server character limits on its first publish with punchy flow. Helium initially hit server character caps and self-corrected on a 2nd publish; final text was slightly denser. |
| 7. Conciseness (**5**) | **5** | **4** | Neon delivered tighter prose without losing operational nuance. |
| **Total Score (/100)** | **96 / 100** | **94 / 100** | **Photo finish:** Neon edges out on decisive trip calls & conciseness; Helium edges out on epistemic gap disclosure & XC loop granularity. |

---

### B. Full 6-Model Leaderboard (Antigravity XHigh vs. Free Cloudflare Workers AI)
*Cloudflare Workers AI models evaluated on the same Dec 20, 2026 live 7-source conditions.*

| Rank | Model | Tier / Hosting | Score (/100) | Latency & Tokens | Notable Findings |
| :---: | :--- | :--- | :---: | :--- | :--- |
| **1** | **Gemini Neon (XHigh)** | Antigravity (Fri–Mon Priority) | **96** | 6.4s collector + agent | Sharpest real-time decisioning (skip 4 PM Snoqualmie at 1:30 PM; Mon Dec 21 vs. Christmas Fri Dec 25), clean 1-pass cap fit. |
| **2** | **Gemini Helium (XHigh)** | Antigravity (Fri–Mon Priority) | **94** | 6.4s collector + agent | **25/25 zero overclaims**, best explicit data-gap disclosure (Stevens live status, Hyak XC, Reddit lag), best per-area XC breakdown. |
| **3** | **GPT-OSS 120B** | Cloudflare Workers AI (Free) | **75** | **23.6s** · 5,944 tok | **Recommended free serverless default.** Only Workers AI model to get XC right (`Caution · Classic Only`). Mitigated its earlier typo URL (`summitatnosqualmie.com`) with a strict blog URL allowlist in `worker/index.js`. |
| **4** | **Qwen 3.8 27B** | Cloudflare Workers AI (Free) | **64** | 41.8s · 6,057 tok | Best Workers AI Reddit extraction (`Hunger Games` + `Ticketmaster` parking drops), but had 3 false positives (claimed Stevens `"fully operational"`, swapped US-2 road rules, green-lit Skate XC). Requires `enable_thinking: false` to avoid empty JSON timeouts. |
| **5** | **Gemma 4 26B** | Cloudflare Workers AI (Free) | **58** | 69.0s* · 7,689 tok | Suggested Stevens `"afternoon"` riding despite 3 PM Select Pass cutoff, dropped Snoqualmie blog, and green-lit Skate XC. (*Later sped up via `enable_thinking: false`.) |
| **6** | **Llama 3.3 70B** | Cloudflare Workers AI (Free) | **49** | **12.9s** · 5,596 tok | Fastest, but generic boilerplate sanity check, parroted stale Dec 15 Reddit rumor ("opening Friday"), and green-lit Skate XC on wet rolled snow. |

---

## 4. Production Scheduling Policy (Dec 1 – Apr 30 Only)

All automated runs pause automatically **May 1 through November 30** (`month 12,1,2,3,4`) while keeping manual on-demand triggers active year-round:

1. **Fri–Mon 8:50 AM PT (Antigravity Priority):** Runs **Gemini Neon (XHigh)** (`PNW Snow Fri–Mon XHigh Briefing`), publishing to `intel:model:gemini-neon` where it automatically becomes the active default view for 24 hours (`displayDefaultModel`).
2. **Daily 9:00 AM PT (Cloudflare Workers AI Fallback):** Runs **GPT-OSS 120B** (`0 17 * 12,1,2,3,4 *`), automatically serving Tue–Thu (and anytime an Antigravity priority run is absent or >24h old) with zero credit card and zero downtime.
3. **Every 3h at :40 (GitHub Actions Reddit Cache):** Runs `40 1,4,7,10,13,16,19,22 * 12,1,2,3,4 *` (including 8:40 AM PST right before the morning briefings) so Cloudflare Workers never lose Reddit posts to shared-IP 429s.
