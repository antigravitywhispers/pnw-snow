import {
  ORIGIN_KIRKLAND,
  SPOTS,
  SPOT_MAP,
  QUICK_LINK_GROUPS,
  FORECAST_MODELS,
  evaluatePassAccess,
  getNextBlackoutDate,
  evaluateClosureAlert,
  evaluateXcGrooming,
  recommendDiscipline,
  formatDisciplineLabel,
  classifySkyCondition,
  summarizeUpcomingRain,
  buildNext24hBreakdown,
  evaluateDriveStatus,
  classifyDriveEta,
  extractCriticalOpsAlerts,
  evaluateTravelWindowHazards,
  buildWeeklyPlan,
  findForecastWindows,
  findClosestHistoryPoint,
  computeDailyModelSpread,
  analyzeRainFreezeCycle,
  formatFreshness,
  cacheBustUrl,
  classifyPrecipHour,
  readValidClientCache,
  readValidAlertsCache,
  CLIENT_CACHE_VERSION,
  fmtSnow,
  fmtDepth,
  fmtTemp,
  fmtElev,
  fmtWind,
  toPacificDateKey,
  getPacificParts,
} from './snow-engine.js';
import {
  renderCascadesMap,
  renderSnowStakeGaugeSvg,
  renderSkyIconSvg,
  renderForecastChart,
  renderHistoryCharts,
  renderDriveRouteMap,
} from './charts.js';

const CAM_STALE_MS = 5 * 60 * 1000; // Strictly > 5 minutes -> red stale badge
const CAM_IMAGE_CACHE_TTL_MS = 60 * 60 * 1000; // Up to 1 hour instant cached frame + async live refresh
const CAM_IMAGE_CACHE_NAME = 'pnw-snow-cams-v1';
const CAM_AUTO_REFRESH_MS = 2 * 60 * 1000;
const CACHE_STORAGE_KEY = 'pnw_snow_cache_v1';
const ALERTS_STORAGE_KEY = 'pnw_snow_alerts_v1';

const urlParams = new URLSearchParams(window.location.search);
const isDemo = urlParams.get('demo') === '1';
let demoModuleCache = null;

async function getDemoModule() {
  if (!demoModuleCache) {
    demoModuleCache = await import('./demo-data.js');
  }
  return demoModuleCache;
}

const state = {
  tab: 'now',
  unitSystem: localStorage.getItem('pnw_snow_unit') || 'imperial',
  theme: localStorage.getItem('pnw_snow_theme') || 'light',
  demoScenario: urlParams.get('scenario') || 'powder_weekend',
  selectedSpotId: 'snoqualmie',
  nowSubTab: 'snoqualmie', // 'snoqualmie' | 'stevens' | 'xc'
  forecastSpotId: 'snoqualmie',
  driveDestId: 'snoqualmie',
  camFilter: 'all',
  camAutoRefresh: true,
  historyLookbackHours: 168,
  historyFocusStationId: null,
  visibleHistoryStations: new Set(['672:WA:SNTL', '791:WA:SNTL', '788:WA:SNTL']),
  selectedHistoryTs: null,
  visibleModels: new Set(FORECAST_MODELS.map((m) => m.id)),
  showForecastGhostModels: false,
  selectedForecastDayIdx: null,
  selectedForecastIdx: null,
  lightboxCamId: null,
  selectedIntelModel: null,
  intelCompareOpen: false,
  defaultModelBusy: false,
  triggerBusy: false,
  triggerFeedback: null,
  intelPollTimer: null,
  intelPollAttempts: 0,
  nowMs: Date.now(),
  camCacheBust: Date.now(),
  cacheStatusText: null,
  refreshingLive: false,
  data: {
    resorts: null,
    alerts: null,
    forecastAll: null,
    history: null,
    drive: null,
    intel: null,
  },
};

// Keep live video embed elements stable across progressive Now-tab re-renders (zero iframe reloads!)
const liveFeaturedCamNodes = new Map();

// Double-buffered webcam image cache keyed by cam.id
const camImageCache = new Map();

function esc(v = '') {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtClock(ms) {
  if (!ms) return '—';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms));
}

function fmtShortDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d);
}

function fmtAgeText(ms, nowMs = Date.now()) {
  if (!ms || Number.isNaN(ms)) return 'loading…';
  const diffSec = Math.max(0, Math.round((nowMs - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return mins % 60 ? `${hrs}h ${mins % 60}m ago` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  const remH = hrs % 24;
  return remH ? `${days}d ${remH}h ago` : `${days}d ago`;
}

function getActiveAlertsMap() {
  return state.data.alerts?.alerts || state.data.resorts?.alerts || { snoqualmie: [], stevens: [] };
}

function getAllCams() {
  const resortCams = state.data.resorts?.cams || { stevens: [], snoqualmie: [] };
  const wsdotCams = state.data.drive?.cams || [];
  return [
    ...(resortCams.snoqualmie || []),
    ...(resortCams.stevens || []),
    ...wsdotCams,
  ];
}

function getCamsForSubTab(subTab) {
  if (!state.data.resorts && state.refreshingLive) return [];
  const all = getAllCams();
  if (subTab === 'stevens') {
    const embeds = all.filter((c) => c.spotId === 'stevens' && c.kind === 'embed');
    if (embeds.length) return embeds.slice(0, 2);
    // If Brownrice live streams are currently offline upstream, pair the Courtyard snapshot with a live US-2 Summit cam
    const resortSnaps = all.filter((c) => c.spotId === 'stevens' && c.streamOffline);
    const liveWsdot = all.filter((c) => c.spotId === 'stevens' && c.kind === 'image' && !c.streamOffline);
    if (resortSnaps.length && liveWsdot.length) return [resortSnaps[0], liveWsdot[0]];
    if (resortSnaps.length && !state.data.drive && state.refreshingLive) return [resortSnaps[0]];
    return all.filter((c) => c.spotId === 'stevens').slice(0, 2);
  }
  if (subTab === 'snoqualmie') {
    const embeds = all.filter((c) => c.spotId === 'snoqualmie' && c.kind === 'embed');
    const imgs = all.filter((c) => c.spotId === 'snoqualmie' && c.kind === 'image');
    return embeds.length ? embeds.slice(0, 2) : imgs.slice(0, 2);
  }
  // Cross Country: Stampede Pass / Cabin Creek, Hyak, or I-90 pass cams
  const xcCams = all.filter((c) => c.spotId === 'cabin_creek' || c.spotId === 'crystal_springs' || c.spotId === 'hyak');
  return xcCams.length ? xcCams.slice(0, 2) : all.filter((c) => c.spotId === 'snoqualmie' && c.kind === 'image').slice(0, 2);
}

async function readCachedCamBlob(cacheKeyUrl) {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(CAM_IMAGE_CACHE_NAME);
    const match = await cache.match(cacheKeyUrl);
    if (!match) return null;
    const cachedAtMs = Number(match.headers.get('x-cached-at-ms')) || 0;
    if (!cachedAtMs || Date.now() - cachedAtMs > CAM_IMAGE_CACHE_TTL_MS) {
      cache.delete(cacheKeyUrl).catch(() => {});
      return null;
    }
    const blob = await match.blob();
    if (!blob || blob.size < 200) return null;
    const upstreamLastModMs = Number(match.headers.get('x-upstream-last-mod-ms')) || null;
    return { blob, cachedAtMs, upstreamLastModMs };
  } catch {
    return null;
  }
}

async function writeCachedCamBlob(cacheKeyUrl, blob, contentType, cachedAtMs, upstreamLastModMs = null) {
  if (typeof caches === 'undefined' || !blob || blob.size < 200) return;
  try {
    const cache = await caches.open(CAM_IMAGE_CACHE_NAME);
    const headers = {
      'content-type': contentType || 'image/jpeg',
      'x-cached-at-ms': String(cachedAtMs),
    };
    if (upstreamLastModMs) headers['x-upstream-last-mod-ms'] = String(upstreamLastModMs);
    const resp = new Response(blob, { headers });
    await cache.put(cacheKeyUrl, resp);
  } catch {}
}

function setEntryBlobSrc(entry, blob, fetchedAtMs, fromCache, upstreamLastModMs = null) {
  const prevBlobUrl = entry.objectUrl || null;
  const nextUrl = URL.createObjectURL(blob);
  entry.objectUrl = nextUrl;
  entry.currentSrc = nextUrl;
  entry.fetchedAtMs = fetchedAtMs;
  entry.upstreamLastModMs = upstreamLastModMs || entry.upstreamLastModMs || null;
  entry.fromCache = Boolean(fromCache);
  entry.failed = false;
  entry.hasLoadedOnce = true;
  if (prevBlobUrl && prevBlobUrl !== nextUrl) {
    setTimeout(() => {
      try { URL.revokeObjectURL(prevBlobUrl); } catch {}
    }, 3000);
  }
}

function loadCamImage(cam, { force = false, stamp = state.camCacheBust } = {}) {
  if (!cam || cam.kind !== 'image' || !cam.imageUrl) return;
  let entry = camImageCache.get(cam.id);
  if (!entry) {
    entry = {
      currentSrc: null,
      objectUrl: null,
      fetchedAtMs: null,
      upstreamLastModMs: null,
      streamOffline: Boolean(cam.streamOffline),
      fromCache: false,
      loading: false,
      failed: false,
      hasLoadedOnce: false,
      lastRequestedStamp: null,
    };
    camImageCache.set(cam.id, entry);
  }
  entry.streamOffline = Boolean(cam.streamOffline);
  if (!force && entry.lastRequestedStamp === stamp) return;
  if (entry.loading && !force) return;
  if (entry.hasLoadedOnce && !entry.fromCache && !force && entry.fetchedAtMs && Date.now() - entry.fetchedAtMs < 60_000) {
    entry.lastRequestedStamp = stamp;
    return;
  }

  entry.loading = true;
  entry.lastRequestedStamp = stamp;

  // Deterministic demo mode (data: SVG URIs) skips Cache Storage
  if (cam.imageUrl.startsWith('data:')) {
    entry.currentSrc = cam.imageUrl;
    entry.fetchedAtMs = Date.now();
    entry.fromCache = false;
    entry.loading = false;
    entry.failed = false;
    entry.hasLoadedOnce = true;
    updateCamElementsInPlace(cam.id);
    return;
  }

  const cacheKeyUrl = cam.imageUrl;
  const fetchBase = cacheBustUrl(cam.imageUrl, stamp);
  const fetchUrl = force && fetchBase.startsWith('/api/cam-proxy') ? `${fetchBase}&force=1` : fetchBase;

  // 1) Immediately hydrate up-to-1h cached JPEG so cams paint instantly with zero waiting
  if (!entry.currentSrc) {
    readCachedCamBlob(cacheKeyUrl).then((cached) => {
      if (cached && !entry.hasLoadedOnce) {
        setEntryBlobSrc(entry, cached.blob, cached.cachedAtMs, true, cached.upstreamLastModMs);
        updateCamElementsInPlace(cam.id);
      }
    });
  }

  // 2) Refresh asynchronously to the latest live frame
  const fallbackImageLoad = (url) => {
    const loader = new Image();
    loader.onload = () => {
      if (loader.naturalWidth > 0) {
        entry.currentSrc = url;
        entry.fetchedAtMs = Date.now();
        entry.fromCache = false;
        entry.loading = false;
        entry.failed = false;
        entry.hasLoadedOnce = true;
        updateCamElementsInPlace(cam.id);
      } else {
        entry.loading = false;
        entry.failed = !entry.currentSrc;
        updateCamElementsInPlace(cam.id);
      }
    };
    loader.onerror = () => {
      entry.loading = false;
      entry.failed = !entry.currentSrc;
      updateCamElementsInPlace(cam.id);
    };
    loader.src = url;
  };

  fetch(fetchUrl)
    .then(async (res) => {
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || !ct.startsWith('image/')) throw new Error(`HTTP ${res.status}`);
      const lastModHeader = res.headers.get('x-cam-last-modified') || res.headers.get('last-modified');
      const parsedLastMod = lastModHeader ? Date.parse(lastModHeader) : NaN;
      const upstreamLastModMs = Number.isFinite(parsedLastMod) ? parsedLastMod : null;
      const blob = await res.blob();
      if (!blob || blob.size < 200) throw new Error('Empty image');
      const nowMs = Date.now();
      setEntryBlobSrc(entry, blob, nowMs, false, upstreamLastModMs);
      entry.loading = false;
      updateCamElementsInPlace(cam.id);
      writeCachedCamBlob(cacheKeyUrl, blob, ct, nowMs, upstreamLastModMs);
    })
    .catch(() => {
      if (cam.fallbackUrl && cam.fallbackUrl !== cam.imageUrl) {
        fallbackImageLoad(cacheBustUrl(cam.fallbackUrl, stamp));
      } else {
        // Keep any <1h cached image visible rather than blanking; badge age turns red >5m
        entry.loading = false;
        entry.failed = !entry.currentSrc;
        updateCamElementsInPlace(cam.id);
      }
    });
}

function updateCamElementsInPlace(camId) {
  const entry = camImageCache.get(camId);
  if (!entry) return;
  const now = Date.now();
  const upstreamStale = entry.upstreamLastModMs ? now - entry.upstreamLastModMs > 45 * 60_000 : false;
  const stale = entry.streamOffline || upstreamStale || (entry.fetchedAtMs ? now - entry.fetchedAtMs > CAM_STALE_MS : false);
  const label = entry.fetchedAtMs
    ? entry.streamOffline
      ? entry.fromCache && entry.loading
        ? `Cached ${fmtAgeText(entry.fetchedAtMs, now)} · Stream offline`
        : `Stream offline · Last snapshot`
      : entry.fromCache && entry.loading
        ? `Cached ${fmtAgeText(entry.fetchedAtMs, now)} · Updating…`
        : entry.upstreamLastModMs && now - entry.upstreamLastModMs > 15 * 60_000
          ? `Cam ${fmtClock(entry.upstreamLastModMs)} (${fmtAgeText(entry.upstreamLastModMs, now)})`
          : entry.fromCache
            ? `Cached ${fmtClock(entry.fetchedAtMs)} (${fmtAgeText(entry.fetchedAtMs, now)})`
            : `Fetched ${fmtClock(entry.fetchedAtMs)} (${fmtAgeText(entry.fetchedAtMs, now)})`
    : entry.failed
      ? 'Feed unavailable'
      : 'Loading cam…';

  document.querySelectorAll(`img[data-cam-img="${camId}"]`).forEach((img) => {
    if (entry.currentSrc && img.getAttribute('src') !== entry.currentSrc) {
      img.setAttribute('src', entry.currentSrc);
    }
  });
  document.querySelectorAll(`[data-cam-badge="${camId}"]`).forEach((badge) => {
    badge.textContent = label;
    badge.classList.toggle('stale', stale);
  });
  if (state.lightboxCamId === camId) {
    const lbMeta = document.getElementById('lightbox-meta');
    if (lbMeta) lbMeta.textContent = label;
  }
}

function tickCamStaleBadges() {
  for (const camId of camImageCache.keys()) {
    updateCamElementsInPlace(camId);
  }
}

function buildSpotSnapshot(spot) {
  const resorts = state.data.resorts?.resorts || {};
  const grooming = state.data.resorts?.grooming || null;
  const history = state.data.history || null;
  const fc = state.data.forecastAll?.bySpot?.[spot.id] || null;
  const driveRoute = state.data.drive?.routes?.[spot.id] || null;
  const passReport =
    spot.corridor === 'US-2' ? state.data.drive?.passes?.stevens : state.data.drive?.passes?.snoqualmie;
  const snotel = (history?.snotel || []).find((s) => s.id === spot.snotelId) || null;
  const wxHist = history?.weatherHistory?.[spot.id] || history?.weatherHistory?.[spot.corridor === 'US-2' ? 'stevens' : 'cabin_creek'] || null;

  const futureHours = (fc?.hours || []).filter((h) => Date.parse(h.timeIso) >= state.nowMs - 3600_000);
  const currentHour = futureHours[0] || fc?.hours?.[0] || null;
  const resort = spot.type === 'resort' ? resorts[spot.id] : null;
  const snow24In = resort?.snow24In ?? wxHist?.roll24h?.snowIn ?? 0;
  const snow48In = Math.max(snow24In, resort?.snow48In ?? wxHist?.roll48h?.snowIn ?? snow24In);
  const past12Cutoff = state.nowMs - 12 * 3600_000;
  const snow12Raw = (wxHist?.points || [])
    .filter((p) => p.ts >= past12Cutoff && p.ts <= state.nowMs + 3600_000)
    .reduce((acc, p) => acc + (Number(p.snowfallIn) || 0), 0);
  const snow12In = Math.min(snow24In, Math.round(snow12Raw * 10) / 10);
  const rain24In = wxHist?.roll24h?.rainIn ?? 0;
  const baseDepthIn = resort?.baseDepthIn ?? snotel?.latest?.snowDepthIn ?? null;
  const tempF = snotel?.latest?.tempF ?? currentHour?.tempF ?? null;
  const windGustMph = currentHour?.windGustMph ?? wxHist?.latest?.windGustMph ?? 0;
  const freezingLevelFt = currentHour?.freezingLevelFt ?? null;
  const hadRainThenFreeze = Boolean(wxHist?.roll48h?.hadRainThenFreeze || wxHist?.roll24h?.hadRainThenFreeze);

  let xcGrooming = null;
  if (spot.type === 'xc') {
    const latestReport = grooming?.reports?.[0]?.text || '';
    const trails =
      spot.id === 'cabin_creek'
        ? grooming?.cabinCreekTrails || []
        : spot.id === 'crystal_springs'
          ? grooming?.erlingStordahlTrails || []
          : [];
    xcGrooming = evaluateXcGrooming(
      latestReport,
      trails,
      { snow24In, rain24In, tempF },
      { hasReport: Boolean(latestReport.trim() || trails.some((t) => t.status && t.status.trim())) }
    );
  }

  const pick = recommendDiscipline(
    {
      snow24In,
      rain24In,
      tempF,
      windGustMph,
      freezingLevelFt,
      baseElevFt: spot.baseElevFt,
      hadRainThenFreeze,
      xcGrooming,
    },
    spot.type
  );

  const livePassHours =
    spot.type === 'resort' && resort && typeof resort.nightOpsToday === 'boolean'
      ? { nightOpsToday: resort.nightOpsToday, closesAt: resort.closesAt || null }
      : null;
  const pass = evaluatePassAccess(spot.id, state.nowMs, livePassHours);
  const closure = spot.type === 'resort' ? evaluateClosureAlert(resort) : null;
  const alertsMap = getActiveAlertsMap();
  const driveStatus = evaluateDriveStatus(
    passReport,
    (state.data.drive?.roadAlerts || []).filter((a) =>
      spot.corridor === 'US-2' ? /US\s*2/i.test(a.road) : /I-?90/i.test(a.road)
    ),
    spot.corridor === 'US-2' ? alertsMap.stevens : alertsMap.snoqualmie
  );

  const driveEta = classifyDriveEta(driveRoute, spot.baselineDriveMin);
  const isResortOpen =
    spot.type === 'resort' &&
    Boolean(resort) &&
    (String(resort.resortStatus || '').toLowerCase() === 'open' || (Number(resort.liftsOpen) || 0) > 0);
  const closesAt = isResortOpen && resort?.closesAt ? resort.closesAt : null;
  const next12hSnow = (futureHours.length ? futureHours : fc?.hours || [])
    .slice(0, 12)
    .reduce((acc, h) => acc + (Number(h.snowfallIn) || 0), 0);
  const rain24Forecast = summarizeUpcomingRain(fc?.hours || [], state.nowMs, 24);

  return {
    ...spot,
    resort,
    isResortOpen,
    closesAt,
    snotel,
    snow12In,
    snow24In,
    snow48In,
    rain24In,
    rain24Forecast,
    baseDepthIn,
    tempF,
    windGustMph,
    freezingLevelFt,
    hadRainThenFreeze,
    xcGrooming,
    pick,
    pass,
    closure,
    driveRoute,
    driveStatus,
    driveEta,
    next12hSnow: Math.round(next12hSnow * 10) / 10,
    updatedIso: resort?.updatedIso || snotel?.latest?.timeIso || state.data.resorts?.fetchedAtIso,
  };
}

function renderCamCardMarkup(cam) {
  const entry = camImageCache.get(cam.id);
  const now = Date.now();
  const stale = entry?.fetchedAtMs ? now - entry.fetchedAtMs > CAM_STALE_MS : false;
  const badgeText = entry?.fetchedAtMs
    ? `Fetched ${fmtClock(entry.fetchedAtMs)} (${fmtAgeText(entry.fetchedAtMs, now)})`
    : 'Loading cam…';

  if (cam.kind === 'embed') {
    return `<article class="cam-card" data-embed-url="${esc(cam.embedUrl || '')}">
      <div class="cam-media" data-open-lightbox="${esc(cam.id)}">
        <iframe src="${esc(cam.embedUrl)}" title="${esc(cam.title)}" loading="lazy" allowfullscreen></iframe>
        <span class="cam-ts-badge">Live Video Stream</span>
      </div>
      <div class="cam-footer">
        <span class="cam-title" title="${esc(cam.title)}">${esc(cam.title)}</span>
        <div class="chip-row">
          <button class="icon-btn" type="button" data-open-lightbox="${esc(cam.id)}">Expand</button>
          <a class="small" href="${esc(cam.sourceUrl)}" target="_blank" rel="noopener noreferrer">Source ↗</a>
        </div>
      </div>
    </article>`;
  }

  return `<article class="cam-card" ${cam.embedUrl ? `data-embed-url="${esc(cam.embedUrl)}"` : ''}>
    <div class="cam-media" data-open-lightbox="${esc(cam.id)}">
      <img data-cam-img="${esc(cam.id)}" src="${esc(entry?.currentSrc || '')}" alt="${esc(cam.title)}" loading="lazy" />
      <span class="cam-ts-badge ${stale || cam.streamOffline ? 'stale' : ''}" data-cam-badge="${esc(cam.id)}">${esc(cam.streamOffline ? 'Stream offline · Last snapshot' : badgeText)}</span>
    </div>
    <div class="cam-footer">
      <span class="cam-title" title="${esc(cam.title)}">${esc(cam.title)}</span>
      <div class="chip-row">
        <button class="icon-btn" type="button" data-refresh-cam="${esc(cam.id)}" title="Refresh webcam">↻</button>
        ${cam.streamOffline && cam.embedUrl ? `<a class="small" href="${esc(cam.embedUrl)}" target="_blank" rel="noopener noreferrer" title="${esc(cam.streamNotice || 'Try live stream')}">Stream ↗</a>` : ''}
        <a class="small" href="${esc(cam.sourceUrl)}" target="_blank" rel="noopener noreferrer">Source ↗</a>
      </div>
    </div>
  </article>`;
}

function computeAtAGlanceStatus(snap) {
  if (snap.type === 'xc') {
    const tier = snap.xcGrooming?.tier || snap.pick.tier;
    if (tier === 'avoid') return { cls: 'bad', tone: 'red', glyph: '✕', note: snap.xcGrooming?.verdict || 'Skip XC', passPill: null };
    if (tier === 'caution' || tier === 'unknown') return { cls: 'warn', tone: 'orange', glyph: '!', note: snap.xcGrooming?.verdict || 'Check Report', passPill: null };
    return { cls: 'ok', tone: 'green', glyph: '✓', note: snap.xcGrooming?.verdict || 'Groomed', passPill: null };
  }
  const cLevel = snap.closure?.level || 'unknown';
  const isBlocked = snap.pass?.status === 'blackout-no-night';
  const isNightOnly = snap.pass?.status === 'night-only';
  const passPill = isBlocked
    ? { text: `Pass: ${snap.pass.badge}`, severity: 'danger' }
    : isNightOnly
      ? { text: 'Pass: 3 PM+ only', severity: 'warn' }
      : null;
  if (cLevel === 'red' || snap.pick.tier === 'avoid' || isBlocked) {
    return {
      cls: 'bad',
      tone: 'red',
      glyph: '✕',
      note: cLevel === 'red' ? snap.closure.chipLabel : snap.closure?.chipLabel || snap.pick.verdict,
      passPill,
    };
  }
  if (cLevel === 'orange' || cLevel === 'yellow' || isNightOnly || snap.pick.tier === 'caution') {
    const tone = cLevel === 'orange' ? 'orange' : cLevel === 'yellow' ? 'yellow' : isNightOnly ? 'orange' : 'orange';
    return {
      cls: tone === 'yellow' ? 'warn warn-yellow' : 'warn',
      tone,
      glyph: '!',
      note: snap.closure && cLevel !== 'unknown' ? snap.closure.chipLabel : snap.pick.verdict,
      passPill,
    };
  }
  return { cls: 'ok', tone: 'green', glyph: '✓', note: snap.closure?.chipLabel || 'Open', passPill };
}

function renderSnowQualityChip(snap) {
  if (snap.type === 'xc') {
    const verdict = snap.xcGrooming?.verdict || snap.pick.verdict;
    const tier = snap.xcGrooming?.tier || snap.pick.tier;
    return `<span class="badge badge-${esc(tier)}">${esc(verdict)}</span>`;
  }
  return `<span class="badge badge-${esc(snap.pick.tier)}">${esc(snap.pick.verdict)}</span>`;
}

function renderLocationAiExcerpt(subTab, activeBriefing, activeModelLabel) {
  if (!activeBriefing) return '';
  let itemsHtml = '';
  if (subTab === 'xc') {
    const xcs = activeBriefing.xcVerdicts || [];
    const red = (activeBriefing.redditIssues || []).filter((i) => i.spotId === 'xc');
    itemsHtml = [
      ...xcs.map(
        (x) => `<div class="pass-box" style="margin-bottom:6px"><strong>${esc(x.area)} — ${esc(x.verdict)}</strong><div class="small">${esc(x.summary)}</div></div>`
      ),
      ...red.map(
        (iss) => `<div class="issue-item ${esc(iss.severity)}"><strong>${esc(iss.title)}</strong> <span class="small muted">${esc(iss.subreddit)} · ${esc(iss.postedAgo)}</span><div class="small">${esc(iss.summary)}</div></div>`
      ),
    ].join('');
  } else {
    const blogs = (activeBriefing.resortBlogs || []).filter((b) => b.spotId === subTab);
    const red = (activeBriefing.redditIssues || []).filter((i) => i.spotId === subTab);
    itemsHtml = [
      ...blogs.map(
        (b) => `<div class="pass-box" style="margin-bottom:6px"><strong>${esc(b.headline)}</strong><div class="small">${esc(b.takeaway)}</div></div>`
      ),
      ...red.map(
        (iss) => `<div class="issue-item ${esc(iss.severity)}">
          <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <strong>${esc(iss.title)}</strong>
            <span class="small muted">${esc(iss.subreddit)} · ${esc(iss.postedAgo)} ${iss.url ? `<a href="${esc(iss.url)}" target="_blank" rel="noopener noreferrer">Open ↗</a>` : ''}</span>
          </div>
          <div class="small" style="margin-top:2px">${esc(iss.summary)}</div>
        </div>`
      ),
    ].join('');
  }
  if (!itemsHtml) return '';
  return `<div class="card">
    <div class="card-header" style="margin-bottom:6px">
      <div>
        <h3 class="card-title">AI Evaluation (${esc(subTab === 'stevens' ? 'Stevens Pass' : subTab === 'snoqualmie' ? 'Snoqualmie' : 'Cross Country')})</h3>
        <p class="card-sub">From ${esc(activeModelLabel || activeBriefing.model)} · <a href="#intel-card">Full multi-model briefing ↑</a></p>
      </div>
    </div>
    ${itemsHtml}
  </div>`;
}

// =========================================================================
// TAB 1: NOW
// =========================================================================
function renderNowTab() {
  const root = document.getElementById('now-root');
  if (!root) return;

  const snapshots = SPOTS.map(buildSpotSnapshot);
  const stevensSnap = snapshots.find((s) => s.id === 'stevens');
  const snoqSnap = snapshots.find((s) => s.id === 'snoqualmie');
  const cabinSnap = snapshots.find((s) => s.id === 'cabin_creek');
  const crystalSnap = snapshots.find((s) => s.id === 'crystal_springs');
  const hyakSnap = snapshots.find((s) => s.id === 'hyak');

  const subTab = ['snoqualmie', 'stevens', 'xc'].includes(state.nowSubTab) ? state.nowSubTab : 'snoqualmie';
  const activeSnap = subTab === 'stevens' ? stevensSnap : subTab === 'snoqualmie' ? snoqSnap : cabinSnap;
  const subTabCams = getCamsForSubTab(subTab);
  const freshness = formatFreshness(activeSnap.updatedIso, 90, state.nowMs);
  const nwacZone = state.data.resorts?.nwac?.[activeSnap.nwacZone] || null;
  const alertsMap = getActiveAlertsMap();
  const activeAlerts = [
    ...(alertsMap.snoqualmie || []).map((a) => ({ ...a, tag: 'Snoqualmie / I-90' })),
    ...(alertsMap.stevens || []).map((a) => ({ ...a, tag: 'Stevens / US-2' })),
  ];
  const grooming = state.data.resorts?.grooming || null;
  const intel = state.data.intel || null;
  const stats = intel?.stats || null;
  const intelModels = intel?.models?.length
    ? intel.models
    : [
        { key: 'gemini-neon', label: 'Gemini Neon (XHigh)', shortLabel: 'Neon XHigh', provider: 'antigravity', canTrigger: false, canSchedule: false, isPriorityTier: true, isDefault: false, isActiveDisplayDefault: false, hasCached: false, cooldownRemainingSec: 0, canTriggerNow: false, note: 'Antigravity top-tier · Fri–Mon auto-priority default when cached (<24h)' },
        { key: 'gemini-helium', label: 'Gemini Helium (XHigh)', shortLabel: 'Helium XHigh', provider: 'antigravity', canTrigger: true, canSchedule: false, isPriorityTier: true, isDefault: false, isActiveDisplayDefault: false, hasCached: false, isPending: false, cooldownSeconds: 3600, cooldownRemainingSec: 0, canTriggerNow: true, note: 'Antigravity reasoning · On-demand button (1h limit, laptop runner) · auto-priority when <24h' },
        { key: 'gpt-oss-120b', label: 'GPT-OSS 120B', shortLabel: 'GPT-OSS 120B', provider: 'workers_ai', canTrigger: true, canSchedule: true, isPriorityTier: false, isDefault: true, isActiveDisplayDefault: true, hasCached: Boolean(intel?.briefing), cooldownRemainingSec: stats?.cooldownRemainingSec || 0, canTriggerNow: Boolean(stats?.canTriggerNow), note: 'OpenAI 120B open reasoning · Recommended Free Serverless Default (Workers AI)' },
        { key: 'qwen3.8-27b', label: 'Qwen 3.8 27B', shortLabel: 'Qwen 3.8 27B', provider: 'workers_ai', canTrigger: true, canSchedule: true, isPriorityTier: false, isDefault: false, isActiveDisplayDefault: false, hasCached: false, cooldownRemainingSec: 0, canTriggerNow: Boolean(stats?.canTriggerNow), note: 'Alibaba 27B reasoning · Cloudflare Workers AI (Free)' },
        { key: 'gemma-4-26b', label: 'Gemma 4 26B', shortLabel: 'Gemma 4 26B', provider: 'workers_ai', canTrigger: true, canSchedule: true, isPriorityTier: false, isDefault: false, isActiveDisplayDefault: false, hasCached: false, cooldownRemainingSec: 0, canTriggerNow: Boolean(stats?.canTriggerNow), note: 'Google Gemini-derived open reasoning · Cloudflare Workers AI (Free)' },
        { key: 'llama-3.3-70b', label: 'Llama 3.3 70B', shortLabel: 'Llama 3.3', provider: 'workers_ai', canTrigger: true, canSchedule: true, isPriorityTier: false, isDefault: false, isActiveDisplayDefault: false, hasCached: false, cooldownRemainingSec: 0, canTriggerNow: Boolean(stats?.canTriggerNow), note: 'Meta 70B fast instruct · Cloudflare Workers AI (Free)' },
      ];
  const defaultIntelKey = intel?.defaultModel || intelModels.find((m) => m.isDefault)?.key || 'gpt-oss-120b';
  const displayDefaultKey = intel?.displayDefaultModel || intelModels.find((m) => m.isActiveDisplayDefault)?.key || defaultIntelKey;
  const activeIntelKey =
    state.selectedIntelModel && intelModels.some((m) => m.key === state.selectedIntelModel)
      ? state.selectedIntelModel
      : displayDefaultKey;
  const activeIntelModel = intelModels.find((m) => m.key === activeIntelKey) || intelModels[0];
  const briefingsByModel = intel?.briefingsByModel || (intel?.briefing ? { [displayDefaultKey]: intel.briefing } : {});
  const briefing = briefingsByModel[activeIntelKey] || (activeIntelKey === displayDefaultKey ? intel?.briefing || null : null);
  const cachedModelEntries = intelModels
    .map((m) => ({ meta: m, briefing: briefingsByModel[m.key] || null }))
    .filter((e) => e.briefing);

  // Extract high-signal operational alerts (power outages, early closures, pass closures, blocked lots, parking sold out)
  const criticalOpsAlerts = extractCriticalOpsAlerts({
    resorts: state.data.resorts?.resorts || null,
    grooming,
    drive: state.data.drive || null,
    intelBriefing: briefing,
    nowMs: state.nowMs,
  });

  // Deduplicate identical alerts across both passes
  const uniqueAlerts = [];
  const seenEvents = new Set();
  for (const a of activeAlerts) {
    const key = `${a.event}|${a.headline}`;
    if (!seenEvents.has(key)) {
      seenEvents.add(key);
      uniqueAlerts.push(a);
    }
  }

  const nextStevensPeak = getNextBlackoutDate('stevens', state.nowMs);
  const nextSnoqPeak = getNextBlackoutDate('snoqualmie', state.nowMs);

  // Build 3-location Option B visual At-a-Glance check (Snoqualmie first)
  const glanceEntries = [
    { key: 'snoqualmie', title: 'Summit at Snoqualmie', snap: snoqSnap },
    { key: 'stevens', title: 'Stevens Pass', snap: stevensSnap },
    { key: 'xc', title: 'Cabin / Crystal XC', snap: cabinSnap },
  ];
  const maxStakeBase = Math.max(
    80,
    Math.ceil(
      (Math.max(...glanceEntries.map((g) => Math.max(Number(g.snap.baseDepthIn) || 0, Number(g.snap.snow48In) || 0))) + 8) /
        20
    ) * 20
  );

  // Location sub-tab specific body
  const renderSubTabContent = () => {
    if (subTab === 'stevens') {
      const pass = stevensSnap.pass;
      const stevensReport = stevensSnap.resort?.dailyReport;
      return `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Stevens Pass — ${esc(stevensSnap.pick.verdict)}</h2>
              <p class="card-sub">${esc(stevensSnap.pick.reason)}</p>
            </div>
            <div class="chip-row">
              <span class="badge badge-${esc(stevensSnap.pick.tier)}">Pick: ${esc(stevensSnap.pick.primary)}${stevensSnap.pick.secondary ? ` / ${esc(stevensSnap.pick.secondary)}` : ''}</span>
              ${stevensSnap.closure ? `<span class="badge badge-${esc(stevensSnap.closure.level)}">${esc(stevensSnap.closure.chipLabel)}</span>` : ''}
              ${stevensSnap.closesAt ? `<span class="badge badge-neutral" data-resort-closes="stevens">Closes ${esc(stevensSnap.closesAt)}</span>` : ''}
            </div>
          </div>

          <div class="freshness-bar ${freshness.isStale ? 'stale' : ''}">
            <span>Observed ${esc(freshness.ageText)} · ${esc(freshness.validityText)}${state.cacheStatusText ? ` · <strong>${esc(state.cacheStatusText)}</strong>` : ''}</span>
            <span>Next 12h snow: <strong>${esc(fmtSnow(stevensSnap.next12hSnow, state.unitSystem))}</strong> · Freezing: <strong>${esc(fmtElev(stevensSnap.freezingLevelFt, state.unitSystem))}</strong> · <a href="#tab-plan" data-jump-tab="plan">7-Day Forecast →</a></span>
          </div>

          <div class="grid-3" style="margin-top:8px">
            <div class="pass-box">
              <div class="small muted">Snow &amp; Temp</div>
              <div style="font-weight:800;font-size:1.05rem">${esc(fmtSnow(stevensSnap.snow24In, state.unitSystem))} <span class="small muted">24h</span> · ${esc(fmtDepth(stevensSnap.baseDepthIn, state.unitSystem))} <span class="small muted">base</span></div>
              <div class="small muted">Temp ${esc(fmtTemp(stevensSnap.tempF, state.unitSystem))} · Gusts ${esc(fmtWind(stevensSnap.windGustMph, state.unitSystem))}</div>
            </div>
            <div class="pass-box">
              <div class="small muted">Terrain &amp; Closure Alert (≤1♦)</div>
              <div class="status-inline status-${esc(stevensSnap.closure?.level || 'unknown')}">${esc(stevensSnap.closure?.chipLabel || 'Status unavailable')}</div>
              <div class="small muted">${esc(stevensSnap.closure?.summary || '')}</div>
            </div>
            <div class="pass-box">
              <div class="small muted">Drive &amp; US-2 Restrictions</div>
              <div style="font-weight:800;display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:2px">
                <span class="eta-pill ${esc(stevensSnap.driveEta.etaCls)}" title="${esc(stevensSnap.driveEta.title)}">${stevensSnap.driveRoute ? `${stevensSnap.driveRoute.durationMin} min` : `${stevensSnap.baselineDriveMin} min`}</span>
                <span class="small">${esc(stevensSnap.driveStatus.badge)}</span>
              </div>
              <div class="small muted">${nwacZone ? `NWAC ${esc(nwacZone.zone)}: ${esc(nwacZone.danger.toUpperCase())}` : 'Check NWAC before venturing off-piste'}</div>
            </div>
          </div>

          <div class="pass-box ${esc(pass.severity)}" style="margin-top:8px">
            <strong>Stevens Select Pass: ${esc(pass.badge)}</strong>
            <div class="small">${esc(pass.reminder)}</div>
            <div class="small muted" style="margin-top:3px">Next peak 9a–3p restriction: <strong>${esc(nextStevensPeak || 'None remaining')}</strong></div>
          </div>
          ${
            stevensSnap.resort?.backsideNote
              ? `<div class="small muted" style="margin-top:8px"><strong>Backside note:</strong> ${esc(stevensSnap.resort.backsideNote)} · <a href="${esc(SPOT_MAP.stevens.links.lifts)}" target="_blank" rel="noopener noreferrer">Full Stevens Lift Status ↗</a></div>`
              : ''
          }
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Stevens Pass Live Webcams</h3>
              <p class="card-sub">Live 24/7 resort streams · Tap Expand for fullscreen</p>
            </div>
            <button class="btn-secondary" type="button" data-jump-tab="cams">All Cams (${getAllCams().length}) →</button>
          </div>
          <div id="now-subtab-cams-grid" class="grid-2"></div>
        </div>

        <div class="card">
          <div class="card-header" style="margin-bottom:6px">
            <div>
              <h3 class="card-title">Stevens Pass Official Blog${stevensReport?.title && stevensReport.title !== 'Stevens Pass Mountain & Weather Report' ? ` · ${esc(stevensReport.title)}` : ''}</h3>
            </div>
            <div class="chip-row">
              <a class="small" href="${esc(stevensReport?.url || 'https://blog.stevenspass.com/')}" target="_blank" rel="noopener noreferrer">Blog ↗</a>
              <a class="small" href="${esc(SPOT_MAP.stevens.links.weather)}" target="_blank" rel="noopener noreferrer">Weather ↗</a>
              <a class="small" href="${esc(SPOT_MAP.stevens.links.lifts)}" target="_blank" rel="noopener noreferrer">Lifts ↗</a>
            </div>
          </div>
          <div class="prose-box" data-blog="stevens">${esc(stevensReport?.text || 'Check official Stevens Pass Blog & Weather Report.')}</div>
          ${
            stevensReport?.olderEntries?.length
              ? `<details style="margin-top:6px"><summary class="small muted" style="cursor:pointer;font-weight:700">Earlier Stevens blog posts (${stevensReport.olderEntries.length})</summary>
                  ${stevensReport.olderEntries
                    .map(
                      (e) => `<div class="prose-box" style="margin-top:6px"><strong>${esc(e.title)}</strong> <a class="small" href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">Open ↗</a>\n${esc(e.text)}</div>`
                    )
                    .join('')}
                </details>`
              : ''
          }
        </div>

        ${renderLocationAiExcerpt('stevens', briefing, activeIntelModel?.label)}
      `;
    }

    if (subTab === 'snoqualmie') {
      const pass = snoqSnap.pass;
      const snoqReport = snoqSnap.resort?.dailyReport;
      return `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Summit at Snoqualmie — ${esc(snoqSnap.pick.verdict)}</h2>
              <p class="card-sub">${esc(snoqSnap.pick.reason)}</p>
            </div>
            <div class="chip-row">
              <span class="badge badge-${esc(snoqSnap.pick.tier)}">Pick: ${esc(snoqSnap.pick.primary)}${snoqSnap.pick.secondary ? ` / ${esc(snoqSnap.pick.secondary)}` : ''}</span>
              ${snoqSnap.closure ? `<span class="badge badge-${esc(snoqSnap.closure.level)}">${esc(snoqSnap.closure.chipLabel)}</span>` : ''}
              ${snoqSnap.closesAt ? `<span class="badge badge-neutral" data-resort-closes="snoqualmie">Closes ${esc(snoqSnap.closesAt)}</span>` : ''}
            </div>
          </div>

          <div class="freshness-bar ${freshness.isStale ? 'stale' : ''}">
            <span>Observed ${esc(freshness.ageText)} · ${esc(freshness.validityText)}${state.cacheStatusText ? ` · <strong>${esc(state.cacheStatusText)}</strong>` : ''}</span>
            <span>Next 12h snow: <strong>${esc(fmtSnow(snoqSnap.next12hSnow, state.unitSystem))}</strong> · Freezing: <strong>${esc(fmtElev(snoqSnap.freezingLevelFt, state.unitSystem))}</strong> · <a href="#tab-plan" data-jump-tab="plan">7-Day Forecast →</a></span>
          </div>

          <div class="grid-3" style="margin-top:8px">
            <div class="pass-box">
              <div class="small muted">Snow &amp; Temp</div>
              <div style="font-weight:800;font-size:1.05rem">${esc(fmtSnow(snoqSnap.snow24In, state.unitSystem))} <span class="small muted">24h</span> · ${esc(fmtDepth(snoqSnap.baseDepthIn, state.unitSystem))} <span class="small muted">base</span></div>
              <div class="small muted">Temp ${esc(fmtTemp(snoqSnap.tempF, state.unitSystem))} · Gusts ${esc(fmtWind(snoqSnap.windGustMph, state.unitSystem))}</div>
            </div>
            <div class="pass-box">
              <div class="small muted">Terrain &amp; Closure Alert (≤1♦)</div>
              <div class="status-inline status-${esc(snoqSnap.closure?.level || 'unknown')}">${esc(snoqSnap.closure?.chipLabel || 'Status unavailable')}</div>
              <div class="small muted">${esc(snoqSnap.closure?.summary || '')}</div>
            </div>
            <div class="pass-box">
              <div class="small muted">Drive &amp; I-90 Restrictions</div>
              <div style="font-weight:800;display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:2px">
                <span class="eta-pill ${esc(snoqSnap.driveEta.etaCls)}" title="${esc(snoqSnap.driveEta.title)}">${snoqSnap.driveRoute ? `${snoqSnap.driveRoute.durationMin} min` : `${snoqSnap.baselineDriveMin} min`}</span>
                <span class="small">${esc(snoqSnap.driveStatus.badge)}</span>
              </div>
              <div class="small muted">${nwacZone ? `NWAC ${esc(nwacZone.zone)}: ${esc(nwacZone.danger.toUpperCase())}` : 'Check NWAC before venturing off-piste'}</div>
            </div>
          </div>

          <div class="pass-box ${esc(pass.severity)}" style="margin-top:8px">
            <strong>Snoqualmie Off-Peak Pass: ${esc(pass.badge)}</strong>
            <div class="small">${esc(pass.reminder)}</div>
            <div class="small muted" style="margin-top:3px">Next peak restriction: <strong>${esc(nextSnoqPeak || 'None remaining')}</strong> · <a href="${esc(SPOT_MAP.snoqualmie.links.hours)}" target="_blank" rel="noopener noreferrer">Summit Hours ↗</a></div>
          </div>

          ${
            snoqSnap.resort?.areas?.length
              ? `<div style="margin-top:10px">
                  <div class="small muted" style="font-weight:700;margin-bottom:5px">Summit at Snoqualmie Areas (ignoring 2♦ double blacks)</div>
                  <div class="chip-row">
                    ${snoqSnap.resort.areas
                      .filter((a) => a.isAlpineArea)
                      .map((a) => {
                        const pct = a.eligibleTrailsTotal ? Math.round((a.eligibleTrailsOpen / a.eligibleTrailsTotal) * 100) : 0;
                        const cls = a.liftsOpen === 0 ? 'red' : pct < 50 ? 'red' : pct < 75 ? 'orange' : pct < 100 ? 'yellow' : 'green';
                        return `<span class="badge badge-${cls}">${esc(a.name)}: ${a.liftsOpen}/${a.liftsTotal} lifts · ${a.eligibleTrailsOpen}/${a.eligibleTrailsTotal} ≤1♦</span>`;
                      })
                      .join('')}
                  </div>
                </div>`
              : ''
          }
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Summit at Snoqualmie Live Webcams</h3>
              <p class="card-sub">Live resort streams · Tap Expand for fullscreen</p>
            </div>
            <button class="btn-secondary" type="button" data-jump-tab="cams">All Cams (${getAllCams().length}) →</button>
          </div>
          <div id="now-subtab-cams-grid" class="grid-2"></div>
        </div>

        <div class="card">
          <div class="card-header" style="margin-bottom:6px">
            <h3 class="card-title">Summit at Snoqualmie Mountain Report</h3>
            <div class="chip-row">
              <a class="small" href="${esc(SPOT_MAP.snoqualmie.links.report)}" target="_blank" rel="noopener noreferrer">Report ↗</a>
              <a class="small" href="${esc(SPOT_MAP.snoqualmie.links.hours)}" target="_blank" rel="noopener noreferrer">Hours ↗</a>
            </div>
          </div>
          <div class="prose-box" data-blog="snoqualmie">${esc(snoqReport?.text || 'Check official Summit at Snoqualmie Mountain Report.')}</div>
          ${
            snoqReport?.olderEntries?.length
              ? `<details style="margin-top:6px"><summary class="small muted" style="cursor:pointer;font-weight:700">Earlier Summit report (${snoqReport.olderEntries.length})</summary>
                  ${snoqReport.olderEntries
                    .map((txt) => `<div class="prose-box" style="margin-top:6px">${esc(txt)}</div>`)
                    .join('')}
                </details>`
              : ''
          }
        </div>

        ${renderLocationAiExcerpt('snoqualmie', briefing, activeIntelModel?.label)}
      `;
    }

    // Cross Country sub-tab (Cabin Creek, Crystal Springs / Erling Stordahl, Hyak)
    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">I-90 Cross Country — ${esc(cabinSnap.xcGrooming?.verdict || cabinSnap.pick.verdict)}</h2>
            <p class="card-sub">${esc(cabinSnap.xcGrooming?.summary || cabinSnap.pick.reason)}</p>
          </div>
          <span class="badge badge-${esc(cabinSnap.xcGrooming?.tier || cabinSnap.pick.tier)}">${esc(cabinSnap.xcGrooming?.verdict || cabinSnap.pick.primary)}</span>
        </div>

        <div class="freshness-bar ${freshness.isStale ? 'stale' : ''}">
          <span>Observed ${esc(freshness.ageText)} · I-90 Restrictions: <strong>${esc(cabinSnap.driveStatus.badge)}</strong></span>
          <span>Next 12h snow: <strong>${esc(fmtSnow(cabinSnap.next12hSnow, state.unitSystem))}</strong> · Freezing: <strong>${esc(fmtElev(cabinSnap.freezingLevelFt, state.unitSystem))}</strong> · <a href="#tab-plan" data-jump-tab="plan">7-Day Forecast →</a></span>
        </div>

        <div class="grid-3" style="margin-top:8px">
          ${[cabinSnap, crystalSnap, hyakSnap]
            .map(
              (s) => `<div class="pass-box">
                <div style="display:flex;justify-content:space-between;gap:6px;align-items:center">
                  <strong>${esc(s.shortName)}</strong>
                  <span class="eta-pill eta-sm ${esc(s.driveEta.etaCls)}" title="${esc(s.driveEta.title)}">${s.driveRoute ? `${s.driveRoute.durationMin} min` : `${s.baselineDriveMin} min`}</span>
                </div>
                <div style="font-weight:800;margin-top:3px">${esc(fmtSnow(s.snow24In, state.unitSystem))} <span class="small muted">24h</span> · ${esc(fmtDepth(s.baseDepthIn, state.unitSystem))} <span class="small muted">base</span></div>
                <div class="small muted">Temp ${esc(fmtTemp(s.tempF, state.unitSystem))} · ${esc(s.driveStatus.badge)}</div>
              </div>`
            )
            .join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Kongsbergers XC Grooming Reports</h3>
            <p class="card-sub">Cabin Creek &amp; Erling Stordahl (Crystal Springs) + Hyak</p>
          </div>
          ${
            cabinSnap.xcGrooming
              ? `<span class="badge badge-${esc(cabinSnap.xcGrooming.tier)}">${esc(cabinSnap.xcGrooming.verdict)}</span>`
              : ''
          }
        </div>
        ${
          grooming?.reports?.[0]
            ? `<div class="small muted" style="margin-bottom:5px"><strong>Latest Kongsbergers Note:</strong> ${esc(grooming.reports[0].timestampLabel)}</div>
               <div class="prose-box" data-blog="kongsbergers" style="margin-bottom:10px">${esc(grooming.reports[0].text)}</div>`
            : '<div class="empty-note" style="margin-bottom:10px">Kongsbergers grooming report unavailable.</div>'
        }
        ${
          grooming
            ? `<div class="grid-2" style="gap:8px;margin-bottom:8px">
                <div class="pass-box">
                  <div class="small" style="font-weight:800;margin-bottom:4px">Cabin Creek (${esc(grooming.updatedLabel || 'status')})</div>
                  ${grooming.cabinCreekTrails
                    .map((t) => `<div class="small" style="display:flex;justify-content:space-between;gap:6px"><span>${esc(t.name)}</span><strong class="${t.status ? '' : 'muted'}">${esc(t.status || '—')}</strong></div>`)
                    .join('')}
                </div>
                <div class="pass-box">
                  <div class="small" style="font-weight:800;margin-bottom:4px">Crystal Springs / Erling Stordahl</div>
                  ${grooming.erlingStordahlTrails
                    .map((t) => `<div class="small" style="display:flex;justify-content:space-between;gap:6px"><span>${esc(t.name)}</span><strong class="${t.status ? '' : 'muted'}">${esc(t.status || '—')}</strong></div>`)
                    .join('')}
                  <div class="small muted" style="margin-top:8px">Hyak Sno-Park: <a href="${esc(SPOT_MAP.hyak.links.parks)}" target="_blank" rel="noopener noreferrer">WA Parks ↗</a></div>
                </div>
              </div>`
            : ''
        }
        <div class="chip-row">
          <a class="btn-secondary" href="https://www.kongsbergers.org/GroomingReport.html" target="_blank" rel="noopener noreferrer">Kongsbergers ↗</a>
          <a class="btn-secondary" href="https://parks.wa.gov/find-sno-parks/crystal-springs-sno-park" target="_blank" rel="noopener noreferrer">Crystal Springs ↗</a>
          <a class="btn-secondary" href="https://parks.wa.gov/find-sno-parks/hyak-sno-park" target="_blank" rel="noopener noreferrer">Hyak Sno-Park ↗</a>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">I-90 Corridor &amp; Sno-Park Webcams</h3>
            <p class="card-sub">Cached up to 1h for instant load · refreshes live in background</p>
          </div>
          <button class="btn-secondary" type="button" data-jump-tab="cams">All Cams (${getAllCams().length}) →</button>
        </div>
        <div id="now-subtab-cams-grid" class="grid-2"></div>
      </div>

      ${renderLocationAiExcerpt('xc', briefing, activeIntelModel?.label)}
    `;
  };

  root.innerHTML = `
    <!-- Critical Resort & Operational Alerts Strip (Power Outages, Early Closures, Pass Closures, Blocked Lots) -->
    ${
      criticalOpsAlerts.length
        ? `<div class="card ops-alert-card" id="ops-alerts-card">
            <div class="card-header" style="margin-bottom:4px">
              <h2 class="card-title ops-alert-title">🚨 Critical Resort &amp; Ops Alerts</h2>
              <a class="btn-secondary" href="#intel-card">AI Briefing ↓</a>
            </div>
            ${criticalOpsAlerts
              .map(
                (a) => `<div class="small ops-alert-item">
                  <button type="button" class="ops-alert-spot ${a.severity === 'critical' ? 'crit' : 'warn'}" data-now-subtab="${esc(a.spotId)}" title="Switch to ${esc(a.tag)} details">${esc(a.tag)}</button>
                  <strong>${esc(a.label)}</strong> <span class="muted">(${esc(a.source)})</span>: ${esc(a.text)}
                </div>`
              )
              .join('')}
          </div>`
        : ''
    }

    <!-- Active Weather / Storm Alerts Strip -->
    ${
      uniqueAlerts.length
        ? `<div class="card" style="border-color: var(--orange); background: var(--orange-bg);">
            <div class="card-header" style="margin-bottom:4px">
              <h2 class="card-title">⚠ Active Mountain Weather Alerts</h2>
              <button class="btn-secondary" type="button" data-jump-tab="drive">Check Drive Impact →</button>
            </div>
            ${uniqueAlerts
              .slice(0, 2)
              .map((a) => {
                const aTs = Date.parse(a.sent || a.onset || '');
                const ageTag = Number.isFinite(aTs) ? ` · ${fmtAgeText(aTs, state.nowMs)}` : '';
                return `<div class="small" style="margin-top:4px"><strong>${esc(a.event)}</strong> (${esc(a.tag)}${esc(ageTag)}): ${esc(a.headline)}</div>`;
              })
              .join('')}
          </div>`
        : ''
    }

    <!-- Visual At-a-Glance Summary (Option B: Vertical Snow-Stake Gauges + 32°F Freezing-Line Marker) -->
    <div class="card" id="at-a-glance-card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Conditions At a Glance</h2>
          <p class="card-sub">Snowpack stake strata &amp; live ${state.unitSystem === 'metric' ? '0°C' : '32°F'} freezing line vs terrain · tap any card to inspect below</p>
        </div>
        <div class="snow-legend" aria-label="Snow stake legend">
          <span><span class="snow-swatch" style="background:var(--base-fill)"></span>Base</span>
          <span><span class="snow-swatch" style="background:var(--snow-48)"></span>48h</span>
          <span><span class="snow-swatch" style="background:var(--snow-24)"></span>24h</span>
          <span><span class="snow-swatch" style="background:var(--snow-12)"></span>12h</span>
        </div>
      </div>

      <div class="opt-b-grid">
        ${glanceEntries
          .map((g) => {
            const st = computeAtAGlanceStatus(g.snap);
            const s48 = Math.max(0, Number(g.snap.snow48In) || 0);
            const s24 = Math.max(0, Number(g.snap.snow24In) || 0);
            const s12 = Math.max(0, Number(g.snap.snow12In) || 0);
            const isSel = subTab === g.key;
            const driveMin = g.snap.driveRoute ? `${g.snap.driveRoute.durationMin} min` : `${g.snap.baselineDriveMin} min`;
            return `<article class="glance-row opt-b-card ${isSel ? 'active' : ''}" data-now-subtab="${esc(g.key)}" tabindex="0" role="button" aria-label="View ${esc(g.title)} details">
              <div class="opt-b-head">
                <span class="status-glyph ${esc(st.cls)}" title="${esc(st.note)}" aria-label="${esc(st.note)}">${st.glyph}</span>
                <div class="opt-b-head-body">
                  <div class="opt-b-title-row">
                    <div class="opt-b-title">${esc(g.title)}</div>
                    ${renderSnowQualityChip(g.snap)}
                  </div>
                  <div class="opt-b-sub"><span class="status-inline status-${esc(st.tone || 'unknown')}">${esc(st.note)}</span>${g.snap.closesAt ? `<span class="sub-sep">·</span><span class="closes-inline" data-glance-closes="${esc(g.key)}">Closes ${esc(g.snap.closesAt)}</span>` : ''}<span class="sub-sep">·</span><span class="temp-inline">${esc(fmtTemp(g.snap.tempF, state.unitSystem))}</span><span class="sub-sep">·</span><span class="eta-inline ${esc(g.snap.driveEta.etaCls)}" title="${esc(g.snap.driveEta.title)}">${esc(driveMin)}</span></div>
                  ${st.passPill ? `<div class="glance-pass-pill ${esc(st.passPill.severity)}">${esc(st.passPill.text)}</div>` : ''}
                </div>
              </div>

              <div class="opt-b-viz">
                ${renderSnowStakeGaugeSvg(g.snap, maxStakeBase, state.unitSystem)}
              </div>

              <div class="opt-b-metrics">
                <div class="num-cell num-cell-base"><div class="k">Base</div><div class="v">${esc(fmtDepth(g.snap.baseDepthIn, state.unitSystem))}</div></div>
                <div class="num-cell num-cell-48"><div class="k">48h</div><div class="v">${esc(fmtSnow(s48, state.unitSystem))}</div></div>
                <div class="num-cell num-cell-24 ${s24 >= 6 ? 'hi' : ''}"><div class="k">24h</div><div class="v">${esc(fmtSnow(s24, state.unitSystem))}</div></div>
                <div class="num-cell num-cell-12 ${s12 >= 3 ? 'hi' : ''}"><div class="k">12h</div><div class="v">${esc(fmtSnow(s12, state.unitSystem))}</div></div>
              </div>
              ${(() => {
                const rf = g.snap.rain24Forecast;
                const fmtRain = (val) =>
                  state.unitSystem === 'metric'
                    ? `${Math.round((Number(val) || 0) * 25.4 * 10) / 10} mm`
                    : `${Number(val || 0).toFixed(2)}"`;
                if (!rf || !rf.willRain) {
                  return `<div class="glance-rain-strip rain-none" data-glance-rain="${esc(g.key)}"><span>No rain expected (24h)</span></div>`;
                }
                const rateBit = rf.peakRainInHr >= 0.02 ? ` · up to ${fmtRain(rf.peakRainInHr)}/hr` : '';
                return `<div class="glance-rain-strip rain-${esc(rf.intensity)}" data-glance-rain="${esc(g.key)}">
                  <span><strong>${esc(rf.label)}</strong> (${esc(rf.timingText)})</span>
                  <span>${esc(fmtRain(rf.totalRainIn))} / 24h${esc(rateBit)}</span>
                </div>`;
              })()}
            </article>`;
          })
          .join('')}
      </div>
    </div>

    <!-- AI / Reddit Intelligence Briefing Card (placed immediately after Conditions At a Glance) -->
    <div class="card" id="intel-card">
      <div class="card-header">
        <div>
          <h2 class="card-title">AI &amp; Reddit Conditions Briefing</h2>
          <p class="card-sub">Fixed private rubric · Fri–Mon Antigravity XHigh priority (auto-default when &lt;24h) · daily 9:00 AM PT free serverless fallback · other models cache 24h</p>
        </div>
        <div class="chip-row">
          ${
            cachedModelEntries.length >= 2
              ? `<button id="btn-toggle-intel-compare" class="${state.intelCompareOpen ? 'btn-primary' : 'btn-secondary'}" type="button">
                  ${state.intelCompareOpen ? 'Single Model View' : `Compare (${cachedModelEntries.length})`}
                </button>`
              : ''
          }
          <a class="btn-secondary" href="https://www.reddit.com/r/SummitAtSnoqualmie/" target="_blank" rel="noopener noreferrer">r/Snoqualmie ↗</a>
          <a class="btn-secondary" href="https://www.reddit.com/r/stevenspass/new/" target="_blank" rel="noopener noreferrer">r/stevenspass ↗</a>
        </div>
      </div>

      <!-- Model Switcher Pill Bar -->
      <div class="intel-model-bar" role="tablist" aria-label="AI Briefing Models">
        ${intelModels
          .map((m) => {
            const isSel = !state.intelCompareOpen && m.key === activeIntelKey;
            const hasCache = Boolean(briefingsByModel[m.key]);
            return `<button class="intel-model-pill ${isSel ? 'active' : ''}" type="button" role="tab" aria-selected="${isSel ? 'true' : 'false'}" data-intel-model="${esc(m.key)}" title="${esc(m.note)}">
              <span class="intel-dot ${hasCache ? 'cached' : ''}" aria-hidden="true"></span>
              <span>${esc(m.shortLabel)}</span>
              ${m.key === displayDefaultKey ? '<span class="intel-star" title="Active default briefing shown on load">★</span>' : m.isDefault ? '<span class="intel-star" style="opacity:0.65" title="Daily 9:00 AM PT serverless fallback default">☆</span>' : ''}
            </button>`;
          })
          .join('')}
      </div>

      ${
        !state.intelCompareOpen
          ? `<div class="intel-controls">
              <div class="small muted">
                <strong style="color:var(--text)">${esc(activeIntelModel.label)}</strong> · ${esc(activeIntelModel.note)}
                ${briefing?.cachedUntilIso ? ` · Cached 24h` : ''}
              </div>
              <div class="chip-row">
                ${
                  activeIntelModel.canSchedule
                    ? activeIntelModel.isDefault
                      ? `<span class="badge badge-green">${displayDefaultKey === activeIntelModel.key ? '★ Daily 9 AM Default' : '☆ Daily 9 AM Fallback'}</span>`
                      : `<button id="btn-set-default-model" class="btn-secondary" type="button" data-default-model="${esc(activeIntelModel.key)}" ${state.defaultModelBusy ? 'disabled' : ''}>
                          ${state.defaultModelBusy ? 'Saving…' : 'Set as Daily Default'}
                        </button>`
                    : activeIntelModel.key === displayDefaultKey
                      ? `<span class="badge badge-green">★ Active Priority (24h)</span>`
                      : `<span class="badge badge-info">Fri–Mon Priority · Antigravity</span>`
                }
                ${
                  activeIntelModel.canTrigger
                    ? (() => {
                        const isQueued = Boolean(activeIntelModel.isPending || stats?.pendingRequest?.modelKey === activeIntelModel.key);
                        return `<button id="btn-trigger-intel" class="btn-primary" type="button" data-trigger-model="${esc(activeIntelModel.key)}" ${
                          state.triggerBusy || isQueued || !activeIntelModel.canTriggerNow ? 'disabled' : ''
                        }>
                          ${
                            state.triggerBusy
                              ? `Queueing ${esc(activeIntelModel.shortLabel)}…`
                              : isQueued
                                ? `Generating ${esc(activeIntelModel.shortLabel)}…`
                                : activeIntelModel.cooldownRemainingSec > 0
                                  ? `Cooldown (${Math.ceil(activeIntelModel.cooldownRemainingSec / 60)}m)`
                                  : stats?.dailyCapReached
                                    ? 'Daily Cap Reached'
                                    : briefing
                                      ? `Refresh ${esc(activeIntelModel.shortLabel)}`
                                      : `Run ${esc(activeIntelModel.shortLabel)}`
                          }
                        </button>`;
                      })()
                    : ''
                }
              </div>
            </div>`
          : ''
      }

      ${state.triggerFeedback ? `<div class="pass-box warn" style="margin-bottom:8px">${esc(state.triggerFeedback)}</div>` : ''}

      ${
        state.intelCompareOpen && cachedModelEntries.length >= 2
          ? `<div class="intel-compare-grid">
              ${cachedModelEntries
                .map(({ meta, briefing: b }) => {
                  const tokTotal = (b.metrics?.promptTokens || 0) + (b.metrics?.outputTokens || 0);
                  const xc = b.xcVerdicts?.[0];
                  return `<div class="intel-compare-card ${meta.isDefault ? 'is-default' : ''}">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
                      <strong>${esc(meta.label)}${meta.isDefault ? ' ★' : ''}</strong>
                      <span class="small muted">${b.metrics?.durationSec ? `${b.metrics.durationSec}s` : ''}${tokTotal ? ` · ${tokTotal.toLocaleString()} tok` : ''}</span>
                    </div>
                    <div class="small muted">Updated ${esc(fmtShortDateTime(b.generatedAt))} · ${b.redditIssues?.length || 0} Reddit issue${(b.redditIssues?.length || 0) === 1 ? '' : 's'}</div>
                    <div style="font-weight:700;font-size:0.86rem">${esc(b.headline)}</div>
                    ${b.tripSanityCheck ? `<div class="small"><strong>Sanity Check:</strong> ${esc(b.tripSanityCheck)}</div>` : ''}
                    ${xc ? `<div class="small"><strong>XC:</strong> ${esc(xc.verdict)} — ${esc(xc.summary)}</div>` : ''}
                    ${
                      b.redditIssues?.length
                        ? `<div class="small muted"><strong>Reddit:</strong> ${b.redditIssues.map((i) => `${esc(i.subreddit)}: ${esc(i.title)}`).join(' · ')}</div>`
                        : `<div class="small muted"><strong>Reddit:</strong> No active crowd issues flagged</div>`
                    }
                  </div>`;
                })
                .join('')}
            </div>`
          : briefing
            ? `<div class="freshness-bar">
                <span><strong>${esc(briefing.headline)}</strong></span>
                <span class="muted">Updated ${esc(fmtShortDateTime(briefing.generatedAt))} · ${esc(briefing.model)}${briefing.metrics?.durationSec ? ` · ${briefing.metrics.durationSec}s` : ''}${(briefing.metrics?.promptTokens || briefing.metrics?.outputTokens) ? ` · ${((briefing.metrics.promptTokens || 0) + (briefing.metrics.outputTokens || 0)).toLocaleString()} tok` : ''}</span>
              </div>
              ${
                briefing.tripSanityCheck
                  ? `<div class="pass-box" style="margin-bottom:10px"><strong>Trip Sanity Check:</strong> ${esc(briefing.tripSanityCheck)}</div>`
                  : ''
              }
              ${
                briefing.redditIssues?.length
                  ? `<div class="small muted" style="font-weight:700;margin-bottom:6px">Active Reddit Issues &amp; Crowd Reports</div>
                     ${briefing.redditIssues
                       .map(
                         (iss) => `<div class="issue-item ${esc(iss.severity)}">
                           <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
                             <strong>${esc(iss.title)}</strong>
                             <span class="small muted">${esc(iss.subreddit)} · ${esc(iss.postedAgo)} ${iss.url ? `<a href="${esc(iss.url)}" target="_blank" rel="noopener noreferrer">Open ↗</a>` : ''}</span>
                           </div>
                           <div class="small" style="margin-top:3px">${esc(iss.summary)}</div>
                         </div>`
                       )
                       .join('')}`
                  : ''
              }
              ${
                briefing.xcVerdicts?.length
                  ? `<div class="small muted" style="font-weight:700;margin:8px 0 4px">AI XC Grooming Takeaway</div>
                     ${briefing.xcVerdicts
                       .map(
                         (x) => `<div class="pass-box" style="margin-bottom:6px"><strong>${esc(x.area)} — ${esc(x.verdict)}</strong><div class="small">${esc(x.summary)}</div></div>`
                       )
                       .join('')}`
                  : ''
              }`
            : `<div class="empty-note">
                ${
                  activeIntelModel.canTrigger
                    ? `No cached 24h briefing for <strong>${esc(activeIntelModel.label)}</strong> yet. Click <strong>Run ${esc(activeIntelModel.shortLabel)}</strong> above to generate &amp; cache it for 24h without overwriting other models.`
                    : `No cached 24h briefing for <strong>${esc(activeIntelModel.label)}</strong> yet. Run <code>snow-intel-briefing</code> from an Antigravity chat on Gemini Helium to publish here without overwriting your scheduled Workers AI model.`
                }
              </div>`
      }

      ${
        stats
          ? `<div class="small muted" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:12px">
              <span>Runs today: <strong>${stats.runsToday}/${stats.dailyTotalCap}</strong> (on-demand ${stats.onDemandToday}/${stats.dailyOnDemandCap})</span>
              <span>Cached 24h: <strong>${cachedModelEntries.length}/${intelModels.length}</strong> models</span>
              <span>Rate-limited hits: <strong>${stats.rateLimitedCount}</strong></span>
              ${stats.totalTokens7d ? `<span>7d tokens: <strong>${stats.totalTokens7d.toLocaleString()}</strong></span>` : ''}
              ${stats.totalBytes7d ? `<span>7d fetched: <strong>${Math.round(stats.totalBytes7d / 1024)} KB</strong></span>` : ''}
              <a href="/api/intel/stats" target="_blank" rel="noopener noreferrer">Usage JSON ↗</a>
            </div>`
          : ''
      }
    </div>

    <!-- Cascades Corridor Map -->
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Cascades Conditions Map</h2>
          <p class="card-sub">Tap any station pill to switch the location tab below</p>
        </div>
      </div>
      ${renderCascadesMap(
        snapshots.map((s) => ({
          ...s,
          snowBadge: fmtSnow(s.snow24In, state.unitSystem),
          tier: s.pick.tier,
        })),
        activeSnap.id
      )}
    </div>

    <!-- 3 Location Sub-Tabs (Snoqualmie | Stevens Pass | Cross Country) -->
    <div class="now-subtabs" role="tablist" aria-label="Location details">
      <button type="button" class="now-subtab-btn ${subTab === 'snoqualmie' ? 'active' : ''}" role="tab" aria-selected="${subTab === 'snoqualmie'}" data-now-subtab="snoqualmie">
        <span>Snoqualmie</span>
        <span class="now-subtab-sub">${esc(fmtSnow(snoqSnap.snow24In, state.unitSystem))} · ${esc(formatDisciplineLabel(snoqSnap.pick))}</span>
      </button>
      <button type="button" class="now-subtab-btn ${subTab === 'stevens' ? 'active' : ''}" role="tab" aria-selected="${subTab === 'stevens'}" data-now-subtab="stevens">
        <span>Stevens Pass</span>
        <span class="now-subtab-sub">${esc(fmtSnow(stevensSnap.snow24In, state.unitSystem))} · ${esc(formatDisciplineLabel(stevensSnap.pick))}</span>
      </button>
      <button type="button" class="now-subtab-btn ${subTab === 'xc' ? 'active' : ''}" role="tab" aria-selected="${subTab === 'xc'}" data-now-subtab="xc">
        <span>Cross Country</span>
        <span class="now-subtab-sub">${esc(cabinSnap.xcGrooming?.verdict || 'I-90 Sno-Parks')}</span>
      </button>
    </div>

    <div id="now-subtab-panel" role="tabpanel">
      ${renderSubTabContent()}
    </div>

    <!-- Quick Links Directory (All Original Source Pages) -->
    <div class="card" id="now-quick-links-card">
      <div class="card-header" style="margin-bottom:8px">
        <div>
          <h2 class="card-title">Quick Links &amp; Original Sources</h2>
          <p class="card-sub">Direct access to official resort reports, highway passes, grooming, weather &amp; Reddit</p>
        </div>
      </div>
      <div class="quick-links-groups">
        ${QUICK_LINK_GROUPS.map(
          (grp) => `<section class="quick-links-group">
            <h3 class="quick-links-group-title">${esc(grp.title)}</h3>
            <div class="quick-links-grid">
              ${grp.links
                .map(
                  (lk) => `<a class="quick-link-tile" href="${esc(lk.url)}" target="_blank" rel="noopener noreferrer">
                    <div class="quick-link-top">
                      <span class="quick-link-label">${esc(lk.label)}</span>
                      <span class="quick-link-arrow" aria-hidden="true">↗</span>
                    </div>
                    <div class="quick-link-info">${esc(lk.info)}</div>
                  </a>`
                )
                .join('')}
            </div>
          </section>`
        ).join('')}
      </div>
    </div>
  `;

  // Mount or preserve existing location sub-tab Live Webcam DOM nodes so progressive refreshes never reload iframes
  const featWrap = document.getElementById('now-subtab-cams-grid');
  if (featWrap) {
    if (!subTabCams.length) {
      featWrap.innerHTML = '<div class="empty-note">Loading live webcams…</div>';
    } else {
      for (const cam of subTabCams) {
        const key = `${cam.id}|${cam.kind}|${cam.embedUrl || cam.imageUrl || ''}`;
        let node = liveFeaturedCamNodes.get(key);
        if (!node) {
          const tmp = document.createElement('div');
          tmp.innerHTML = renderCamCardMarkup(cam);
          node = tmp.firstElementChild;
          if (node) liveFeaturedCamNodes.set(key, node);
        }
        if (node) featWrap.appendChild(node);
      }
    }
  }
  subTabCams.forEach((c) => loadCamImage(c));
}

// =========================================================================
// TAB 2: CAMS
// =========================================================================
function renderCamsTab() {
  const root = document.getElementById('cams-root');
  if (!root) return;

  const allCams = getAllCams();
  const filters = [
    { id: 'all', label: `All (${allCams.length})` },
    { id: 'snoqualmie', label: 'Snoqualmie / I-90' },
    { id: 'stevens', label: 'Stevens / US-2' },
    { id: 'xc', label: 'Cross Country / I-90' },
  ];

  const groups = [
    {
      id: 'snoqualmie',
      title: 'Summit at Snoqualmie · Resort & I-90 Pass',
      cls: 'cam-group-snoqualmie',
      cams: allCams.filter((c) => c.spotId === 'snoqualmie'),
    },
    {
      id: 'stevens',
      title: 'Stevens Pass · Resort & US-2 Corridor',
      cls: 'cam-group-stevens',
      cams: allCams.filter((c) => c.spotId === 'stevens'),
    },
    {
      id: 'xc',
      title: 'Cross Country · Hyak, Crystal Springs & Cabin Creek',
      cls: 'cam-group-xc',
      cams: allCams.filter((c) => c.spotId === 'hyak' || c.spotId === 'cabin_creek' || c.spotId === 'crystal_springs'),
    },
  ].filter((g) => (state.camFilter === 'all' || state.camFilter === g.id) && g.cams.length > 0);

  const visibleCams = groups.flatMap((g) => g.cams);

  root.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Live Mountain &amp; Pass Webcams</h2>
          <p class="card-sub">Images cached up to 1h for instant load &amp; refreshed live · Stale badges turn red &gt; 5 min · Tap any cam for Lightbox</p>
        </div>
        <div class="chip-row">
          <button id="btn-cam-auto" class="chip-btn ${state.camAutoRefresh ? 'active' : ''}" type="button">
            Auto-refresh 2m: ${state.camAutoRefresh ? 'ON' : 'OFF'}
          </button>
          <button id="btn-cams-refresh" class="btn-primary" type="button">↻ Refresh All</button>
        </div>
      </div>

      <div class="chip-row" style="margin-bottom:14px">
        ${filters
          .map(
            (f) => `<button class="chip-btn ${state.camFilter === f.id ? 'active' : ''}" data-cam-filter="${esc(f.id)}" type="button">${esc(f.label)}</button>`
          )
          .join('')}
      </div>

      ${
        groups.length
          ? groups
              .map(
                (g) => `<section class="cam-group ${g.cls}">
                  <div class="cam-group-head">
                    <h3 class="cam-group-title"><span class="cam-group-dot" aria-hidden="true"></span>${esc(g.title)}</h3>
                    <span class="badge badge-info">${g.cams.length} cam${g.cams.length === 1 ? '' : 's'}</span>
                  </div>
                  <div class="cams-grid">
                    ${g.cams.map(renderCamCardMarkup).join('')}
                  </div>
                </section>`
              )
              .join('')
          : '<div class="empty-note">No cameras match this filter.</div>'
      }
    </div>
  `;

  visibleCams.forEach((c) => loadCamImage(c));
}

// =========================================================================
// TAB 3: HISTORY
// =========================================================================
function renderHistoryTab() {
  const root = document.getElementById('history-root');
  if (!root) return;

  const history = state.data.history;
  const fallbackWxStations = [
    { id: '672:WA:SNTL', spotId: 'snoqualmie', name: 'Snoqualmie Pass (Open-Meteo Past)', shortName: 'Snoqualmie', elevFt: 4010, color: '#7c3aed' },
    { id: '791:WA:SNTL', spotId: 'stevens', name: 'Stevens Pass (Open-Meteo Past)', shortName: 'Stevens Pass', elevFt: 3940, color: '#0284c7' },
    { id: '788:WA:SNTL', spotId: 'cabin_creek', name: 'Stampede / XC (Open-Meteo Past)', shortName: 'Stampede (XC)', elevFt: 3850, color: '#059669' },
  ];
  const rawBaseStations = history?.snotel?.length
    ? [...history.snotel]
    : history?.weatherHistory && Object.keys(history.weatherHistory).length
      ? fallbackWxStations
          .filter((m) => history.weatherHistory[m.spotId]?.points?.length)
          .map((m) => ({
            ...m,
            latest: history.weatherHistory[m.spotId].latest || null,
            points: history.weatherHistory[m.spotId].points || [],
          }))
      : [];
  const stationOrder = { snoqualmie: 0, stevens: 1, cabin_creek: 2 };
  const baseStations = rawBaseStations.sort(
    (a, b) => (stationOrder[a.spotId] ?? 9) - (stationOrder[b.spotId] ?? 9)
  );

  if (!baseStations.length) {
    root.innerHTML = '<div class="card"><div class="empty-note">Historical SNOTEL &amp; weather data unavailable.</div></div>';
    return;
  }

  // Merge SNOTEL depth/temp with Open-Meteo past hourly snow/rain/wind per station
  const mergedSeries = baseStations.map((st) => {
    const wx = history.weatherHistory?.[st.spotId] || null;
    const wxPoints = wx?.points || [];
    const combinedPoints = st.points.map((pt) => {
      const nearestWx = findClosestHistoryPoint(wxPoints, pt.ts, 40 * 60_000);
      return {
        ...pt,
        snowfallIn: pt.snowfallIn ?? nearestWx?.snowfallIn ?? 0,
        rainIn: pt.rainIn ?? nearestWx?.rainIn ?? 0,
        windMph: pt.windMph ?? nearestWx?.windMph ?? null,
        windGustMph: pt.windGustMph ?? nearestWx?.windGustMph ?? null,
      };
    });
    const points = combinedPoints.length ? combinedPoints : wxPoints;
    const cycle = analyzeRainFreezeCycle(points, state.nowMs, state.historyLookbackHours);
    return {
      ...st,
      wx,
      points,
      cycle,
    };
  });

  // Default focus to Snoqualmie first (index 0)
  if (!state.historyFocusStationId || !mergedSeries.some((s) => s.id === state.historyFocusStationId)) {
    state.historyFocusStationId = mergedSeries[0].id;
  }
  const focusSeries = mergedSeries.find((s) => s.id === state.historyFocusStationId) || mergedSeries[0];
  const enabledSeries = mergedSeries.filter(
    (s) => state.visibleHistoryStations.has(s.id) || s.id === focusSeries.id
  );
  const lookbacks = [
    { h: 24, label: '24h' },
    { h: 48, label: '48h' },
    { h: 72, label: '72h' },
    { h: 168, label: '7d' },
  ];

  const containerWidth = Math.max(
    336,
    Math.min(1120, Math.round((root.clientWidth || document.querySelector('.app-main')?.clientWidth || window.innerWidth) - 32))
  );
  const charts = renderHistoryCharts(enabledSeries, {
    lookbackHours: state.historyLookbackHours,
    selectedTs: state.selectedHistoryTs,
    focusStationId: focusSeries.id,
    focusCycle: focusSeries.cycle,
    unitSystem: state.unitSystem,
    nowMs: state.nowMs,
    containerWidth,
  });

  // Synchronized crosshair readout footer
  let snapStripHtml = '';
  const focusPtsInWin = focusSeries.points.filter(
    (p) => p.ts >= state.nowMs - state.historyLookbackHours * 3600_000 && p.ts <= state.nowMs + 3600_000
  );
  const activeTs = state.selectedHistoryTs ?? focusPtsInWin[focusPtsInWin.length - 1]?.ts ?? null;
  if (activeTs != null) {
    const pt = findClosestHistoryPoint(focusSeries.points, activeTs, 70 * 60_000);
    if (pt) {
      const pType = classifyPrecipHour({
        snowfallIn: pt.snowfallIn,
        rainIn: pt.rainIn,
        precipIn: pt.precipDeltaIn ?? pt.precipIn,
        tempF: pt.tempF,
      });
      const inRain = focusSeries.cycle.rainSpan && activeTs >= focusSeries.cycle.rainSpan[0] && activeTs <= focusSeries.cycle.rainSpan[1];
      const inCrust = focusSeries.cycle.crustSpan && activeTs >= focusSeries.cycle.crustSpan[0] && activeTs <= focusSeries.cycle.crustSpan[1];
      const phase = inRain
        ? 'Rain Pulse (Wet)'
        : inCrust
          ? 'Refreeze Crust Window'
          : pType === 'snow'
            ? 'Cold Snowfall'
            : 'Dry / Calm';
      const phaseCls = inRain ? 'orange' : inCrust ? 'red' : pType === 'snow' ? 'epic' : 'green';
      const timeLabel = fmtShortDateTime(new Date(activeTs).toISOString());
      snapStripHtml = `<div class="snap-strip">
        <div><strong>${state.selectedHistoryTs != null ? 'Crosshair' : 'Latest'}: ${esc(timeLabel)}</strong> · ${esc(focusSeries.shortName)}</div>
        <div class="snap-pills">
          <span class="badge badge-${phaseCls}">${esc(phase)}</span>
          ${pt.snowDepthIn != null ? `<span class="badge badge-info">Depth ${esc(fmtDepth(pt.snowDepthIn, state.unitSystem))}</span>` : ''}
          <span class="badge badge-${pt.tempF != null && pt.tempF > 32 ? 'orange' : 'epic'}">${esc(fmtTemp(pt.tempF, state.unitSystem))}</span>
          <span class="badge badge-${(pt.windGustMph || 0) >= 35 ? 'red' : 'green'}">Wind ${esc(fmtWind(pt.windMph, state.unitSystem))} (g ${esc(fmtWind(pt.windGustMph, state.unitSystem))})</span>
          ${state.selectedHistoryTs != null ? '<button class="icon-btn" type="button" id="clear-hist-inspect">Reset</button>' : ''}
        </div>
      </div>`;
    }
  }

  const diagBannerCls =
    focusSeries.cycle.state === 'clean'
      ? 'diag-banner clean'
      : focusSeries.cycle.buried
        ? 'diag-banner buried'
        : 'diag-banner';
  const lbLabel = lookbacks.find((l) => l.h === state.historyLookbackHours)?.label || `${state.historyLookbackHours}h`;

  const compactStName = (s) => (s.spotId === 'snoqualmie' ? 'Snoqualmie' : s.spotId === 'stevens' ? 'Stevens' : 'Stampede XC');

  root.innerHTML = `
    <div class="card">
      <div class="hist-header">
        <h2 class="card-title">${esc(lbLabel)} Alpine History</h2>
        <div class="hist-lookbacks" role="group" aria-label="History lookback window">
          ${lookbacks
            .map(
              (lb) => `<button class="chip-btn ${state.historyLookbackHours === lb.h ? 'active' : ''}" data-hist-lookback="${lb.h}" type="button">${lb.label}</button>`
            )
            .join('')}
        </div>
      </div>

      <!-- Compact 3-Column Station Switcher Strip (keeps charts above the fold) -->
      <div class="station-strip" role="tablist" aria-label="History stations">
        ${mergedSeries
          .map((s) => {
            const c = s.cycle;
            const isFocus = s.id === focusSeries.id;
            const depthTxt = fmtDepth(c.latestDepthIn ?? s.latest?.snowDepthIn, state.unitSystem);
            const tempTxt = fmtTemp(c.latestTempF ?? s.latest?.tempF, state.unitSystem);
            const stStatus = c.shortVerdict || c.verdict;
            return `<button type="button" class="st-pill ${isFocus ? 'active' : ''}" data-hist-focus="${esc(s.id)}" role="tab" aria-selected="${isFocus ? 'true' : 'false'}" title="${esc(s.shortName)} (${esc(fmtElev(s.elevFt, state.unitSystem))}): +${esc(fmtSnow(c.totalSnowIn, state.unitSystem))} snow, ${c.totalRainIn.toFixed(2)}&quot; rain">
              <span class="st-pill-name"><span class="st-dot" style="background:${esc(s.color)}"></span>${esc(compactStName(s))}</span>
              <span class="st-pill-metrics">${esc(depthTxt)} · ${esc(tempTxt)}</span>
              <span class="st-pill-status ${esc(c.verdictCls)}">${esc(stStatus)}</span>
            </button>`;
          })
          .join('')}
      </div>

      <!-- Compact Rain->Freeze Crust Summary -->
      <div class="${diagBannerCls}">
        <div><strong>${esc(focusSeries.shortName)}</strong> (${esc(fmtElev(focusSeries.elevFt, state.unitSystem))}): ${esc(focusSeries.cycle.diagnosis)}</div>
        <span class="small muted" style="white-space:nowrap">+${esc(fmtSnow(focusSeries.cycle.totalSnowIn, state.unitSystem))} snow · ${focusSeries.cycle.totalRainIn.toFixed(2)}" rain</span>
      </div>

      <!-- Legend -->
      <div class="legend-inline">
        <span class="lg-item"><span class="lg-swatch" style="background:#f97316"></span>Rain (&gt;32°F)</span>
        <span class="lg-item"><span class="lg-swatch" style="background:#a855f7"></span>Mix</span>
        <span class="lg-item"><span class="lg-swatch" style="background:#38bdf8"></span>Snow</span>
        <span class="lg-item"><span class="lg-swatch" style="background:var(--crust-zone);border:1px solid var(--red)"></span>Refreeze Crust</span>
        ${state.historyLookbackHours <= 96 ? '<span class="lg-item"><span class="lg-swatch" style="background:var(--night-band);border:1px solid var(--border)"></span>Night (6p–6a)</span>' : ''}
      </div>

      ${charts.unifiedSvg}
      ${snapStripHtml}
      <div class="small muted" style="margin-top:6px">Tap a station above to focus precip &amp; wind · tap anywhere on the timeline to scrub all 4 panels together.</div>
    </div>

    <!-- Original Telemetry Sources Directory -->
    <div class="card">
      <h3 class="card-title" style="margin-bottom:8px">Official Telemetry &amp; Weather Sources</h3>
      <div class="chip-row">
        <a class="btn-secondary" href="https://wcc.sc.egov.usda.gov/nwcc/site?sitenum=672" target="_blank" rel="noopener noreferrer">SNOTEL 672 Olallie ↗</a>
        <a class="btn-secondary" href="https://wcc.sc.egov.usda.gov/nwcc/site?sitenum=791" target="_blank" rel="noopener noreferrer">SNOTEL 791 Stevens ↗</a>
        <a class="btn-secondary" href="https://wcc.sc.egov.usda.gov/nwcc/site?sitenum=788" target="_blank" rel="noopener noreferrer">SNOTEL 788 Stampede ↗</a>
        <a class="btn-secondary" href="https://nwac.us/" target="_blank" rel="noopener noreferrer">NWAC Telemetry ↗</a>
        <a class="btn-secondary" href="${esc(SPOT_MAP.snoqualmie.links.googleWeather)}" target="_blank" rel="noopener noreferrer">Google Snoqualmie Weather ↗</a>
        <a class="btn-secondary" href="${esc(SPOT_MAP.stevens.links.googleWeather)}" target="_blank" rel="noopener noreferrer">Google Stevens Weather ↗</a>
      </div>
    </div>
  `;
}

// =========================================================================
// TAB 4: FORECAST (7-Day Decision Strip + Synchronized 3-Panel Meteogram)
// =========================================================================
function renderPlanTab() {
  const root = document.getElementById('plan-root');
  if (!root) return;

  const fcAll = state.data.forecastAll;
  if (!fcAll || !fcAll.bySpot) {
    root.innerHTML = '<div class="card"><div class="empty-note">7-day forecast data unavailable.</div></div>';
    return;
  }

  const plan = buildWeeklyPlan(fcAll.dailyBySpot, state.nowMs);
  const spot = SPOT_MAP[state.forecastSpotId] || SPOTS[0];
  const spotFc = fcAll.bySpot[spot.id] || Object.values(fcAll.bySpot)[0];
  const hours = spotFc?.hours || [];
  const dailyList = (spotFc?.daily || []).slice(0, 7);
  const windows = findForecastWindows(hours, spot.baseElevFt);
  const dailySpread = computeDailyModelSpread(hours, state.visibleModels);

  // Build OpenSnow-style 7-Day Decision Strip metadata
  const shortDisc = (pick) => {
    const primary = typeof pick === 'string' ? pick : pick?.primary || '';
    const secondary = typeof pick === 'object' ? pick?.secondary || '' : '';
    if (/Snowboard/i.test(primary)) return 'Board';
    if (/Alpine/i.test(primary)) return 'Ski';
    if (/Snowskate/i.test(primary)) {
      return /Snowboard/i.test(secondary) ? 'Skate / Board' : 'Skate / Ski';
    }
    if (/Classic/i.test(primary)) return 'Classic';
    if (/Skate XC/i.test(primary)) return 'Skate XC';
    return 'Hold';
  };

  let bestDayIdx = 0;
  let bestDayScore = -1;
  const dayCards = dailyList.map((d, idx) => {
    const p = getPacificParts(`${d.dateKey}T12:00:00-08:00`);
    const pass = evaluatePassAccess(spot.id, `${d.dateKey}T11:00:00-08:00`);
    const spread = dailySpread[d.dateKey] || {
      medianSnowIn: d.snowIn,
      minSnowIn: d.snowIn,
      maxSnowIn: d.snowIn,
      confidence: 'Med',
    };
    const pick = recommendDiscipline(
      {
        snow24In: d.snowIn,
        rain24In: d.rainIn,
        tempF: d.tempAvgF,
        windGustMph: d.maxWindGustMph,
        freezingLevelFt: d.avgFreezingFt,
        baseElevFt: spot.baseElevFt,
        hadRainThenFreeze: d.hadRainThenFreeze,
      },
      spot.type
    );
    const isRainDay = (d.rainIn || 0) >= 0.25 && (d.avgFreezingFt || 0) > spot.baseElevFt && d.rainIn * 5 > (d.snowIn || 0);
    let slot = 'ALL DAY';
    let slotCls = 'slot-dim';
    if (isRainDay) {
      slot = 'RAIN ⚠';
      slotCls = 'slot-warn';
    } else if (spot.type === 'xc') {
      slot = p.dow === 0 || p.dow === 6 ? 'XC ★' : 'XC';
      slotCls = p.dow === 0 || p.dow === 6 ? 'slot-star' : 'slot-dim';
    } else if (pass.status === 'blackout-no-night') {
      slot = 'NO PASS';
      slotCls = 'slot-warn';
    } else if (pass.status === 'night-only') {
      slot = '3pm+';
      slotCls = 'slot-night';
    } else if (p.dow === 1) {
      slot = 'MON ★';
      slotCls = 'slot-star';
    } else if (p.dow === 5) {
      slot = 'FRI ★';
      slotCls = 'slot-star';
    }

    const dayWindHrs = hours.filter((h) => h.dateKey === d.dateKey && h.windMph != null);
    const avgWindMph =
      d.avgWindMph != null
        ? d.avgWindMph
        : dayWindHrs.length
          ? Math.round((dayWindHrs.reduce((acc, h) => acc + Number(h.windMph), 0) / dayWindHrs.length) * 10) / 10
          : null;

    const slotBonus = spot.type === 'xc' ? (p.dow === 0 || p.dow === 6 ? 12 : 0) : p.dow === 1 ? 16 : p.dow === 5 ? 11 : pass.status === 'blackout-no-night' ? -60 : 0;
    const score = pick.score + slotBonus - (isRainDay ? 35 : 0);
    if (score > bestDayScore) {
      bestDayScore = score;
      bestDayIdx = idx;
    }

    const daySky = classifySkyCondition({
      cloudCoverPct: d.avgCloudCoverPct,
      snowfallIn: d.snowIn >= 1 ? 0.2 : 0,
      rainIn: d.rainIn >= 0.1 ? 0.05 : 0,
    });

    return {
      idx,
      d,
      avgWindMph,
      p,
      pass,
      spread,
      pick,
      isRainDay,
      slot,
      slotCls,
      daySky,
      shortDisc: shortDisc(pick),
    };
  });

  if (dayCards[bestDayIdx]) dayCards[bestDayIdx].isBest = true;
  const manualSelectedDayIdx =
    state.selectedForecastDayIdx != null && dayCards[state.selectedForecastDayIdx]
      ? state.selectedForecastDayIdx
      : null;
  const selectedDayIdx = manualSelectedDayIdx != null ? manualSelectedDayIdx : bestDayIdx;
  const selDay = dayCards[selectedDayIdx] || dayCards[0] || null;

  const containerWidth = Math.max(
    336,
    Math.min(1120, Math.round((root.clientWidth || document.querySelector('.app-main')?.clientWidth || window.innerWidth) - 32))
  );
  const chartSvg = renderForecastChart(hours, {
    visibleModels: state.visibleModels,
    showGhostModels: state.showForecastGhostModels,
    selectedIndex: state.selectedForecastIdx,
    selectedDayKey: selDay?.d.dateKey || null,
    windows,
    baseElevFt: spot.baseElevFt,
    summitElevFt: spot.summitElevFt,
    spotName: spot.shortName,
    unitSystem: state.unitSystem,
    containerWidth,
  });

  // Click-to-inspect per-model breakdown
  let inspectHtml = '';
  if (state.selectedForecastIdx != null && hours[state.selectedForecastIdx]) {
    const h = hours[state.selectedForecastIdx];
    const pass = evaluatePassAccess(spot.id, h.timeIso);
    inspectHtml = `<div class="inspect-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <strong>${esc(spot.shortName)} · ${esc(fmtShortDateTime(h.timeIso))}</strong>
        <div class="chip-row">
          ${spot.type !== 'xc' ? `<span class="badge badge-${esc(pass.severity)}">${esc(pass.badge)}</span>` : ''}
          <button class="icon-btn" type="button" id="clear-fc-inspect">Clear</button>
        </div>
      </div>
      <div class="small muted" style="margin-top:3px">
        Consensus: <strong>${esc(fmtSnow(h.snowfallIn, state.unitSystem))}/hr</strong> snow · Rain ${Number(h.rainIn || 0).toFixed(2)}" · Temp ${esc(fmtTemp(h.tempF, state.unitSystem))} · Freezing ${esc(fmtElev(h.freezingLevelFt, state.unitSystem))} · Wind ${esc(fmtWind(h.windMph, state.unitSystem))} (g ${esc(fmtWind(h.windGustMph, state.unitSystem))})
      </div>
      <div class="model-grid">
        ${FORECAST_MODELS.filter((m) => state.visibleModels.has(m.id))
          .map((m) => {
            const mv = h.models?.[m.id];
            return `<div class="model-cell">
              <strong style="color:${esc(m.color)}">${esc(m.label)}</strong>
              ${
                mv
                  ? `<div class="small">Snow: <strong>${esc(fmtSnow(mv.snowfallIn, state.unitSystem))}/hr</strong></div>
                     <div class="small muted">Freeze: ${esc(fmtElev(mv.freezingLevelFt, state.unitSystem))} · ${esc(fmtTemp(mv.tempF, state.unitSystem))}</div>
                     <div class="small muted">Wind: ${esc(fmtWind(mv.windMph, state.unitSystem))} (g ${esc(fmtWind(mv.windGustMph, state.unitSystem))})</div>`
                  : '<div class="small muted">Out of range (48h model)</div>'
              }
            </div>`;
          })
          .join('')}
      </div>
    </div>`;
  }

  const maxDailySnow = Math.max(8, ...dayCards.map((c) => Math.max(c.d.snowIn || 0, c.spread.maxSnowIn || 0)));
  const next24h = buildNext24hBreakdown(hours, state.nowMs);
  const fmtRainVal = (val) =>
    state.unitSystem === 'metric'
      ? `${Math.round((Number(val) || 0) * 25.4 * 10) / 10}mm`
      : `${Number(val || 0).toFixed(2)}"`;
  const fmtTempDeg = (tempF) => {
    if (tempF == null || !Number.isFinite(Number(tempF))) return '—';
    const n = Number(tempF);
    return state.unitSystem === 'metric' ? `${Math.round(((n - 32) * 5) / 9)}°` : `${Math.round(n)}°`;
  };
  const fmtHrClock = (iso, idx) => {
    const p = getPacificParts(iso);
    const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
    const ampm = p.hour < 12 ? 'a' : 'p';
    if (idx === 0) return 'Now';
    if (p.hour === 0) return `${p.weekday} 12a`;
    return `${h12}${ampm}`;
  };
  const hr24ScaleSnow = Math.max(0.8, next24h.maxSnowHr || 0);
  const hr24ScaleRain = Math.max(0.2, next24h.maxRainHr || 0);

  const matrixCols = hours.filter((_, i) => i % 6 === 0).slice(0, 16);
  const altRecs = (plan.ranked || [])
    .slice(1, 3)
    .map((r) => `${r.dayLabel} ${r.spotName} (${fmtSnow(r.snowIn, state.unitSystem)})`)
    .join(' · ');

  root.innerHTML = `
    <!-- Next 24h Hourly Snow, Rain, Mix & Sky Breakdown (Top of Forecast Tab) -->
    <div class="card" id="forecast-hourly-24h-card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Next 24h Hourly Breakdown — ${esc(spot.shortName)}</h2>
          <p class="card-sub">Hour-by-hour snow, rain, wintry mix, expected avg temp &amp; sky cover (${esc(fmtElev(spot.baseElevFt, state.unitSystem))}–${esc(fmtElev(spot.summitElevFt, state.unitSystem))})</p>
        </div>
        <div class="chip-row">
          ${SPOTS.map(
            (s) => `<button class="chip-btn ${s.id === spot.id ? 'active' : ''}" data-fc-spot="${esc(s.id)}" type="button">${esc(s.shortName)}</button>`
          ).join('')}
        </div>
      </div>

      <div class="hr24-summary">
        <div class="chip-row">
          <span class="badge badge-${next24h.totalSnowIn >= 3 ? 'epic' : next24h.totalSnowIn > 0 ? 'info' : 'neutral'}">24h Snow: ${esc(fmtSnow(next24h.totalSnowIn, state.unitSystem))}</span>
          <span class="badge badge-${next24h.rainSummary.willRain ? next24h.rainSummary.severity : 'green'}">${next24h.rainSummary.willRain ? `${esc(next24h.rainSummary.label)}: ${esc(fmtRainVal(next24h.totalRainIn))}` : '24h Rain: None'}</span>
          <span class="badge badge-${next24h.mixHours > 0 || (next24h.rainHours > 0 && next24h.snowHours > 0) ? 'yellow' : next24h.rainHours > 0 ? 'orange' : 'info'}">Mix: ${esc(next24h.mixSummary)}</span>
          ${next24h.avgTempF != null ? `<span class="badge badge-${next24h.maxTempF != null && next24h.maxTempF > 32 ? 'yellow' : 'info'}">Avg Temp: ${esc(fmtTemp(next24h.avgTempF, state.unitSystem))}</span>` : ''}
        </div>
        <div class="hr24-sky-legend" aria-label="Sky cover legend">
          <span>${renderSkyIconSvg('sunny', 14)} Sunny</span>
          <span>${renderSkyIconSvg('partly-cloudy', 14)} Partly Cloudy</span>
          <span>${renderSkyIconSvg('cloudy', 14)} Cloudy</span>
        </div>
      </div>

      <div class="hourly-24-strip" role="list" aria-label="Next 24 hours snow and rain breakdown">
        ${next24h.items
          .map((h, idx) => {
            const pType = h.precipType;
            const barPct =
              pType === 'snow'
                ? Math.min(100, Math.max(12, Math.round((h.snowfallIn / hr24ScaleSnow) * 100)))
                : pType === 'rain'
                  ? Math.min(100, Math.max(14, Math.round((h.rainIn / hr24ScaleRain) * 100)))
                  : pType === 'mix'
                    ? Math.min(100, Math.max(22, Math.round(Math.max(h.snowfallIn / hr24ScaleSnow, h.rainIn / hr24ScaleRain) * 100)))
                    : 0;
            let amtHtml = '<span class="hr24-amt muted">—</span>';
            let typeLbl = 'Dry';
            if (pType === 'snow') {
              amtHtml = `<span class="hr24-amt amt-snow">${esc(fmtSnow(h.snowfallIn, state.unitSystem))}</span>`;
              typeLbl = 'Snow';
            } else if (pType === 'rain') {
              amtHtml = `<span class="hr24-amt amt-rain">${esc(fmtRainVal(h.rainIn))}</span>`;
              typeLbl = 'Rain';
            } else if (pType === 'mix') {
              const sBit = h.snowfallIn > 0 ? fmtSnow(h.snowfallIn, state.unitSystem) : '';
              const rBit = h.rainIn > 0 ? fmtRainVal(h.rainIn) : '';
              const mixVal = [sBit, rBit].filter(Boolean).join('/');
              amtHtml = `<span class="hr24-amt amt-mix">${esc(mixVal || 'Mix')}</span>`;
              typeLbl = 'Mix';
            }
            const cloudTitle = `${h.sky.label}${h.cloudCoverPct != null ? ` (${h.cloudCoverPct}% clouds)` : ''}`;
            const tempCls = h.tempF != null && h.tempF > 32 ? 'warm' : 'cold';
            return `<div class="hr24-col hr24-${esc(pType)}" role="listitem" title="${esc(`${fmtHrClock(h.timeIso, idx)} · ${cloudTitle} · ${typeLbl} · ${fmtTemp(h.tempF, state.unitSystem)}`)}">
              <div class="hr24-time">${esc(fmtHrClock(h.timeIso, idx))}</div>
              <div class="hr24-sky" title="${esc(cloudTitle)}">${renderSkyIconSvg(h.sky.state, 19)}</div>
              <div class="hr24-bar-track">
                ${barPct > 0 ? `<div class="hr24-bar-fill fill-${esc(pType)}" style="height:${barPct}%"></div>` : ''}
              </div>
              ${amtHtml}
              <div class="hr24-type type-${esc(pType)}">${esc(typeLbl)}</div>
              <div class="hr24-temp ${tempCls}">${esc(fmtTemp(h.tempF, state.unitSystem))}</div>
            </div>`;
          })
          .join('')}
      </div>
    </div>

    <!-- 7-Day Best-Window Decision Strip -->
    <div class="card" id="forecast-strip-card">
      <div class="card-header">
        <div>
          <h2 class="card-title">7-Day Best-Window Strip — ${esc(spot.name)} (${esc(fmtElev(spot.baseElevFt, state.unitSystem))}–${esc(fmtElev(spot.summitElevFt, state.unitSystem))})</h2>
          <p class="card-sub">Daily snow bars + multi-model spread whiskers + ${state.unitSystem === 'metric' ? '0°C' : '32°F'} snow-level vs base check · tailored to Mon/Fri off days &amp; Weekend 3 PM+ nights</p>
        </div>
      </div>

      <div class="verdict-banner">
        <div>
          <div class="verdict-main">★ ${esc(plan.headline)}</div>
          ${altRecs ? `<div class="verdict-sub">Also strong: ${esc(altRecs)}</div>` : ''}
        </div>
        ${selDay ? `<span class="badge badge-${selDay.spread.confidence === 'High' ? 'green' : selDay.spread.confidence === 'Wide Spread' ? 'yellow' : 'info'}">${esc(selDay.spread.confidence === 'Wide Spread' ? 'Wide Spread' : `${selDay.spread.confidence} Confidence`)} · ${esc(selDay.p.weekday)}</span>` : ''}
      </div>

      <div class="day-strip">
        ${dayCards
          .map((c) => {
            const barPct = c.isRainDay
              ? Math.min(100, ((c.d.rainIn || 0) / 1.0) * 82)
              : Math.min(100, ((c.d.snowIn || 0) / maxDailySnow) * 100);
            const barColor = c.isRainDay
              ? 'var(--rain)'
              : (c.d.snowIn || 0) >= 8
                ? 'var(--pow-epic)'
                : (c.d.snowIn || 0) >= 4
                  ? 'var(--pow-deep)'
                  : 'var(--pow-light)';
            const frzFt = c.d.avgFreezingFt;
            const frzCls =
              frzFt == null
                ? 'frz-mix'
                : frzFt <= spot.baseElevFt - 350
                  ? 'frz-cold'
                  : frzFt <= spot.baseElevFt + 400
                    ? 'frz-mix'
                    : 'frz-rain';
            const frzLbl =
              frzFt == null
                ? '—'
                : state.unitSystem === 'metric'
                  ? `${Math.round(frzFt * 0.3048)}m`
                  : `${(frzFt / 1000).toFixed(1)}k`;
            const wBot = Math.min(100, (c.spread.minSnowIn / maxDailySnow) * 100);
            const wTop = Math.min(100, (c.spread.maxSnowIn / maxDailySnow) * 100);
            const whisker =
              !c.isRainDay && c.spread.modelCount >= 2 && c.spread.maxSnowIn - c.spread.minSnowIn >= 0.4
                ? `<div class="day-whisker" style="bottom:${wBot.toFixed(0)}%;height:${Math.max(4, wTop - wBot).toFixed(0)}%" title="Model spread ${fmtSnow(c.spread.minSnowIn, state.unitSystem)}–${fmtSnow(c.spread.maxSnowIn, state.unitSystem)}"></div>`
                : '';
            const amtLbl = c.isRainDay ? `${Number(c.d.rainIn || 0).toFixed(1)}"🌧` : fmtSnow(c.d.snowIn, state.unitSystem);
            const rangeLbl = c.isRainDay
              ? 'Rain spike'
              : c.spread.modelCount >= 2 && c.spread.maxSnowIn > c.spread.minSnowIn
                ? `${c.spread.minSnowIn}–${fmtSnow(c.spread.maxSnowIn, state.unitSystem)}`
                : fmtTemp(c.d.tempAvgF, state.unitSystem);
            const isManuallySelected = manualSelectedDayIdx != null && c.idx === manualSelectedDayIdx;
            return `<div class="day-col ${c.isBest ? 'best' : ''} ${c.isRainDay ? 'rain-day' : ''} ${isManuallySelected ? 'selected' : ''}" data-fc-day="${c.idx}" role="button" tabindex="0" aria-pressed="${isManuallySelected ? 'true' : 'false'}">
              <div class="day-hdr">
                <div class="day-dow">${esc(c.p.weekday)}</div>
                <div class="day-date">${c.p.month}/${c.p.day}</div>
              </div>
              <div class="day-sky" title="${esc(c.daySky.label)}">${renderSkyIconSvg(c.daySky.state, 16)}</div>
              <span class="day-slot ${c.slotCls}">${esc(c.slot)}</span>
              <div class="day-bar-wrap">
                <div class="day-amt" style="color:${c.isRainDay ? 'var(--orange)' : 'var(--text)'}">${esc(amtLbl)}</div>
                <div class="day-bar-track">
                  <div class="day-bar-fill" style="height:${Math.max(5, barPct).toFixed(0)}%;background:${barColor}"></div>
                  ${whisker}
                </div>
              </div>
              <div class="day-range-lbl">${esc(rangeLbl)}</div>
              <div class="day-temp" title="Max ${esc(fmtTemp(c.d.tempMaxF, state.unitSystem))} / Min ${esc(fmtTemp(c.d.tempMinF, state.unitSystem))}"><span class="t-hi ${c.d.tempMaxF != null && c.d.tempMaxF > 32 ? 'warm' : ''}">${esc(fmtTempDeg(c.d.tempMaxF))}</span><span class="t-sep">/</span><span class="t-lo">${esc(fmtTempDeg(c.d.tempMinF))}</span></div>
              <div class="frz-pill ${frzCls}" title="Avg freezing level ${esc(fmtElev(frzFt, state.unitSystem))} vs Base ${esc(fmtElev(spot.baseElevFt, state.unitSystem))}">${esc(frzLbl)}</div>
              <div class="day-disc">${esc(c.shortDisc)}</div>
            </div>`;
          })
          .join('')}
      </div>

      ${
        selDay
          ? `<div class="day-detail">
              <div>
                <strong>${esc(selDay.p.weekday)} ${selDay.p.month}/${selDay.p.day} · ${esc(formatDisciplineLabel(selDay.pick))} · ${esc(selDay.pick.verdict)}</strong> — ${esc(selDay.pick.reason)}
              </div>
              <div class="chip-row">
                <span class="badge badge-epic">${selDay.isRainDay ? `${Number(selDay.d.rainIn || 0).toFixed(2)}" rain` : `${esc(fmtSnow(selDay.d.snowIn, state.unitSystem))}${selDay.spread.modelCount >= 2 && selDay.spread.maxSnowIn > selDay.spread.minSnowIn ? ` (${selDay.spread.minSnowIn}–${fmtSnow(selDay.spread.maxSnowIn, state.unitSystem)})` : ''}`}</span>
                <span class="badge badge-${selDay.d.tempMaxF != null && selDay.d.tempMaxF > 32 ? 'yellow' : 'info'}">Max ${esc(fmtTemp(selDay.d.tempMaxF, state.unitSystem))} · Min ${esc(fmtTemp(selDay.d.tempMinF, state.unitSystem))}</span>
                <span class="badge badge-${selDay.d.avgFreezingFt != null && selDay.d.avgFreezingFt > spot.baseElevFt ? 'red' : 'green'}">${state.unitSystem === 'metric' ? '0°C' : '32°F'} @ ${esc(fmtElev(selDay.d.avgFreezingFt, state.unitSystem))}</span>
                <span class="badge badge-${(selDay.avgWindMph || 0) >= 25 ? 'yellow' : 'info'}">Avg Wind ${esc(fmtWind(selDay.avgWindMph, state.unitSystem))}</span>
                <span class="badge badge-${(selDay.d.maxWindGustMph || 0) >= 35 ? 'orange' : 'info'}">Gusts ${esc(fmtWind(selDay.d.maxWindGustMph, state.unitSystem))}</span>
                ${spot.type !== 'xc' ? `<span class="badge badge-${esc(selDay.pass.severity)}">${esc(selDay.pass.badge)}</span>` : ''}
              </div>
            </div>`
          : ''
      }
    </div>

    <!-- Synchronized 3-Panel Ensemble Ribbon, Elevation Band & Wind Gust Profile -->
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Synchronized 7-Day Ensemble Ribbon &amp; Freezing-Level Profile</h2>
          <p class="card-sub">Snowfall uncertainty (top) · ${state.unitSystem === 'metric' ? '0°C' : '32°F'} freezing altitude vs ${esc(spot.shortName)} base–summit band (middle) · ridge avg wind &amp; gusts (bottom) · tap to inspect</p>
        </div>
        <button id="btn-fc-ghost-models" class="chip-btn ${state.showForecastGhostModels ? 'active' : ''}" type="button">
          ${state.showForecastGhostModels ? 'Models: Ribbon + 4' : 'Models: Ribbon'}
        </button>
      </div>

      <div class="legend-inline">
        <span class="lg-item"><span class="lg-line" style="background:var(--accent)"></span>Consensus / Avg Wind</span>
        <span class="lg-item"><span class="lg-swatch" style="background:var(--ribbon);border:1px solid var(--ribbon-stroke)"></span>Min–Max Model Spread</span>
        <span class="lg-item"><span class="lg-line" style="background:var(--purple)"></span>Wind Gusts</span>
        <span class="lg-item"><span class="lg-swatch" style="background:var(--rain);opacity:0.75"></span>Rain / Freeze Above Base</span>
        <span class="lg-item"><span class="lg-swatch" style="background:var(--terrain-band);border:1px solid var(--muted)"></span>${esc(spot.shortName)} Elevation (${esc(fmtElev(spot.baseElevFt, state.unitSystem))}–${esc(fmtElev(spot.summitElevFt, state.unitSystem))})</span>
      </div>

      ${
        state.showForecastGhostModels
          ? `<div class="chart-legend">
              ${FORECAST_MODELS.map(
                (m) => `<label class="legend-item">
                  <input type="checkbox" data-fc-model="${esc(m.id)}" ${state.visibleModels.has(m.id) ? 'checked' : ''} />
                  <span class="legend-dot" style="background:${esc(m.color)}"></span>
                  <span>${esc(m.label)}</span>
                </label>`
              ).join('')}
              ${state.visibleModels.size < FORECAST_MODELS.length ? '<button class="icon-btn" type="button" id="fc-show-all">Show all</button>' : ''}
            </div>`
          : ''
      }

      ${chartSvg}
      ${inspectHtml}

      <!-- Rated Storm Windows -->
      ${
        windows.length
          ? `<div style="margin-top:12px">
              <div class="small muted" style="font-weight:700;margin-bottom:6px">Detected Storm / Powder Windows (click chips above to jump)</div>
              <div class="grid-2">
                ${windows
                  .map(
                    (w, i) => `<div id="window-card-${i + 1}" class="window-card">
                      <div style="display:flex;justify-content:space-between;align-items:center">
                        <strong>${esc(w.id)} · ${esc(fmtSnow(w.totalSnowIn, state.unitSystem))} Total Snow</strong>
                        <span class="badge badge-${esc(w.tier)}">${w.tier === 'epic' ? 'Deep Storm' : w.tier === 'great' ? 'Powder Window' : 'Refresh'}</span>
                      </div>
                      <div class="small muted">${esc(fmtShortDateTime(w.startIso))} → ${esc(fmtShortDateTime(w.endIso))}</div>
                      <div class="small" style="margin-top:3px">Min temp ${esc(fmtTemp(w.minTempF, state.unitSystem))} · Avg wind ${esc(fmtWind(w.avgWindMph, state.unitSystem))} · Peak gusts ${esc(fmtWind(w.maxWindMph, state.unitSystem))}</div>
                    </div>`
                  )
                  .join('')}
              </div>
            </div>`
          : ''
      }
    </div>

    <!-- 7-Day Daily Pass & Snow Table -->
    <div class="card">
      <h3 class="card-title" style="margin-bottom:8px">7-Day Daily Summary${spot.type !== 'xc' ? ' &amp; Pass Check' : ''} (${esc(spot.shortName)})</h3>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th class="sticky-col">Day</th>
              <th>Snow</th>
              <th>Rain</th>
              <th>Temp</th>
              <th>Freezing Lvl</th>
              <th>Wind (Avg / Gust)</th>
              ${spot.type !== 'xc' ? '<th>Pass Status</th>' : ''}
              <th>Top Pick</th>
            </tr>
          </thead>
          <tbody>
            ${(spotFc?.daily || [])
              .map((d) => {
                const p = getPacificParts(`${d.dateKey}T12:00:00-08:00`);
                const pass = evaluatePassAccess(spot.id, `${d.dateKey}T11:00:00-08:00`);
                const dayWindHrs = hours.filter((h) => h.dateKey === d.dateKey && h.windMph != null);
                const dAvgWind =
                  d.avgWindMph != null
                    ? d.avgWindMph
                    : dayWindHrs.length
                      ? Math.round((dayWindHrs.reduce((acc, h) => acc + Number(h.windMph), 0) / dayWindHrs.length) * 10) / 10
                      : null;
                const pick = recommendDiscipline(
                  {
                    snow24In: d.snowIn,
                    rain24In: d.rainIn,
                    tempF: d.tempAvgF,
                    windGustMph: d.maxWindGustMph,
                    freezingLevelFt: d.avgFreezingFt,
                    baseElevFt: spot.baseElevFt,
                    hadRainThenFreeze: d.hadRainThenFreeze,
                  },
                  spot.type
                );
                return `<tr>
                  <td class="sticky-col">${esc(p.weekday)} ${p.month}/${p.day}</td>
                  <td><strong>${esc(fmtSnow(d.snowIn, state.unitSystem))}</strong></td>
                  <td>${d.rainIn >= 0.05 ? `<span class="badge badge-orange">${d.rainIn.toFixed(2)}"</span>` : '0"'}</td>
                  <td>${esc(fmtTemp(d.tempMinF, state.unitSystem))} / ${esc(fmtTemp(d.tempMaxF, state.unitSystem))}</td>
                  <td>${esc(fmtElev(d.avgFreezingFt, state.unitSystem))}</td>
                  <td>${esc(fmtWind(dAvgWind, state.unitSystem))} / ${esc(fmtWind(d.maxWindGustMph, state.unitSystem))}</td>
                  ${spot.type !== 'xc' ? `<td><span class="badge badge-${esc(pass.severity)}">${esc(pass.badge)}</span></td>` : ''}
                  <td><span class="badge badge-${esc(pick.tier)}">${esc(formatDisciplineLabel(pick))}</span></td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </div>

    <!-- 6-Hour Model Matrix -->
    <div class="card">
      <h3 class="card-title" style="margin-bottom:8px">Model Matrix (Next 4 Days · 6h Steps)</h3>
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th class="sticky-col">Model</th>
              ${matrixCols.map((h) => `<th>${esc(fmtShortDateTime(h.timeIso).replace(/,\s*/, ' '))}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${FORECAST_MODELS.filter((m) => state.visibleModels.has(m.id))
              .map(
                (m) => `<tr>
                  <td class="sticky-col" style="color:${esc(m.color)}">${esc(m.label)}</td>
                  ${matrixCols
                    .map((h) => {
                      const mv = h.models?.[m.id];
                      if (!mv) return '<td class="muted">—</td>';
                      const heavy = (mv.snowfallIn || 0) >= 0.4;
                      const rain = (mv.rainIn || 0) >= 0.05;
                      const bg = rain ? 'var(--orange-bg)' : heavy ? 'var(--accent-soft)' : 'transparent';
                      return `<td style="background:${bg}">${esc(fmtSnow(mv.snowfallIn, state.unitSystem))}<br><span class="muted">${esc(fmtTemp(mv.tempF, state.unitSystem))}</span></td>`;
                    })
                    .join('')}
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// =========================================================================
// TAB 5: DRIVE
// =========================================================================
function renderDriveTab() {
  const root = document.getElementById('drive-root');
  if (!root) return;

  const drive = state.data.drive;
  if (!drive) {
    root.innerHTML = '<div class="card"><div class="empty-note">Drive &amp; WSDOT pass data unavailable.</div></div>';
    return;
  }

  const dest = SPOT_MAP[state.driveDestId] || SPOTS[0];
  const destRoute = drive.routes?.[dest.id] || null;
  const passReport = dest.corridor === 'US-2' ? drive.passes?.stevens : drive.passes?.snoqualmie;
  const alertsMap = getActiveAlertsMap();
  const nwsAlerts = dest.corridor === 'US-2' ? alertsMap.stevens : alertsMap.snoqualmie;
  const corridorRoadAlerts = (drive.roadAlerts || []).filter((a) =>
    dest.corridor === 'US-2' ? /US\s*2|I-?405|SR\s*522/i.test(a.road) : /I-?90|I-?405|SR\s*520/i.test(a.road)
  );

  const stevensAlerts = (drive.roadAlerts || []).filter((a) => /^US\s*2$/i.test(a.road));
  const snoqAlerts = (drive.roadAlerts || []).filter((a) => /^I-?90$/i.test(a.road));
  const stevensStatus = evaluateDriveStatus(drive.passes?.stevens, stevensAlerts, alertsMap.stevens);
  const snoqStatus = evaluateDriveStatus(drive.passes?.snoqualmie, snoqAlerts, alertsMap.snoqualmie);

  const todayKey = toPacificDateKey(state.nowMs);
  const dow = getPacificParts(state.nowMs).dow;
  const isWeekend = dow === 0 || dow === 6;
  const destHours = state.data.forecastAll?.bySpot?.[dest.id]?.hours || [];
  const travelHazards = evaluateTravelWindowHazards(destHours, todayKey, isWeekend);
  const altHazards = evaluateTravelWindowHazards(destHours, todayKey, !isWeekend);

  const passCams = (drive.cams || []).filter((c) =>
    dest.corridor === 'US-2' ? c.corridor === 'US-2' : c.corridor === 'I-90'
  );

  const riskBadge = (risk) => (risk === 'high' ? 'red' : risk === 'moderate' ? 'yellow' : 'green');

  const destEta = classifyDriveEta(destRoute, dest.baselineDriveMin);

  root.innerHTML = `
    <!-- Kirkland Live Drive Times -->
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Drive from Kirkland, WA</h2>
          <p class="card-sub">Live corridor ETAs, active WSDOT road &amp; chain restrictions, and pass weather</p>
        </div>
        <span class="badge ${drive.liveTrafficEnabled ? 'badge-green' : 'badge-neutral'}">
          ${esc(drive.trafficProvider || (drive.liveTrafficEnabled ? 'Live Traffic Active' : 'Baseline ETA + 1-Tap Maps'))}
        </span>
      </div>

      <div class="legend-inline" style="margin-bottom:10px" aria-label="Drive time traffic color legend">
        <span class="lg-item"><span class="eta-dot" style="background:var(--green)"></span>Normal</span>
        <span class="lg-item"><span class="eta-dot" style="background:var(--yellow)"></span>Slower than usual</span>
        <span class="lg-item"><span class="eta-dot" style="background:var(--red)"></span>Much slower</span>
        <span class="lg-item"><span class="eta-dot" style="background:var(--muted)"></span>No traffic data</span>
      </div>

      <div class="overview-grid" style="margin-bottom:12px">
        ${SPOTS.map((s) => {
          const r = drive.routes?.[s.id];
          const pStatus = s.corridor === 'US-2' ? stevensStatus : snoqStatus;
          const eta = classifyDriveEta(r, s.baselineDriveMin);
          return `<article class="spot-tile ${s.id === dest.id ? 'selected' : ''}" data-drive-dest="${esc(s.id)}" tabindex="0" role="button">
            <div class="spot-tile-top">
              <div>
                <div class="spot-name">${esc(s.shortName)}</div>
                <div class="spot-meta">${esc(s.corridor)} · ${r?.distanceMi ?? s.baselineDistMi} mi</div>
              </div>
              <span class="eta-pill ${esc(eta.etaCls)}" title="${esc(eta.title)}">${r?.durationMin ?? s.baselineDriveMin}m</span>
            </div>
            <div class="chip-row" style="margin-top:6px">
              ${
                eta.tier === 'nodata'
                  ? `<span class="badge badge-neutral">No traffic data</span>`
                  : eta.delayMin > 3
                    ? `<span class="badge badge-${esc(eta.badgeCls)}">+${eta.delayMin}m traffic</span>`
                    : ''
              }
              <span class="badge badge-${esc(pStatus.level)}">${esc(pStatus.badge)}</span>
            </div>
          </article>`;
        }).join('')}
      </div>

      <!-- Live Embedded Google Maps Directions (zoom-adjusted for mobile vs desktop; omitted in offline ?demo=1) -->
      ${
        !isDemo
          ? (() => {
              const orig = drive.origin || ORIGIN_KIRKLAND;
              const isNarrow = window.innerWidth < 720;
              const zoom = isNarrow ? 8 : 9;
              const embedSrc = `https://maps.google.com/maps?saddr=${encodeURIComponent(`${orig.lat},${orig.lon}`)}&daddr=${encodeURIComponent(`${dest.lat},${dest.lon}`)}&hl=en&z=${zoom}&output=embed`;
              return `<div class="drive-map-toolbar">
                <span class="small muted">Live Google Maps route to <strong>${esc(dest.shortName)}</strong> · tap any destination above or pin below to switch</span>
              </div>
              <div class="drive-gmap-wrap">
                <iframe
                  class="drive-gmap-frame"
                  src="${esc(embedSrc)}"
                  title="Google Maps live route from Kirkland, WA to ${esc(dest.name)}"
                  loading="lazy"
                  referrerpolicy="no-referrer-when-downgrade"
                  allowfullscreen
                ></iframe>
              </div>`;
            })()
          : ''
      }

      <div class="chip-row" style="margin-top:10px;justify-content:space-between">
        <div class="small muted" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <span>Selected: <strong>${esc(dest.name)}</strong></span>
          <span class="eta-pill eta-sm ${esc(destEta.etaCls)}" title="${esc(destEta.title)}">${destRoute?.durationMin ?? dest.baselineDriveMin} min · ${esc(destEta.label)}</span>
          <span>(${destRoute?.distanceMi ?? dest.baselineDistMi} mi · ${esc(destRoute?.source || '')})</span>
        </div>
        <div class="chip-row">
          ${
            destRoute?.googleMapsUrl
              ? `<a class="btn-primary" href="${esc(destRoute.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">Open Live Traffic in Google Maps ↗</a>`
              : ''
          }
          <a class="btn-secondary" href="${esc(dest.links.wsdot)}" target="_blank" rel="noopener noreferrer">WSDOT Pass Page ↗</a>
        </div>
      </div>

      <!-- Always-visible All 5 Corridors Overview Map (below the live Google Map) -->
      <div class="drive-corridor-sub">
        <div class="small muted" style="font-weight:700;margin-bottom:6px">All 5 Corridors Overview · tap any pin to switch</div>
        ${renderDriveRouteMap(drive.routes || {}, dest.id)}
      </div>
    </div>

    <!-- Outbound & Return Storm Warnings for Typical Drive Windows -->
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Outbound &amp; Return Travel Weather (${esc(dest.shortName)})</h2>
          <p class="card-sub">Checks your typical 2–4h session departure &amp; return windows for heavy snow, wind, or freezing rain</p>
        </div>
      </div>
      <div class="grid-2">
        <div class="pass-box">
          <strong>${isWeekend ? 'Weekend / Night Window' : 'Weekday Window'} (${esc(travelHazards.windowLabel)})</strong>
          <div style="margin-top:6px;display:flex;justify-content:space-between;gap:8px">
            <span class="small">Outbound:</span>
            <span class="badge badge-${riskBadge(travelHazards.outbound.risk)}">${esc(travelHazards.outbound.label)}</span>
          </div>
          <div style="margin-top:5px;display:flex;justify-content:space-between;gap:8px">
            <span class="small">Return (+2–4h):</span>
            <span class="badge badge-${riskBadge(travelHazards.returnTrip.risk)}">${esc(travelHazards.returnTrip.label)}</span>
          </div>
        </div>
        <div class="pass-box">
          <strong>${isWeekend ? 'Alternate Weekday Window' : 'Evening / Night Window'} (${esc(altHazards.windowLabel)})</strong>
          <div style="margin-top:6px;display:flex;justify-content:space-between;gap:8px">
            <span class="small">Outbound:</span>
            <span class="badge badge-${riskBadge(altHazards.outbound.risk)}">${esc(altHazards.outbound.label)}</span>
          </div>
          <div style="margin-top:5px;display:flex;justify-content:space-between;gap:8px">
            <span class="small">Return (+2–4h):</span>
            <span class="badge badge-${riskBadge(altHazards.returnTrip.risk)}">${esc(altHazards.returnTrip.label)}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- WSDOT Mountain Pass Conditions (I-90 & US-2 Side-by-Side) -->
    <div class="grid-2">
      ${[
        { key: 'snoqualmie', title: 'I-90 Snoqualmie Pass (3,022 ft)', rep: drive.passes?.snoqualmie, status: snoqStatus },
        { key: 'stevens', title: 'US-2 Stevens Pass (4,061 ft)', rep: drive.passes?.stevens, status: stevensStatus },
      ]
        .map(
          ({ title, rep, status }) => `<div class="card">
            <div class="card-header">
              <h3 class="card-title">${esc(title)}</h3>
              <span class="badge badge-${esc(status.level)}">${esc(status.badge)}</span>
            </div>
            ${
              status.hasRestriction && status.restrictionNote
                ? `<div class="pass-box ${status.level === 'red' ? 'danger' : status.level === 'orange' || status.level === 'yellow' ? 'warn' : ''}" style="margin-bottom:8px">
                    <strong>Active Restriction:</strong> ${esc(status.restrictionNote)}
                  </div>`
                : ''
            }
            ${
              rep
                ? `<div class="small"><strong>Roadway:</strong> ${esc(rep.roadCondition || '—')}</div>
                   <div class="small"><strong>Weather:</strong> ${esc(rep.weather || '—')}</div>
                   <div class="small" style="margin-top:4px"><strong>Eastbound:</strong> ${esc(rep.eastbound || 'None')}</div>
                   <div class="small"><strong>Westbound:</strong> ${esc(rep.westbound || 'None')}</div>`
                : '<div class="small muted">WSDOT pass details unavailable.</div>'
            }
            ${
              title.startsWith('I-90') && drive.wsdotTravelTimes?.i90PassEb
                ? (() => {
                    const eb = drive.wsdotTravelTimes.i90PassEb;
                    const wb = drive.wsdotTravelTimes.i90PassWb;
                    const sensorCls = (s) => {
                      const d = s.delayMin || 0;
                      const pct = s.averageMin > 0 ? d / s.averageMin : 0;
                      return d >= 18 || pct >= 0.35 ? 'eta-much-slower' : d >= 6 || pct >= 0.12 ? 'eta-slower' : 'eta-normal';
                    };
                    return `<div class="pass-box" style="margin-top:8px" data-wsdot-sensors="i90">
                      <div class="small" style="font-weight:700;margin-bottom:4px">WSDOT Real-Time Pass Sensors (I-90)</div>
                      <div class="small" style="display:flex;justify-content:space-between;gap:6px;align-items:center;flex-wrap:wrap">
                        <span>North Bend → Ellensburg (EB):</span>
                        <span class="eta-pill eta-sm ${sensorCls(eb)}">${eb.currentMin}m · avg ${eb.averageMin}m${eb.delayMin > 0 ? ` (+${eb.delayMin}m)` : ''}</span>
                      </div>
                      ${
                        wb
                          ? `<div class="small" style="display:flex;justify-content:space-between;gap:6px;align-items:center;flex-wrap:wrap;margin-top:4px">
                              <span>Ellensburg → North Bend (WB):</span>
                              <span class="eta-pill eta-sm ${sensorCls(wb)}">${wb.currentMin}m · avg ${wb.averageMin}m${wb.delayMin > 0 ? ` (+${wb.delayMin}m)` : ''}</span>
                            </div>`
                          : ''
                      }
                    </div>`;
                  })()
                : ''
            }
          </div>`
        )
        .join('')}
    </div>

    <!-- Active WSDOT Road & NWS Alerts -->
    <div class="card">
      <div class="card-header" style="margin-bottom:8px">
        <h3 class="card-title">Corridor Alerts &amp; Incidents (${esc(dest.corridor)})</h3>
        ${
          state.data.alerts?.fetchedAtIso
            ? `<span class="small muted">NWS checked ${esc(fmtAgeText(Date.parse(state.data.alerts.fetchedAtIso), state.nowMs))} (4h cache)</span>`
            : ''
        }
      </div>
      ${
        corridorRoadAlerts.length || nwsAlerts?.length
          ? [
              ...(nwsAlerts || []).map((a) => {
                const issuedIso = a.sent || a.onset || null;
                const issuedMs = issuedIso ? Date.parse(issuedIso) : NaN;
                const ageTxt = Number.isFinite(issuedMs)
                  ? `Issued ${fmtAgeText(issuedMs, state.nowMs)} (${fmtShortDateTime(issuedIso)})`
                  : 'Active alert';
                const endsTxt = a.ends ? ` · Until ${fmtShortDateTime(a.ends)}` : '';
                return `<div class="issue-item high">
                  <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:baseline">
                    <strong>NWS ${esc(a.event)}</strong>
                    <span class="small muted">${esc(ageTxt)}${esc(endsTxt)}</span>
                  </div>
                  <div class="small" style="margin-top:2px">${esc(a.headline)}</div>
                </div>`;
              }),
              ...corridorRoadAlerts.map((a) => {
                const updMs = a.updatedIso ? Date.parse(a.updatedIso) : NaN;
                const ageTxt = Number.isFinite(updMs)
                  ? `Updated ${fmtAgeText(updMs, state.nowMs)} (${fmtShortDateTime(a.updatedIso)})`
                  : 'Timestamp unavailable';
                return `<div class="issue-item ${a.roadClosedFlag ? 'high' : 'medium'}">
                  <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:baseline">
                    <strong>${esc(a.road)} ${esc(a.direction)} · ${esc(a.category)}</strong>
                    <span class="small muted">${esc(ageTxt)}</span>
                  </div>
                  <div class="small" style="margin-top:2px">${esc(a.headline)}</div>
                </div>`;
              }),
            ].join('')
          : '<div class="empty-note">No active road closures or major incidents reported on this corridor.</div>'
      }
    </div>

    <!-- Highway Pass Cams -->
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">${esc(dest.corridor)} Highway Pass Cams</h3>
        <button class="btn-secondary" type="button" data-jump-tab="cams">All Cams →</button>
      </div>
      <div class="cams-grid">
        ${passCams.length ? passCams.slice(0, 6).map(renderCamCardMarkup).join('') : '<div class="empty-note">No highway cams loaded for this corridor.</div>'}
      </div>
    </div>
  `;

  passCams.slice(0, 6).forEach((c) => loadCamImage(c));
}

// =========================================================================
// LIGHTBOX
// =========================================================================
function openLightbox(camId) {
  const all = getAllCams();
  const cam = all.find((c) => c.id === camId);
  if (!cam) return;
  state.lightboxCamId = cam.id;
  const lb = document.getElementById('cam-lightbox');
  const media = document.getElementById('lightbox-media');
  const title = document.getElementById('lightbox-title');
  const meta = document.getElementById('lightbox-meta');
  const src = document.getElementById('lb-source');

  title.textContent = cam.title;
  src.href = cam.sourceUrl || '#';

  if (cam.kind === 'embed') {
    media.innerHTML = `<iframe src="${esc(cam.embedUrl)}" title="${esc(cam.title)}" allowfullscreen></iframe>`;
    meta.textContent = 'Live Video Stream';
  } else {
    loadCamImage(cam);
    const entry = camImageCache.get(cam.id);
    media.innerHTML = `<img data-cam-img="${esc(cam.id)}" src="${esc(entry?.currentSrc || '')}" alt="${esc(cam.title)}" />`;
    meta.textContent = entry?.fetchedAtMs
      ? `Fetched ${fmtClock(entry.fetchedAtMs)} (${fmtAgeText(entry.fetchedAtMs)})`
      : 'Loading…';
  }

  lb.classList.add('open');
}

function closeLightbox() {
  state.lightboxCamId = null;
  document.getElementById('cam-lightbox')?.classList.remove('open');
  const media = document.getElementById('lightbox-media');
  if (media) media.innerHTML = '';
}

function stepLightbox(dir) {
  const all = getAllCams();
  if (!all.length || !state.lightboxCamId) return;
  const idx = all.findIndex((c) => c.id === state.lightboxCamId);
  const next = all[(idx + dir + all.length) % all.length];
  if (next) openLightbox(next.id);
}

// =========================================================================
// RENDER ORCHESTRATION & DATA FETCHING
// =========================================================================
function applyThemeAndUnits() {
  document.documentElement.setAttribute('data-theme', state.theme);
  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) themeBtn.textContent = state.theme === 'dark' ? 'Daylight' : 'Dusk';

  document.querySelectorAll('.unit-toggle button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.unit === state.unitSystem);
  });
}

function setActiveTab(tabId) {
  state.tab = tabId;
  document.querySelectorAll('.tab-panel').forEach((el) => {
    el.classList.toggle('active', el.id === `tab-${tabId}`);
  });
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  });
  renderCurrentTab();
}

function renderCurrentTab() {
  if (state.tab === 'now') renderNowTab();
  else if (state.tab === 'cams') renderCamsTab();
  else if (state.tab === 'history') renderHistoryTab();
  else if (state.tab === 'plan') renderPlanTab();
  else if (state.tab === 'drive') renderDriveTab();
}

function renderAllTabs() {
  renderNowTab();
  renderCamsTab();
  renderHistoryTab();
  renderPlanTab();
  renderDriveTab();
}

function renderDemoBanner(scenarios = []) {
  const banner = document.getElementById('demo-banner');
  const wrap = document.getElementById('demo-scenario-chips');
  if (!banner || !wrap) return;
  if (!isDemo) {
    banner.hidden = true;
    return;
  }
  banner.hidden = false;
  wrap.innerHTML = scenarios
    .map(
      (sc) => `<button class="chip-btn ${state.demoScenario === sc.id ? 'active' : ''}" data-demo-scenario="${esc(sc.id)}" type="button">${esc(sc.label)}</button>`
    )
    .join('');
}

function saveClientCache() {
  if (isDemo) return;
  try {
    localStorage.setItem(
      CACHE_STORAGE_KEY,
      JSON.stringify({
        version: CLIENT_CACHE_VERSION,
        savedAtMs: Date.now(),
        data: state.data,
      })
    );
  } catch {}
}

function saveAlertsCache(payload) {
  if (isDemo || !payload?.alerts) return;
  try {
    localStorage.setItem(
      ALERTS_STORAGE_KEY,
      JSON.stringify({
        version: CLIENT_CACHE_VERSION,
        savedAtMs: Date.now(),
        data: payload,
      })
    );
  } catch {}
}

function hydrateFromClientCache() {
  if (isDemo) return false;
  let hydrated = false;

  // 1) Independently hydrate 4-hour cached NWS weather alerts for instant 0ms display
  try {
    const rawAlerts = localStorage.getItem(ALERTS_STORAGE_KEY);
    const aRes = readValidAlertsCache(rawAlerts, Date.now());
    if (aRes.valid) {
      state.data.alerts = aRes.data;
      hydrated = true;
    } else if (aRes.expired) {
      localStorage.removeItem(ALERTS_STORAGE_KEY);
    }
  } catch {}

  // 2) Hydrate 30-minute SWR telemetry cache
  let raw = null;
  try {
    raw = localStorage.getItem(CACHE_STORAGE_KEY);
  } catch {
    if (hydrated) renderCurrentTab();
    return hydrated;
  }
  const res = readValidClientCache(raw, Date.now());
  if (!res.valid) {
    if (res.expired) {
      try {
        localStorage.removeItem(CACHE_STORAGE_KEY);
      } catch {}
    }
    if (hydrated) renderCurrentTab();
    return hydrated;
  }
  state.data = { ...state.data, ...res.data, alerts: state.data.alerts || res.data.alerts || null };
  state.cacheStatusText = `Cached (${res.ageMin < 1 ? '<1m' : `${res.ageMin}m`} ago) · Updating…`;
  renderCurrentTab();
  return true;
}

async function fetchJsonSafe(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function shouldRenderForEndpoint(key) {
  if (state.tab === 'now') return true;
  if (state.tab === 'cams') return key === 'resorts' || key === 'drive';
  if (state.tab === 'history') return key === 'history';
  if (state.tab === 'plan') return key === 'forecastAll';
  if (state.tab === 'drive') return key === 'drive' || key === 'resorts' || key === 'alerts' || key === 'forecastAll';
  return false;
}

async function loadAllData({ forceAlerts = false } = {}) {
  state.camCacheBust = Date.now();
  if (isDemo) {
    const mod = await getDemoModule();
    const bundle = mod.getDemoBundle(state.demoScenario);
    state.nowMs = Date.parse(bundle.nowIso);
    state.cacheStatusText = null;
    state.data = {
      resorts: bundle.resorts,
      alerts: { fetchedAtIso: bundle.nowIso, ttlSeconds: 14400, alerts: bundle.resorts?.alerts || { snoqualmie: [], stevens: [] } },
      forecastAll: bundle.forecastAll,
      history: bundle.history,
      drive: bundle.drive,
      intel: bundle.intel,
    };
    camImageCache.clear();
    liveFeaturedCamNodes.clear();
    renderDemoBanner(mod.DEMO_SCENARIOS);
    renderCurrentTab();
    return;
  }

  state.nowMs = Date.now();
  state.refreshingLive = true;
  const endpoints = [
    ['resorts', '/api/resorts'],
    ['forecastAll', '/api/forecast?mode=all'],
    ['history', '/api/history'],
    ['drive', '/api/drive'],
    ['intel', '/api/intel'],
  ];
  // Only hit /api/alerts when our 4-hour client cache is missing/expired (or user clicks manual Refresh)
  if (forceAlerts || !state.data.alerts?.alerts) {
    endpoints.unshift(['alerts', '/api/alerts']);
  }

  let remaining = endpoints.length;
  await Promise.allSettled(
    endpoints.map(async ([key, url]) => {
      try {
        const payload = await fetchJsonSafe(url);
        state.data[key] = payload;
        if (key === 'alerts') saveAlertsCache(payload);
        else if (key === 'intel' && payload?.stats?.pendingRequest?.modelKey) {
          startPendingIntelPoll(payload.stats.pendingRequest.modelKey);
        } else if (key === 'resorts' && payload?.alerts && !state.data.alerts?.alerts) {
          state.data.alerts = { fetchedAtIso: payload.fetchedAtIso, ttlSeconds: 14400, alerts: payload.alerts };
          saveAlertsCache(state.data.alerts);
        }
        remaining -= 1;
        if (remaining === 0) {
          state.cacheStatusText = null;
          state.refreshingLive = false;
        }
        saveClientCache();
        if (shouldRenderForEndpoint(key)) {
          renderCurrentTab();
        }
      } catch {
        remaining -= 1;
        if (remaining === 0) {
          state.cacheStatusText = null;
          state.refreshingLive = false;
          renderCurrentTab();
        }
      }
    })
  );
}

async function handleTriggerIntel(modelKey) {
  if (state.triggerBusy) return;
  const targetKey = modelKey || state.selectedIntelModel || state.data.intel?.defaultModel || 'llama-3.3-70b';
  if (isDemo) {
    const intel = state.data.intel;
      const meta = intel?.models?.find((m) => m.key === targetKey);
    if (meta && intel) {
      meta.cooldownRemainingSec = meta.cooldownSeconds || (targetKey === 'gemini-helium' ? 3600 : 7200);
      meta.canTriggerNow = false;
      meta.hasCached = true;
      if (!intel.briefingsByModel) intel.briefingsByModel = {};
      if (!intel.briefingsByModel[targetKey] && intel.briefing) {
        intel.briefingsByModel[targetKey] = {
          ...intel.briefing,
          modelKey: targetKey,
          model: `${meta.label} (Demo)`,
          generatedAt: new Date(state.nowMs).toISOString(),
        };
      }
      if (intel.stats) {
        intel.stats.onDemandToday += 1;
        intel.stats.runsToday += 1;
      }
    }
    state.triggerFeedback = `Demo mode: synthesized & cached ${meta?.label || targetKey} for 24h without overwriting other models.`;
    renderNowTab();
    return;
  }

  state.triggerBusy = true;
  state.triggerFeedback = null;
  renderNowTab();
  try {
    const res = await fetch('/api/intel/trigger', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ modelKey: targetKey }),
    });
    const body = await res.json().catch(() => ({}));
    state.triggerFeedback = body.message || (res.ok ? 'Briefing synthesized and cached for 24h.' : `Trigger response (${res.status})`);
    if (!state.data.intel) state.data.intel = {};
    if (body.defaultModel) state.data.intel.defaultModel = body.defaultModel;
    if (body.displayDefaultModel) state.data.intel.displayDefaultModel = body.displayDefaultModel;
    if (body.models) state.data.intel.models = body.models;
    if (body.briefingsByModel) state.data.intel.briefingsByModel = body.briefingsByModel;
    if (body.briefing) {
      if (!state.data.intel.briefingsByModel) state.data.intel.briefingsByModel = {};
      state.data.intel.briefingsByModel[targetKey] = body.briefing;
      if (targetKey === state.data.intel.defaultModel) {
        state.data.intel.briefing = body.briefing;
      }
    }
    if (body.summary) {
      state.data.intel.stats = body.summary;
    }
    if (body.code === 'queued') {
      startPendingIntelPoll(targetKey);
    }
    saveClientCache();
  } catch {
    state.triggerFeedback = 'Network error contacting /api/intel/trigger.';
  } finally {
    state.triggerBusy = false;
    renderNowTab();
  }
}

function stopPendingIntelPoll() {
  if (state.intelPollTimer) {
    clearInterval(state.intelPollTimer);
    state.intelPollTimer = null;
  }
  state.intelPollAttempts = 0;
}

function startPendingIntelPoll(targetKey) {
  if (isDemo || !targetKey) return;
  stopPendingIntelPoll();
  state.intelPollTimer = setInterval(async () => {
    state.intelPollAttempts += 1;
    if (state.intelPollAttempts > 24) {
      stopPendingIntelPoll();
      return;
    }
    try {
      const payload = await fetchJsonSafe('/api/intel');
      if (!payload) return;
      const stillPending = payload.stats?.pendingRequest?.modelKey === targetKey;
      state.data.intel = payload;
      if (!stillPending) {
        stopPendingIntelPoll();
        const meta = (payload.models || []).find((m) => m.key === targetKey);
        if (payload.briefingsByModel?.[targetKey]) {
          state.triggerFeedback = `Fresh ${meta?.label || targetKey} briefing published and cached for 24h!`;
        }
      }
      saveClientCache();
      if (state.tab === 'now') renderNowTab();
    } catch {}
  }, 10_000);
}

async function handleSetDefaultModel(modelKey) {
  if (state.defaultModelBusy || !modelKey) return;
  if (isDemo) {
    const intel = state.data.intel;
    if (intel?.models) {
      intel.defaultModel = modelKey;
      intel.models.forEach((m) => {
        m.isDefault = m.key === modelKey;
      });
    }
    state.triggerFeedback = `Demo mode: daily 9:00 AM PT default switched to ${modelKey}.`;
    renderNowTab();
    return;
  }

  state.defaultModelBusy = true;
  state.triggerFeedback = null;
  renderNowTab();
  try {
    const res = await fetch('/api/intel/default', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ modelKey }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body.ok) {
      if (!state.data.intel) state.data.intel = {};
      state.data.intel.defaultModel = body.defaultModel;
      if (body.displayDefaultModel) state.data.intel.displayDefaultModel = body.displayDefaultModel;
      if (body.models) state.data.intel.models = body.models;
      if (body.briefingsByModel) state.data.intel.briefingsByModel = body.briefingsByModel;
      if (body.briefing) state.data.intel.briefing = body.briefing;
      if (body.stats) state.data.intel.stats = body.stats;
      const meta = (body.models || []).find((m) => m.key === body.defaultModel);
      state.triggerFeedback = `Daily 9:00 AM PT default switched to ${meta?.label || body.defaultModel}.`;
      saveClientCache();
    } else {
      state.triggerFeedback = body.error || `Could not update default model (${res.status}).`;
    }
  } catch {
    state.triggerFeedback = 'Network error updating default model.';
  } finally {
    state.defaultModelBusy = false;
    renderNowTab();
  }
}

// =========================================================================
// EVENT DELEGATION
// =========================================================================
function bindEvents() {
  document.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) {
      setActiveTab(tabBtn.dataset.tab);
      return;
    }
    const jumpBtn = e.target.closest('[data-jump-tab]');
    if (jumpBtn) {
      e.preventDefault();
      setActiveTab(jumpBtn.dataset.jumpTab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const unitBtn = e.target.closest('[data-unit]');
    if (unitBtn) {
      state.unitSystem = unitBtn.dataset.unit;
      localStorage.setItem('pnw_snow_unit', state.unitSystem);
      applyThemeAndUnits();
      renderCurrentTab();
      return;
    }
    if (e.target.closest('#theme-toggle')) {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('pnw_snow_theme', state.theme);
      applyThemeAndUnits();
      return;
    }
    if (e.target.closest('#refresh-all')) {
      loadAllData({ forceAlerts: true });
      return;
    }
    const demoBtn = e.target.closest('[data-demo-scenario]');
    if (demoBtn) {
      state.demoScenario = demoBtn.dataset.demoScenario;
      state.triggerFeedback = null;
      loadAllData();
      return;
    }
    const nowSub = e.target.closest('[data-now-subtab]');
    if (nowSub) {
      state.nowSubTab = nowSub.dataset.nowSubtab;
      state.selectedSpotId = state.nowSubTab === 'xc' ? 'cabin_creek' : state.nowSubTab;
      renderNowTab();
      return;
    }
    const spotTile = e.target.closest('[data-select-spot], [data-map-spot]');
    if (spotTile) {
      const sid = spotTile.dataset.selectSpot || spotTile.dataset.mapSpot;
      state.selectedSpotId = sid;
      state.nowSubTab = sid === 'stevens' ? 'stevens' : sid === 'snoqualmie' ? 'snoqualmie' : 'xc';
      renderNowTab();
      return;
    }
    const fcSpot = e.target.closest('[data-fc-spot]');
    if (fcSpot) {
      state.forecastSpotId = fcSpot.dataset.fcSpot;
      state.selectedForecastDayIdx = null;
      state.selectedForecastIdx = null;
      renderPlanTab();
      return;
    }
    const fcDay = e.target.closest('[data-fc-day]');
    if (fcDay) {
      const clickedIdx = Number(fcDay.dataset.fcDay);
      state.selectedForecastDayIdx = state.selectedForecastDayIdx === clickedIdx ? null : clickedIdx;
      renderPlanTab();
      return;
    }
    if (e.target.closest('#btn-fc-ghost-models')) {
      state.showForecastGhostModels = !state.showForecastGhostModels;
      renderPlanTab();
      return;
    }
    const driveDest = e.target.closest('[data-drive-dest]');
    if (driveDest) {
      state.driveDestId = driveDest.dataset.driveDest;
      renderDriveTab();
      return;
    }
    const camFilter = e.target.closest('[data-cam-filter]');
    if (camFilter) {
      state.camFilter = camFilter.dataset.camFilter;
      renderCamsTab();
      return;
    }
    if (e.target.closest('#btn-cam-auto')) {
      state.camAutoRefresh = !state.camAutoRefresh;
      renderCamsTab();
      return;
    }
    if (e.target.closest('#btn-cams-refresh')) {
      const freshStamp = Date.now();
      state.camCacheBust = freshStamp;
      getAllCams().forEach((c) => loadCamImage(c, { force: true, stamp: freshStamp }));
      return;
    }
    const refreshOneCam = e.target.closest('[data-refresh-cam]');
    if (refreshOneCam) {
      const cam = getAllCams().find((c) => c.id === refreshOneCam.dataset.refreshCam);
      if (cam) loadCamImage(cam, { force: true, stamp: Date.now() });
      return;
    }
    const openLb = e.target.closest('[data-open-lightbox]');
    if (openLb && !e.target.closest('a')) {
      openLightbox(openLb.dataset.openLightbox);
      return;
    }
    if (e.target.closest('#lb-close') || e.target.id === 'cam-lightbox') {
      closeLightbox();
      return;
    }
    if (e.target.closest('#lb-prev')) {
      stepLightbox(-1);
      return;
    }
    if (e.target.closest('#lb-next')) {
      stepLightbox(1);
      return;
    }
    if (e.target.closest('#lb-refresh')) {
      const cam = getAllCams().find((c) => c.id === state.lightboxCamId);
      if (cam) loadCamImage(cam, { force: true });
      return;
    }
    const histFocus = e.target.closest('[data-hist-focus]');
    if (histFocus) {
      state.historyFocusStationId = histFocus.dataset.histFocus;
      renderHistoryTab();
      return;
    }
    const histLb = e.target.closest('[data-hist-lookback]');
    if (histLb) {
      state.historyLookbackHours = Number(histLb.dataset.histLookback);
      state.selectedHistoryTs = null;
      renderHistoryTab();
      return;
    }
    if (e.target.closest('#hist-show-all')) {
      (state.data.history?.snotel || []).forEach((s) => state.visibleHistoryStations.add(s.id));
      renderHistoryTab();
      return;
    }
    if (e.target.closest('#clear-hist-inspect')) {
      state.selectedHistoryTs = null;
      renderHistoryTab();
      return;
    }
    const histHit = e.target.closest('[data-hist-ts]');
    if (histHit) {
      state.selectedHistoryTs = Number(histHit.dataset.histTs);
      renderHistoryTab();
      return;
    }
    const winLink = e.target.closest('[data-window-link]');
    if (winLink) {
      e.preventDefault();
      const idx = Number(winLink.dataset.windowLink);
      state.selectedForecastIdx = Number(winLink.dataset.windowPeak);
      renderPlanTab();
      const card = document.getElementById(`window-card-${idx}`);
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.classList.remove('just-linked');
        void card.offsetWidth;
        card.classList.add('just-linked');
      }
      return;
    }
    const fcHit = e.target.closest('[data-fc-idx]');
    if (fcHit) {
      state.selectedForecastIdx = Number(fcHit.dataset.fcIdx);
      renderPlanTab();
      return;
    }
    if (e.target.closest('#clear-fc-inspect')) {
      state.selectedForecastIdx = null;
      renderPlanTab();
      return;
    }
    if (e.target.closest('#fc-show-all')) {
      FORECAST_MODELS.forEach((m) => state.visibleModels.add(m.id));
      renderPlanTab();
      return;
    }
    const intelModelBtn = e.target.closest('[data-intel-model]');
    if (intelModelBtn) {
      state.selectedIntelModel = intelModelBtn.dataset.intelModel;
      state.intelCompareOpen = false;
      state.triggerFeedback = null;
      renderNowTab();
      return;
    }
    if (e.target.closest('#btn-toggle-intel-compare')) {
      state.intelCompareOpen = !state.intelCompareOpen;
      renderNowTab();
      return;
    }
    const defaultBtn = e.target.closest('#btn-set-default-model');
    if (defaultBtn) {
      handleSetDefaultModel(defaultBtn.dataset.defaultModel);
      return;
    }
    const trigBtn = e.target.closest('#btn-trigger-intel');
    if (trigBtn) {
      handleTriggerIntel(trigBtn.dataset.triggerModel);
    }
  });

  document.addEventListener('change', (e) => {
    const fcModel = e.target.closest('[data-fc-model]');
    if (fcModel) {
      const id = fcModel.dataset.fcModel;
      if (fcModel.checked) state.visibleModels.add(id);
      else if (state.visibleModels.size > 1) state.visibleModels.delete(id);
      else fcModel.checked = true;
      renderPlanTab();
      return;
    }
    const histSt = e.target.closest('[data-hist-station]');
    if (histSt) {
      const id = histSt.dataset.histStation;
      if (histSt.checked) state.visibleHistoryStations.add(id);
      else if (state.visibleHistoryStations.size > 1) state.visibleHistoryStations.delete(id);
      else histSt.checked = true;
      renderHistoryTab();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (state.lightboxCamId) {
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') stepLightbox(-1);
      else if (e.key === 'ArrowRight') stepLightbox(1);
    }
  });

  // Re-scale 1:1 responsive Forecast & History meteograms cleanly on viewport resize
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    if (state.tab !== 'plan' && state.tab !== 'history') return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.tab === 'plan') renderPlanTab();
      else if (state.tab === 'history') renderHistoryTab();
    }, 150);
  });
}

// Init
applyThemeAndUnits();
bindEvents();
hydrateFromClientCache();
loadAllData();
setInterval(tickCamStaleBadges, 15_000);
setInterval(() => {
  if (state.camAutoRefresh && !isDemo && (state.tab === 'cams' || state.tab === 'drive')) {
    const freshStamp = Date.now();
    state.camCacheBust = freshStamp;
    getAllCams().forEach((c) => loadCamImage(c, { force: true, stamp: freshStamp }));
  }
}, CAM_AUTO_REFRESH_MS);
