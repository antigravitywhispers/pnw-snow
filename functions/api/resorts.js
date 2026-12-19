import {
  fetchWithTimeout,
  jsonResponse,
  parsePacificWallClockToIso,
  htmlToCleanText,
  decodeHtmlEntities,
  round1,
} from './_lib.js';

const BROWSER_UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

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
  const dailyReportText = rawComments
    .map((c) => htmlToCleanText(c?.text || ''))
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 2400);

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
    const body = htmlToCleanText(m[2]).replace(/\s*\n\s*/g, ' ').trim();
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

export async function onRequestGet() {
  const [
    snoqReportRes,
    snoqPageRes,
    stevensReportRes,
    stevensCamsRes,
    kongsRes,
    nwacRes,
    nwsStevensRes,
    nwsSnoqRes,
  ] = await Promise.allSettled([
    fetchWithTimeout('https://www.summitatsnoqualmie.com/api/reportpal?resortName=ss&useReportPal=true', {
      headers: { 'user-agent': BROWSER_UA },
    }),
    fetchWithTimeout('https://www.summitatsnoqualmie.com/mountain-report', {
      headers: { 'user-agent': BROWSER_UA },
    }),
    fetchWithTimeout('https://www.onthesnow.com/washington/stevens-pass-resort/skireport', {
      headers: { 'user-agent': BROWSER_UA },
    }),
    fetchWithTimeout('https://www.onthesnow.com/washington/stevens-pass-resort/webcams', {
      headers: { 'user-agent': BROWSER_UA },
    }),
    fetchWithTimeout('https://www.kongsbergers.org/GroomingReport.html', {
      headers: { 'user-agent': BROWSER_UA },
    }),
    fetchWithTimeout('https://api.avalanche.org/v2/public/products/map-layer?center_id=NWAC', {
      headers: { 'user-agent': BROWSER_UA },
    }),
    fetchWithTimeout('https://api.weather.gov/alerts/active?point=47.7448,-121.0890', {
      headers: { accept: 'application/geo+json', 'user-agent': '(pnw-snow-hub, antigravitywhispers@gmail.com)' },
    }),
    fetchWithTimeout('https://api.weather.gov/alerts/active?point=47.4204,-121.4138', {
      headers: { accept: 'application/geo+json', 'user-agent': '(pnw-snow-hub, antigravitywhispers@gmail.com)' },
    }),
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

  let snoqualmieCams = [];
  if (snoqPageRes.status === 'fulfilled' && snoqPageRes.value.ok) {
    try {
      snoqualmieCams = parseSnoqualmieCamEmbeds(await snoqPageRes.value.text());
    } catch (e) {
      errors.push(`snoqualmie-cams: ${e.message}`);
    }
  }

  let stevens = null;
  let stevensCams = [];
  try {
    const repHtml =
      stevensReportRes.status === 'fulfilled' && stevensReportRes.value.ok
        ? await stevensReportRes.value.text()
        : '';
    const camHtml =
      stevensCamsRes.status === 'fulfilled' && stevensCamsRes.value.ok
        ? await stevensCamsRes.value.text()
        : '';
    const parsed = parseStevensOnTheSnow(repHtml, camHtml);
    stevens = parsed.resort;
    stevensCams = parsed.cams;
  } catch (e) {
    errors.push(`stevens: ${e.message}`);
  }

  let grooming = null;
  if (kongsRes.status === 'fulfilled' && kongsRes.value.ok) {
    try {
      grooming = parseKongsbergersGrooming(await kongsRes.value.text());
    } catch (e) {
      errors.push(`kongsbergers: ${e.message}`);
    }
  } else {
    errors.push('kongsbergers: upstream unavailable');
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

  return jsonResponse(
    {
      fetchedAtIso: new Date().toISOString(),
      resorts: {
        stevens,
        snoqualmie,
      },
      grooming,
      cams: {
        stevens: stevensCams,
        snoqualmie: snoqualmieCams,
      },
      nwac,
      alerts,
      errors,
    },
    { cacheSeconds: 180 }
  );
}
