import {
  fetchWithTimeout,
  jsonResponse,
  withEdgeCache,
  parsePacificWallClockToIso,
  getPacificDateKey,
  htmlToCleanText,
  decodeHtmlEntities,
  round1,
} from './_lib.js';
import { fetchCachedNwsAlerts, parseNwsAlerts } from './alerts.js';
export { parseNwsAlerts };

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

export function formatCloseTimeLabel(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const s = timeStr.trim();
  if (!s) return null;
  // 24-hour HH:MM (e.g. "16:00", "21:30", "22:00")
  const m24 = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (m24) {
    const h = Number(m24[1]);
    const min = Number(m24[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) return null;
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return min === 0 ? `${h12} ${ampm}` : `${h12}:${String(min).padStart(2, '0')} ${ampm}`;
  }
  // 12-hour e.g. "4:00 pm", "9:30 PM", "10 pm"
  const m12 = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i);
  if (m12) {
    const h12 = Number(m12[1]);
    const min = Number(m12[2] || 0);
    const ampm = m12[3].toUpperCase();
    if (h12 < 1 || h12 > 12 || min < 0 || min > 59) return null;
    return min === 0 ? `${h12} ${ampm}` : `${h12}:${String(min).padStart(2, '0')} ${ampm}`;
  }
  return null;
}

function parseTimeToMinutes24(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const m = timeStr.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

const SNOQ_ALPINE_HOUR_LOCS = new Set(['summitWest', 'summitCentral', 'silverFir', 'summitEast', 'alpental']);

export function parseSnoqualmieHoursForDate(hoursPayload, pacificDateKey) {
  const out = {
    dateKey: pacificDateKey || null,
    closeTime24: null,
    closesAt: null,
    nightOpsToday: false,
    openAreasCount: 0,
    areas: [],
    source: 'Summit at Snoqualmie Calendar API',
  };
  if (!Array.isArray(hoursPayload) || !pacificDateKey) return out;

  let latestMins = -1;
  let latestClose24 = null;
  let anyNight = false;

  for (const loc of hoursPayload) {
    const key = String(loc?.name || '');
    if (!SNOQ_ALPINE_HOUR_LOCS.has(key)) continue;
    const dayEntry = (loc?.data || []).find((row) => String(row?.date || '').slice(0, 10) === pacificDateKey);
    const d = dayEntry?.data || {};
    const status = String(d.status || '').toUpperCase();
    if (status !== 'OPEN') continue;
    const closeTime24 = String(d.closeTime || '').trim();
    const mins = parseTimeToMinutes24(closeTime24);
    if (mins == null) continue;
    const period = String(d.periodOfDay || '').toUpperCase();
    const isNight = period.includes('NIGHT') || mins >= 19 * 60;
    if (isNight) anyNight = true;
    out.openAreasCount++;
    out.areas.push({
      key,
      openTime: String(d.openTime || '').trim() || null,
      closeTime24,
      closesAt: formatCloseTimeLabel(closeTime24),
      periodOfDay: period || null,
    });
    if (mins > latestMins) {
      latestMins = mins;
      latestClose24 = closeTime24;
    }
  }

  if (latestClose24) {
    out.closeTime24 = latestClose24;
    out.closesAt = formatCloseTimeLabel(latestClose24);
    out.nightOpsToday = anyNight;
  }
  return out;
}

/**
 * Resolve today's Stevens Pass closing time using Stevens Pass's official Winter 2026/27
 * published schedule (Daily 9am-4pm; Night Skiing Dec 17 - Mar 14 Wed-Sun 3pm-10pm; no night
 * skiing Christmas Eve Dec 24) plus live blog override detection for same-day cancellations.
 */
export function resolveStevensClosingTime(pacificDateKey, blogEntries = []) {
  if (!pacificDateKey || !/^\d{4}-\d{2}-\d{2}$/.test(pacificDateKey)) {
    return { dateKey: null, closeTime24: null, closesAt: null, nightOpsToday: false, source: 'Stevens Pass Schedule' };
  }
  const noonUtc = new Date(`${pacificDateKey}T12:00:00Z`);
  const dow = noonUtc.getUTCDay(); // 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat

  const inNightSeason = pacificDateKey >= '2026-12-17' && pacificDateKey <= '2027-03-14';
  const isNoNightException = pacificDateKey === '2026-12-24'; // Christmas Eve: official Dec 14 blog
  const isNightDow = dow === 0 || dow >= 3; // Wed-Sun
  let nightOpsToday = inNightSeason && isNightDow && !isNoNightException;

  // Check if a fresh official Stevens Pass blog post (within ~36h of today) explicitly cancels tonight's night ops
  const latestPost = Array.isArray(blogEntries) ? blogEntries[0] : null;
  if (nightOpsToday && latestPost?.text && latestPost?.dateIso) {
    const postMs = Date.parse(latestPost.dateIso);
    const refMs = Date.parse(`${pacificDateKey}T20:00:00Z`); // noon PT on target day
    if (Number.isFinite(postMs) && Number.isFinite(refMs) && Math.abs(refMs - postMs) <= 36 * 3600_000) {
      const txt = `${latestPost.title || ''} ${latestPost.text || ''}`;
      if (
        /no night (?:skiing|ops|operations?) (?:tonight|today)|night (?:skiing|ops|operations?) (?:is |are )?(?:cancell?ed|closed|suspended) (?:tonight|today)|closing (?:early )?at 4(?::00)?\s*p\.?m\.? (?:today|tonight)/i.test(
          txt
        )
      ) {
        nightOpsToday = false;
      }
    }
  }

  const closeTime24 = nightOpsToday ? '22:00' : '16:00';
  return {
    dateKey: pacificDateKey,
    closeTime24,
    closesAt: formatCloseTimeLabel(closeTime24),
    nightOpsToday,
    source: 'Stevens Pass Winter 2026/27 Schedule + Blog',
  };
}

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

export async function onRequestGet({ request, env, waitUntil }) {
  return withEdgeCache(
    request,
    waitUntil,
    'https://cache.pnw-snow.internal/api/resorts/v7',
    180,
    async () => {
      const [
        snoqReportRes,
        snoqHoursRes,
        stevensReportRes,
        stevensBlogRes,
        kongsRes,
        nwacRes,
        cachedAlertsRes,
        stevensCamsHealthRes,
      ] = await Promise.allSettled([
        fetchWithTimeout('https://www.summitatsnoqualmie.com/api/reportpal?resortName=ss&useReportPal=true', {
          headers: { 'user-agent': BROWSER_UA },
        }),
        fetchWithTimeout(
          'https://www.summitatsnoqualmie.com/api/reportpal-hours?resortName=ss&locations=summitWest,alpental,summitCentral,silverFir,summitEast',
          { headers: { 'user-agent': BROWSER_UA } }
        ),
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
        fetchCachedNwsAlerts(env, waitUntil),
        Promise.all(STEVENS_LIVE_CAMS.map((c) => probeBrownriceCamHealth(c))),
      ]);

      const todayKey = getPacificDateKey(Date.now());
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

      if (snoqualmie) {
        let snoqHours = null;
        if (snoqHoursRes.status === 'fulfilled' && snoqHoursRes.value.ok) {
          try {
            snoqHours = parseSnoqualmieHoursForDate(await snoqHoursRes.value.json(), todayKey);
          } catch (e) {
            errors.push(`snoqualmie-hours: ${e.message}`);
          }
        }
        const isSnoqOpen =
          String(snoqualmie.resortStatus || '').toLowerCase() === 'open' ||
          (Number(snoqualmie.liftsOpen) || 0) > 0;
        const fallbackClose = formatCloseTimeLabel(snoqualmie.nightCloseTime || snoqualmie.closeTime);
        snoqualmie.closesAt = isSnoqOpen ? snoqHours?.closesAt || fallbackClose || null : null;
        snoqualmie.closeTime24 = isSnoqOpen ? snoqHours?.closeTime24 || null : null;
        snoqualmie.nightOpsToday = isSnoqOpen ? Boolean(snoqHours?.nightOpsToday) : false;
        snoqualmie.areaHoursToday = snoqHours?.areas || [];
        snoqualmie.hoursSource = snoqHours?.source || null;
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
        if (stevens) {
          const isStevensOpen =
            String(stevens.resortStatus || '').toLowerCase() === 'open' ||
            (Number(stevens.liftsOpen) || 0) > 0;
          const stHours = resolveStevensClosingTime(todayKey, stevensBlogEntries);
          stevens.closesAt = isStevensOpen ? stHours.closesAt : null;
          stevens.closeTime24 = isStevensOpen ? stHours.closeTime24 : null;
          stevens.nightOpsToday = isStevensOpen ? stHours.nightOpsToday : false;
          stevens.hoursSource = stHours.source;
        }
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

      const alerts =
        cachedAlertsRes.status === 'fulfilled' && cachedAlertsRes.value?.alerts
          ? cachedAlertsRes.value.alerts
          : { snoqualmie: [], stevens: [] };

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
