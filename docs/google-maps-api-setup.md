# Google Maps Routes API Setup Guide (PNW Snow Hub)

This guide explains how to create a restricted **Google Maps Routes API** key on a separate Google account, cap its daily quota so it stays strictly inside Google's free tier ($0/month), and activate it on **PNW Snow Hub** (`https://snow.thomasmanning.dev/`).

PNW Snow Hub already supports Google Maps Routes API v2 (`computeRoutes` with `TRAFFIC_AWARE_OPTIMAL` and `staticDuration` baselines) in `functions/api/drive.js`. Once you store `GOOGLE_MAPS_API_KEY` as a Cloudflare Pages secret, the Drive tab automatically switches to **Google Maps Live Traffic** with a 5-minute edge cache and falls back cleanly to **TomTom + WSDOT I-90 Sensors** if your daily quota is ever reached.

---

## Free Tier & Cost-Protection Math

Under Google Maps Platform's per-Stock Keeping Unit (SKU) free caps (effective March 2025):

- **Routes API Pro tier** (includes live traffic via `TRAFFIC_AWARE` and `TRAFFIC_AWARE_OPTIMAL`): **5,000 free requests/month** (pay-as-you-go after 5,000 is ~$10 per 1,000 requests).
- Each uncached `/api/drive` refresh queries **5 destinations** (`Snoqualmie`, `Stevens`, `Hyak`, `Crystal Springs`, `Cabin Creek`) and caches results at the Cloudflare Edge for **5 minutes**.
- Setting a **hard daily quota cap of `150` requests/day** guarantees at most `150 × 31 = 4,650 requests/month` — **strictly below the 5,000 free monthly cap** (allowing up to 30 fresh drive refreshes every day at $0/month).

---

## Step-by-Step Setup

### 1. Create a Google Cloud Project (on your separate Google account)
1. Open **https://console.cloud.google.com/** while signed into the Google account you want to use.
2. Click the project dropdown in the top-left bar → **New Project**.
3. Name it `pnw-snow-drive` (or similar) → click **Create**, then switch to that project.

### 2. Attach a Billing Account
Google requires a billing account on file before enabling the 5,000/month free tier.
1. Open the left navigation menu → **Billing**.
2. Link an existing billing account or click **Create Account** and add a payment method.

### 3. Add a $1 Budget Alert (Safety Net #1)
1. Go to **Billing → Budgets & alerts → Create Budget**.
2. Scope it to your `pnw-snow-drive` project.
3. Set the target amount to **$1** and keep default email alerts at **50%, 90%, and 100%**.

### 4. Enable Only the Routes API
> **Important:** Enable **Routes API** (v2), *not* the legacy **Directions API**.

1. Go to **APIs & Services → Library**.
2. Search for **`Routes API`**.
3. Open **Routes API** and click **Enable**.

### 5. Set a Hard Daily Quota Cap of 150 Requests/Day (Safety Net #2)
This enforces a hard ceiling so Google rejects excess requests instead of billing your card.
1. Go to **APIs & Services → Enabled APIs & services → Routes API → Quotas & System Limits** (or **IAM & Admin → Quotas & System Limits**, filtered by Service: `Routes API`).
2. Locate the **`Requests per day`** (or `ComputeRoutes requests per day`) quota.
3. Click the edit icon (pencil) → set the limit to **`150`** → click **Save**.
4. *(If the 150/day cap is ever hit on a heavy storm day, PNW Snow Hub automatically falls back to `TomTom + WSDOT I-90 Sensors` with zero broken User Interface [UI].)*

### 6. Create and Restrict the API Key
1. Go to **APIs & Services → Credentials → + Create Credentials → API key**.
2. Copy the generated key, then click **Edit API key**:
   - **Name:** `pnw-snow-cloudflare-pages`
   - **Application restrictions:** leave set to **None**. *(Cloudflare Pages Functions run on globally rotating edge Internet Protocol [IP] addresses, so IP restrictions would block legitimate requests; the key is stored encrypted server-side and is never exposed to browsers.)*
   - **API restrictions:** select **Restrict key** → check **only `Routes API`** → click **Save**.

### 7. Add `GOOGLE_MAPS_API_KEY` to Cloudflare Pages
Choose either option below (never commit the key to Git or paste it into public places):

- **Option A — Cloudflare Dashboard (easiest):**
  1. Open **https://dash.cloudflare.com/** → **Workers & Pages → `pnw-snow` → Settings → Variables and Secrets**.
  2. Click **Add** → Type: **Secret**, Variable name: **`GOOGLE_MAPS_API_KEY`**, Value: *(paste your key)*.
  3. Save under **Production**, then redeploy (or run Option B's deploy command below) so the secret takes effect.

- **Option B — Terminal (Wrangler Command-Line Interface [CLI]):**
  ```bash
  source ~/.cloudflare-cli.env
  wrangler pages secret put GOOGLE_MAPS_API_KEY --project-name pnw-snow
  # Paste your key when prompted, then deploy so the new secret is live:
  cd /home/agente/antigravity/snowapp
  wrangler pages deploy public --project-name pnw-snow --branch main
  ```

### 8. Verify It Is Active
1. Open **https://snow.thomasmanning.dev/** → **Drive** tab.
2. Confirm the top-right status badge displays **`Google Maps Live Traffic`** (or run `curl -s https://snow.thomasmanning.dev/api/drive | grep trafficProvider`).
