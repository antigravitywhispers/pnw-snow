import {
  fetchWithTimeout,
  jsonResponse,
  withEdgeCache,
  parsePacificWallClockToIso,
  htmlToCleanText,
  decodeHtmlEntities,
  round1,
} from './_lib.js';

const BROWSER_UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Official live 24/7 Stevens Pass Brownrice streams (from stevenspass.com/mountain-cams.aspx)
export const STEVENS_LIVE_CAMS = [
  {
    id: 'stevens-bri-courtyard',
    spotId: 'stevens',
    title: 'Stevens Pass · Courtyard Base',
    kind: 'embed',
    embedUrl: 'https://player.brownrice.com/embed/stevenspasscourtyard',
    sourceUrl: 'https://www.stevenspass.com/the-mountain/mountain-conditions/mountain-cams.aspx',
    featuredGroup: 'stevens',
  },
  {
    id: 'stevens-bri-snowstake',
    spotId: 'stevens',
    title: 'Stevens Pass · Snow Stake',
    kind: 'embed',
    embedUrl: 'https://player.brownrice.com/embed/stevenspasssnowstake',
    sourceUrl: 'https://www.stevenspass.com/the-mountain/mountain-conditions/mountain-cams.aspx',
    featuredGroup: null,
  },
  {
    id: 'stevens-bri-skyline',
    spotId: 'stevens',
    title: 'Stevens Pass · Skyline Express',
    kind: 'embed',
    embedUrl: 'https://player.brownrice.com/embed/stevenspassskyline',
    sourceUrl: 'https://www.stevenspass.com/the-mountain/mountain-conditions/mountain-cams.aspx',
    featuredGroup: null,
  },
  {
    id: 'stevens-bri-jupiter',
    spotId: 'stevens',
    title: 'Stevens Pass · Jupiter (Backside)',
    kind: 'embed',
    embedUrl: 'https://player.brownrice.com/embed/stevenspassjupiter',
    sourceUrl: 'https://www.stevenspass.com/the-mountain/mountain-conditions/mountain-cams.aspx',
    featuredGroup: null,
  },
  {
    id: 'stevens-bri-school',
    spotId: 'stevens',
    title: 'Stevens Pass · Ski & Snowboard School',
    kind: 'embed',
    embedUrl: 'https://player.brownrice.com/embed/stevenspassschool',
    sourceUrl: 'https://www.stevenspass.com/the-mountain/mountain-conditions/mountain-cams.aspx',
    featuredGroup: null,
  },
];

// Official live 24/7 Summit at Snoqualmie CamStreamer video embeds (avoids 644 KB HTML scrape on every cold start)
export const SNOQUALMIE_LIVE_CAMS = [
  {
    id: 'snoq-stream-1',
    spotId: 'snoqualmie',
    title: 'Snoqualmie · Silver Fir Base',
    kind: 'embed',
    embedUrl: 'https://camstreamer.com/embed/QOEw0n5iYoDuo29nGI2ROCZhB3nwB2KSF5jEPy99?enablejsapi=1&rel=0&modestbranding=1&playsinline=1',
    sourceUrl: 'https://www.summitatsnoqualmie.com/mountain-report#webcams',
    featuredGroup: 'snoqualmie',
  },
  {
    id: 'snoq-stream-2',
    spotId: 'snoqualmie',
    title: 'Snoqualmie · Summit Central Top',
    kind: 'embed',
    embedUrl: 'https://camstreamer.com/embed/QmtJtO3Wu8E9ENHmhB7piw3WgETrtRAW18bz69ib?enablejsapi=1&rel=0&modestbranding=1&playsinline=1',
    sourceUrl: 'https://www.summitatsnoqualmie.com/mountain-report#webcams',
    featuredGroup: null,
  },
  {
    id: 'snoq-stream-3',
    spotId: 'snoqualmie',
    title: 'Snoqualmie · Summit West Base',
    kind: 'embed',
    embedUrl: 'https://camstreamer.com/embed/PZyoJBnQWsgYwwHoRAmjihHkxPi4lD8yZSOFkJZk?enablejsapi=1&rel=0&modestbranding=1&playsinline=1',
    sourceUrl: 'https://www.summitatsnoqualmie.com/mountain-report#webcams',
    featuredGroup: null,
  },
];

export function parseSnoqualmieReportPal(data) {
  if (!data || typeof data !== 'object') return null;

  const locations = data?.currentConditions?.resortLocations?.location || [];
  const locByName = Object.fromEntries(
    locations.map((l) => [String(l.name || '').toLowerCase(), l])
  );
  const pickSnow = (loc, field) => {
    const val = loc?.[field]?.inches ?? loc?.[field];
    const n = Number(val);
    return Number.isFinite(n) ? round1(n) : null;
  };

  const westLoc = locByName['summit west'] || locations[0] || {};
  const alpBase = locByName['alpental'] || {};
  const alpTop = locByName['alpental top'] || locByName['alpental mid'] || {};

  const rawAreas = data?.facilities?.areas?.area || [];
  const skiAreaNames = new Set(['Alpental', 'Summit West', 'Summit Central', 'Summit East']);
  const areas = [];
  const allLifts = [];
  const allTrails = [];

  for (const ar of rawAreas) {
    const lifts = ar?.lifts?.lift || [];
    const trails = ar?.trails?.trail || [];
    const areaObj = {
      name: ar.name,
      isAlpineArea: skiAreaNames.has(ar.name),
      liftsOpen: lifts.filter((l) => String(l.status || '').toLowerCase() === 'open').length,
      liftsTotal: lifts.length,
      trailsOpen: trails.filter((t) => String(t.status || '').toLowerCase() === 'open').length,
      trailsTotal: trails.length,
      eligibleTrailsOpen: trails.filter(
        (t) =>
          String(t.difficulty || '').toLowerCase() !== 'expert' &&
          String(t.status || '').toLowerCase() === 'open'
      ).length,
      eligibleTrailsTotal: trails.filter(
        (t) => String(t.difficulty || '').toLowerCase() !== 'expert'
      ).length,
      lifts: lifts.map((l) => ({
        name: l.name,
        area: ar.name,
        status: l.status || 'Closed',
        nightStatus: l.nightStatus || null,
        type: l.type || null,
      })),
      trails: trails.map((t) => ({
        name: t.name,
        area: ar.name,
        status: t.status || 'Closed',
        difficulty: t.difficulty || 'intermediate',
        groomed: Boolean(t.groomed),
        nightStatus: t.nightStatus || null,
      })),
    };
    areas.push(areaObj);
    if (skiAreaNames.has(ar.name)) {
      allLifts.push(...areaObj.lifts);
      allTrails.push(...areaObj.trails);
    }
  }

  const rawComments = data?.comments?.comment || [];
  const entries = rawComments
    .map((c) => htmlToCleanText(c?.text || ''))
    .filter(Boolean);
  const dailyReportText = entries[0] || '';
  const olderEntries = entries.slice(1, 4);

  const wide = data?.currentConditions?.resortwide || {};
  return {
    id: 'snoqualmie',
    name: 'Summit at Snoqualmie',
    updatedIso: data.updated || new Date().toISOString(),
    liftsUpdatedIso: data.liftsUpdated || data.updated || null,
    resortStatus: data?.operations?.resortStatus || (wide.numLiftsOpen > 0 ? 'Open' : 'Closed'),
    openTime: data?.operations?.openTime || null,
    closeTime: data?.operations?.closeTime || null,
    nightOpenTime: data?.operations?.nightOpenTime || null,
    nightCloseTime: data?.operations?.nightCloseTime || null,
    snow24In: pickSnow(westLoc, 'snow24Hours') ?? pickSnow(alpBase, 'snow24Hours'),
    snow48In: pickSnow(westLoc, 'snow48Hours') ?? pickSnow(alpBase, 'snow48Hours'),
    snow72In: pickSnow(westLoc, 'snow72Hours') ?? pickSnow(alpBase, 'snow72Hours'),
    snowOvernightIn: pickSnow(westLoc, 'snowOverNight') ?? pickSnow(westLoc, 'snow12Hours'),
    baseDepthIn: pickSnow(westLoc, 'base') ?? pickSnow(alpBase, 'base'),
    summitDepthIn: pickSnow(alpTop, 'base'),
    alpentalSnow24In: pickSnow(alpTop, 'snow24Hours') ?? pickSnow(alpBase, 'snow24Hours'),
    primarySurface: westLoc.primarySurface || alpBase.primarySurface || null,
    liftsOpen: wide.numLiftsOpen ?? allLifts.filter((l) => l.status === 'Open').length,
    liftsTotal: wide.numLiftsTotal ?? allLifts.length,
    runsOpen: wide.numTrailsOpen ?? allTrails.filter((t) => t.status === 'Open').length,
    runsTotal: wide.numTrailsTotal ?? allTrails.length,
    lifts: allLifts,
    trails: allTrails,
    areas,
    dailyReport: {
      title: 'Summit at Snoqualmie Mountain Report',
      updatedIso: data.commentsUpdated || data.updated || null,
      text: dailyReportText,
      entries,
      olderEntries,
      url: 'https://www.summitatsnoqualmie.com/mountain-report',
    },
    source: 'Summit at Snoqualmie ReportPal',
  };
}

export function parseSnoqualmieCamEmbeds(html = '') {
  const cams = [];
  const seen = new Set();
  const re = /<iframe[^>]+src="(https:\/\/camstreamer\.com\/embed\/[^"]+)"[^>]*>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const tag = m[0];
    const url = decodeHtmlEntities(m[1]);
    if (seen.has(url)) continue;
    seen.add(url);
    const titleMatch = tag.match(/title="([^"]+)"/i);
    const title = decodeHtmlEntities(titleMatch ? titleMatch[1] : `Snoqualmie Live Cam ${cams.length + 1}`);
    cams.push({
      id: `snoq-stream-${cams.length + 1}`,
      spotId: 'snoqualmie',
      title: `Snoqualmie · ${title}`,
      kind: 'embed',
      embedUrl: url,
      sourceUrl: 'https://www.summitatsnoqualmie.com/mountain-report#webcams',
      featuredGroup: cams.length === 0 ? 'snoqualmie' : null,
    });
  }
  return cams;
}

export function parseStevensOnTheSnow(skireportHtml = '', webcamsHtml = '') {
  const unescaped = String(skireportHtml || '').replace(/\\"/g, '"');
  const cmToIn = (v) => (v == null || Number.isNaN(Number(v)) ? null : round1(Number(v) / 2.54));

  const liftsMatch = unescaped.match(/"lifts":\{"open":(\d+|null),"total":(\d+|null)/);
  const runsMatch = unescaped.match(/"runs":\{"open":(\d+|null),"openPercent":(\d+|null),"total":(\d+|null)/);
  const snowMatch = unescaped.match(
    /"snow":\{"base":([^,}]+),"middle":([^,}]+),"summit":([^,}]+),"last24":([^,}]+),"last48":([^,}]+),"last72":([^,}]+)\}/
  );
  const openFlagMatch = unescaped.match(/"openFlag":(\d)/);

  const numOrNull = (s) => (s && s !== 'null' && Number.isFinite(Number(s)) ? Number(s) : null);

  const liftsOpen = liftsMatch ? numOrNull(liftsMatch[1]) : null;
  const liftsTotal = liftsMatch ? numOrNull(liftsMatch[2]) : 14;
  const runsOpen = runsMatch ? numOrNull(runsMatch[1]) : null;
  const runsTotal = runsMatch ? numOrNull(runsMatch[3]) : 57;
  const isOpen = openFlagMatch ? openFlagMatch[1] === '1' : liftsOpen > 0;

  const baseCm = snowMatch ? numOrNull(snowMatch[1]) : null;
  const midCm = snowMatch ? numOrNull(snowMatch[2]) : null;
  const sumCm = snowMatch ? numOrNull(snowMatch[3]) : null;
  const last24Cm = snowMatch ? numOrNull(snowMatch[4]) : null;
  const last48Cm = snowMatch ? numOrNull(snowMatch[5]) : null;
  const last72Cm = snowMatch ? numOrNull(snowMatch[6]) : null;

  // Extract live S3 webcams for Stevens Pass (resort ID 427)
  const wUnescaped = String(webcamsHtml || '').replace(/\\"/g, '"');
  const camUrlMatches = wUnescaped.match(/https:\/\/ots-webcams\.s3\.amazonaws\.com\/427\/\d+\/[^"\\]+?\/(?:xl|la)\.jpg/g) || [];
  const labelMap = {
    '24793': 'Stevens Pass · Jupiter (Backside)',
    '24792': 'Stevens Pass · Snow Stake',
    '24794': 'Stevens Pass · Courtyard Base',
    '25810': 'Stevens Pass · Ski School',
  };
  const camByNum = new Map();
  for (const url of camUrlMatches) {
    const idm = url.match(/\/427\/(\d+)\//);
    if (!idm) continue;
    const camNum = idm[1];
    // Prefer xl.jpg over la.jpg
    if (!camByNum.has(camNum) || url.endsWith('/xl.jpg')) {
      camByNum.set(camNum, url);
    }
  }

  const cams = [];
  for (const [camNum, imgUrl] of camByNum.entries()) {
    cams.push({
      id: `stevens-ots-${camNum}`,
      spotId: 'stevens',
      title: labelMap[camNum] || `Stevens Pass Cam ${camNum}`,
      kind: 'image',
      imageUrl: `/api/cam-proxy?url=${encodeURIComponent(imgUrl)}`,
      fallbackUrl: imgUrl,
      sourceUrl: 'https://www.stevenspass.com/the-mountain/mountain-conditions/mountain-cams.aspx',
      featuredGroup: camNum === '24794' ? 'stevens' : null,
    });
  }

  return {
    resort: {
      id: 'stevens',
      name: 'Stevens Pass',
      updatedIso: new Date().toISOString(),
      resortStatus: isOpen ? 'Open' : 'Closed',
      snow24In: cmToIn(last24Cm),
      snow48In: cmToIn(last48Cm),
      snow72In: cmToIn(last72Cm),
      baseDepthIn: cmToIn(baseCm ?? midCm),
      summitDepthIn: cmToIn(sumCm ?? midCm),
      liftsOpen,
      liftsTotal,
      runsOpen,
      runsTotal,
      backsideNote: 'Backside (Mill Valley / Southern Cross / Jupiter) operates daytime only; verify wind holds on Stevens lift page.',
      dailyReport: {
        title: 'Stevens Pass Mountain & Weather Report',
        updatedIso: new Date().toISOString(),
        text:
          liftsOpen != null
            ? `Live status: ${liftsOpen}/${liftsTotal} lifts open, ${runsOpen}/${runsTotal} runs open (${runsTotal ? Math.round((runsOpen / runsTotal) * 100) : '—'}%). 24h snow: ${cmToIn(last24Cm) ?? '—'}", mid-mountain depth: ${cmToIn(midCm ?? baseCm) ?? '—'}". Tap below for Stevens Pass official morning blog & per-lift breakdown.`
            : 'Check the Stevens Pass official weather report & AI Briefing card for the latest morning blog write-up.',
        url: 'https://www.stevenspass.com/the-mountain/mountain-conditions/weather-report.aspx',
      },
      source: 'OnTheSnow (Stevens Pass) + SNOTEL 791',
    },
    cams,
  };
}

export function parseStevensBlogPosts(posts = []) {
  if (!Array.isArray(posts)) return [];
  return posts
    .map((p) => {
      const title = decodeHtmlEntities(htmlToCleanText(p?.title?.rendered || '')).trim();
      const text = htmlToCleanText(p?.content?.rendered || '').trim();
      const dateIso = p?.date_gmt ? `${String(p.date_gmt).replace(/Z?$/, 'Z')}` : null;
      const url = typeof p?.link === 'string' ? p.link : 'https://blog.stevenspass.com/';
      return { title, text, dateIso, url };
    })
    .filter((e) => e.title || e.text);
}

export function parseKongsbergersGrooming(html = '') {
  const out = {
    updatedLabel: null,
    cabinCreekTrails: [],
    erlingStordahlTrails: [],
    reports: [],
    sourceUrl: 'https://www.kongsbergers.org/GroomingReport.html',
  };
  if (!html) return out;

  const asOfMatch = html.match(/Trail Grooming Status\s*\(([^)]+)\)/i);
  if (asOfMatch) out.updatedLabel = decodeHtmlEntities(asOfMatch[1]).trim();

  const cabinTrailNames = [
    'The Road',
    'Berg Loop',
    'Viking Loop',
    'Ozbaldy',
    'Amabilis (to Y)',
    'Amabilis (top)',
    'South Loop',
  ];
  const erlingTrailNames = ['Trollhaugen Trails', 'Challenge Loop'];

  const extractTrailStatus = (name) => {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`<td[^>]*>\\s*${escaped}\\s*<\\/td>\\s*<td[^>]*>([\\s\\S]*?)<\\/td>`, 'i');
    const m = html.match(re);
    const status = m ? htmlToCleanText(m[1]).trim() : '';
    return { name, status };
  };

  out.cabinCreekTrails = cabinTrailNames.map(extractTrailStatus);
  out.erlingStordahlTrails = erlingTrailNames.map(extractTrailStatus);

  // Extract timestamped Trail Groomer Reports
  const reportsIdx = html.search(/Trail Groomer Reports/i);
  const reportsChunk = reportsIdx >= 0 ? html.slice(reportsIdx) : html;
  const entryRe = /<span class="timestamp"[^>]*>([\s\S]*?)<\/span>([\s\S]*?)(?=<span class="timestamp"|<\/body>|$)/gi;
  let m;
  while ((m = entryRe.exec(reportsChunk)) !== null && out.reports.length < 5) {
    const tsLabel = htmlToCleanText(m[1]).trim();
    const body = htmlToCleanText(m[2])
      .replace(/\s*\n\s*/g, ' ')
      .replace(/(?:\s*\|\s*)+$/g, '')
      .replace(/\s*\|\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!tsLabel && !body) continue;
    // Parse e.g. "Saturday, Dec 19, 2026 4:36 am PST"
    const cleanDate = tsLabel
      .replace(/^[A-Za-z]+,\s*/, '')
      .replace(/\s*(PST|PDT)\s*$/i, '');
    const parsedDate = new Date(cleanDate);
    let iso = null;
    if (!Number.isNaN(parsedDate.getTime())) {
      const y = parsedDate.getFullYear();
      const mo = String(parsedDate.getMonth() + 1).padStart(2, '0');
      const d = String(parsedDate.getDate()).padStart(2, '0');
      const hh = String(parsedDate.getHours()).padStart(2, '0');
      const mm = String(parsedDate.getMinutes()).padStart(2, '0');
      iso = parsePacificWallClockToIso(`${y}-${mo}-${d} ${hh}:${mm}`);
    }
    out.reports.push({
      timestampLabel: tsLabel,
      timestampIso: iso,
      text: body.slice(0, 800),
    });
  }

  return out;
}

export function parseNwacZones(geojson) {
  const result = {};
  for (const feat of geojson?.features || []) {
    const p = feat?.properties || {};
    const name = String(p.name || '');
    if (name === 'Stevens Pass' || name === 'Snoqualmie Pass') {
      result[name] = {
        zone: name,
        danger: p.danger || 'no rating',
        dangerLevel: p.danger_level ?? null,
        travelAdvice: p.travel_advice || '',
        link: p.link || 'https://nwac.us/',
        startDate: p.start_date || null,
        endDate: p.end_date || null,
      };
    }
  }
  return result;
}

export function parseNwsAlerts(geojson) {
  return (geojson?.features || []).map((f) => ({
    id: f.id || f?.properties?.id,
    event: f?.properties?.event || 'Weather Alert',
    severity: f?.properties?.severity || 'Moderate',
    headline: f?.properties?.headline || '',
    onset: f?.properties?.onset || null,
    ends: f?.properties?.ends || f?.properties?.expires || null,
    description: String(f?.properties?.description || '').slice(0, 600),
  }));
}

async function probeBrownriceCamHealth(cam) {
  const sn = (cam.embedUrl || '').split('/embed/')[1]?.split('?')[0] || '';
  if (!sn) return cam;
  const snapshotUrl = `https://player.brownrice.com/snapshot/${sn}`;
  const degrade = (reason) => ({
    ...cam,
    kind: 'image',
    imageUrl: `/api/cam-proxy?url=${encodeURIComponent(snapshotUrl)}`,
    fallbackUrl: snapshotUrl,
    streamOffline: true,
    streamNotice: reason || 'Live stream offline upstream · showing last snapshot',
  });
  try {
    const embedRes = await fetchWithTimeout(cam.embedUrl, { headers: { 'user-agent': BROWSER_UA } }, 2500);
    if (!embedRes.ok) return degrade('Live stream embed unavailable · showing last snapshot');
    const html = await embedRes.text();
    let m3u8Url = (html.match(/https:\/\/[^"'\\\s]+\.m3u8[^"'\\\s]*/i) || [])[0] || '';
    if (!m3u8Url) {
      // Brownrice embed HTML delegates to a tiny 2nd-hop loader script (e.g. live4.brownrice.com/?sn=...)
      const scriptMatch = html.match(/src=["'](https:\/\/[^"']*brownrice\.com\/\?[^"']+)["']/i);
      if (scriptMatch) {
        const scriptRes = await fetchWithTimeout(scriptMatch[1], { headers: { 'user-agent': BROWSER_UA } }, 2500);
        if (!scriptRes.ok) return degrade('Live stream loader unavailable · showing last snapshot');
        const jsText = await scriptRes.text();
        m3u8Url = (jsText.match(/https:\/\/[^"'\\\s]+\.m3u8[^"'\\\s]*/i) || [])[0] || '';
      }
    }
    if (!m3u8Url) return cam;
    // Check both HLS availability (404) AND valid browser TLS certificate chain (streamer3/streamer8 missing intermediate)
    const hlsRes = await fetchWithTimeout(m3u8Url, { headers: { 'user-agent': BROWSER_UA } }, 2500);
    if (!hlsRes.ok) {
      return degrade(`Live stream offline upstream (HTTP ${hlsRes.status}) · showing last snapshot`);
    }
    return cam;
  } catch {
    return degrade('Live stream offline / TLS error upstream · showing last snapshot');
  }
}

export async function onRequestGet({ request, waitUntil }) {
  return withEdgeCache(
    request,
    waitUntil,
    'https://cache.pnw-snow.internal/api/resorts/v5',
    180,
    async () => {
      const [
        snoqReportRes,
        stevensReportRes,
        stevensBlogRes,
        kongsRes,
        nwacRes,
        nwsStevensRes,
        nwsSnoqRes,
        stevensCamsHealthRes,
      ] = await Promise.allSettled([
        fetchWithTimeout('https://www.summitatsnoqualmie.com/api/reportpal?resortName=ss&useReportPal=true', {
          headers: { 'user-agent': BROWSER_UA },
        }),
        fetchWithTimeout('https://www.onthesnow.com/washington/stevens-pass-resort/skireport', {
          headers: { 'user-agent': BROWSER_UA },
        }),
        fetchWithTimeout('https://blog.stevenspass.com/wp-json/wp/v2/posts?per_page=3', {
          headers: { 'user-agent': BROWSER_UA },
        }),
        fetchWithTimeout('https://www.kongsbergers.org/GroomingReport.html', {
          headers: { 'user-agent': BROWSER_UA },
        }, 12000),
        fetchWithTimeout('https://api.avalanche.org/v2/public/products/map-layer/NWAC', {
          headers: { 'user-agent': BROWSER_UA },
        }),
        fetchWithTimeout('https://api.weather.gov/alerts/active?point=47.7448,-121.0890', {
          headers: { accept: 'application/geo+json', 'user-agent': '(pnw-snow-hub, antigravitywhispers@gmail.com)' },
        }),
        fetchWithTimeout('https://api.weather.gov/alerts/active?point=47.4204,-121.4138', {
          headers: { accept: 'application/geo+json', 'user-agent': '(pnw-snow-hub, antigravitywhispers@gmail.com)' },
        }),
        Promise.all(STEVENS_LIVE_CAMS.map((c) => probeBrownriceCamHealth(c))),
      ]);

      const errors = [];
      let snoqualmie = null;
      if (snoqReportRes.status === 'fulfilled' && snoqReportRes.value.ok) {
        try {
          snoqualmie = parseSnoqualmieReportPal(await snoqReportRes.value.json());
        } catch (e) {
          errors.push(`snoqualmie: ${e.message}`);
        }
      } else {
        errors.push('snoqualmie: upstream unavailable');
      }

      let stevensBlogEntries = [];
      if (stevensBlogRes.status === 'fulfilled' && stevensBlogRes.value.ok) {
        try {
          stevensBlogEntries = parseStevensBlogPosts(await stevensBlogRes.value.json());
        } catch (e) {
          errors.push(`stevens-blog: ${e.message}`);
        }
      }

      let stevens = null;
      try {
        const repHtml =
          stevensReportRes.status === 'fulfilled' && stevensReportRes.value.ok
            ? await stevensReportRes.value.text()
            : '';
        const parsed = parseStevensOnTheSnow(repHtml, '');
        stevens = parsed.resort;
        if (stevens && stevensBlogEntries.length > 0) {
          const latest = stevensBlogEntries[0];
          stevens.dailyReport = {
            title: latest.title || 'Stevens Pass Pure PNW Blog',
            updatedIso: latest.dateIso || stevens.updatedIso,
            text: latest.text,
            entries: stevensBlogEntries,
            olderEntries: stevensBlogEntries.slice(1),
            url: latest.url || 'https://blog.stevenspass.com/',
          };
        } else if (stevens) {
          stevens.dailyReport.text =
            stevens.liftsOpen != null
              ? `Live status: ${stevens.liftsOpen}/${stevens.liftsTotal} lifts open, ${stevens.runsOpen}/${stevens.runsTotal} runs open (${stevens.runsTotal ? Math.round((stevens.runsOpen / stevens.runsTotal) * 100) : '—'}%). 24h snow: ${stevens.snow24In ?? '—'}", mid-mountain depth: ${stevens.baseDepthIn ?? '—'}".`
              : 'Check Stevens Pass Weather & Blog links above for the latest mountain update.';
        }
      } catch (e) {
        errors.push(`stevens: ${e.message}`);
      }

      const edgeCache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
      const kongsBackupKey = new Request('https://cache.pnw-snow.internal/kongsbergers-last-good/v1');
      let grooming = null;
      let kongsHtml = null;
      if (kongsRes.status === 'fulfilled' && kongsRes.value.ok) {
        kongsHtml = await kongsRes.value.text();
      } else {
        // One quick retry if Kongsbergers had a transient blip
        try {
          const retry = await fetchWithTimeout('https://www.kongsbergers.org/GroomingReport.html', {
            headers: { 'user-agent': BROWSER_UA },
          }, 8000);
          if (retry.ok) kongsHtml = await retry.text();
        } catch {}
      }
      if (kongsHtml) {
        try {
          grooming = parseKongsbergersGrooming(kongsHtml);
          if (edgeCache && grooming?.reports?.length) {
            const p = edgeCache.put(
              kongsBackupKey,
              new Response(JSON.stringify(grooming), {
                headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=86400' },
              })
            ).catch(() => {});
            if (typeof waitUntil === 'function') waitUntil(p);
          }
        } catch (e) {
          errors.push(`kongsbergers: ${e.message}`);
        }
      } else {
        if (edgeCache) {
          try {
            const cached = await edgeCache.match(kongsBackupKey);
            if (cached) grooming = await cached.json();
          } catch {}
        }
        if (!grooming) errors.push('kongsbergers: upstream unavailable');
      }

      let nwac = {};
      if (nwacRes.status === 'fulfilled' && nwacRes.value.ok) {
        try {
          nwac = parseNwacZones(await nwacRes.value.json());
        } catch (e) {
          errors.push(`nwac: ${e.message}`);
        }
      }

      const alerts = { stevens: [], snoqualmie: [] };
      if (nwsStevensRes.status === 'fulfilled' && nwsStevensRes.value.ok) {
        try {
          alerts.stevens = parseNwsAlerts(await nwsStevensRes.value.json());
        } catch {}
      }
      if (nwsSnoqRes.status === 'fulfilled' && nwsSnoqRes.value.ok) {
        try {
          alerts.snoqualmie = parseNwsAlerts(await nwsSnoqRes.value.json());
        } catch {}
      }

      const resolvedStevensCams =
        stevensCamsHealthRes.status === 'fulfilled' && Array.isArray(stevensCamsHealthRes.value)
          ? stevensCamsHealthRes.value
          : STEVENS_LIVE_CAMS;

      return jsonResponse(
        {
          fetchedAtIso: new Date().toISOString(),
          resorts: {
            stevens,
            snoqualmie,
          },
          grooming,
          cams: {
            stevens: resolvedStevensCams,
            snoqualmie: SNOQUALMIE_LIVE_CAMS,
          },
          nwac,
          alerts,
          errors,
        },
        { cacheSeconds: 180 }
      );
    }
  );
}
