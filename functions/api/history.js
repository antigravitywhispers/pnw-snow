import { fetchWithTimeout, jsonResponse, withEdgeCache, parsePacificWallClockToIso, mToFt, round1 } from './_lib.js';

const SNOTEL_STATIONS = [
  {
    id: '672:WA:SNTL',
    spotId: 'snoqualmie',
    name: 'Olallie Meadows (Snoqualmie)',
    shortName: 'Snoqualmie (Olallie)',
    elevFt: 4010,
    lat: 47.3741,
    lon: -121.4421,
    color: '#7c3aed',
  },
  {
    id: '791:WA:SNTL',
    spotId: 'stevens',
    name: 'Stevens Pass SNOTEL',
    shortName: 'Stevens SNOTEL',
    elevFt: 3940,
    lat: 47.7461,
    lon: -121.0929,
    color: '#0284c7',
  },
  {
    id: '788:WA:SNTL',
    spotId: 'cabin_creek',
    name: 'Stampede Pass (Cabin Creek / Crystal)',
    shortName: 'Stampede (XC)',
    elevFt: 3850,
    lat: 47.2743,
    lon: -121.3416,
    color: '#059669',
  },
];

const WEATHER_POINTS = [
  { spotId: 'snoqualmie', label: 'Snoqualmie Base', lat: 47.4204, lon: -121.4138, elevM: 945, color: '#7c3aed' },
  { spotId: 'stevens', label: 'Stevens Pass', lat: 47.7448, lon: -121.089, elevM: 1238, color: '#0284c7' },
  { spotId: 'cabin_creek', label: 'Cabin Creek / Crystal XC', lat: 47.276, lon: -121.273, elevM: 775, color: '#059669' },
];

export function parseSnotelHistory(rawList = []) {
  const stations = [];
  const metaMap = Object.fromEntries(SNOTEL_STATIONS.map((s) => [s.id, s]));

  for (const item of rawList || []) {
    const triplet = item.stationTriplet;
    const meta = metaMap[triplet] || {
      id: triplet,
      spotId: 'stevens',
      name: triplet,
      shortName: triplet,
      elevFt: null,
      color: '#64748b',
    };

    const byTime = new Map();
    for (const series of item.data || []) {
      const code = series?.stationElement?.elementCode;
      for (const v of series.values || []) {
        if (v.value == null) continue;
        // SNOTEL AWDB hourly timestamps in WA are Pacific Standard Time year-round
        const timeIso = parsePacificWallClockToIso(v.date, { forcePst: true });
        if (!timeIso) continue;
        if (!byTime.has(timeIso)) byTime.set(timeIso, { timeIso, ts: Date.parse(timeIso) });
        const pt = byTime.get(timeIso);
        if (code === 'SNWD') pt.snowDepthIn = round1(v.value);
        if (code === 'TOBS') pt.tempF = round1(v.value);
        if (code === 'WTEQ') pt.sweIn = round1(v.value);
        if (code === 'PREC') pt.cumPrecipIn = round1(v.value);
      }
    }

    const points = [...byTime.values()].sort((a, b) => a.ts - b.ts);
    // Compute hourly precip delta & snow depth delta cleanly
    for (let i = 0; i < points.length; i++) {
      const prev = i > 0 ? points[i - 1] : null;
      const cur = points[i];
      if (prev && cur.cumPrecipIn != null && prev.cumPrecipIn != null) {
        const dp = round1(Math.max(0, cur.cumPrecipIn - prev.cumPrecipIn));
        cur.precipDeltaIn = dp <= 2.5 ? dp : 0; // guard sensor reset jumps
      } else {
        cur.precipDeltaIn = 0;
      }
      if (prev && cur.snowDepthIn != null && prev.snowDepthIn != null) {
        cur.depthDeltaIn = round1(cur.snowDepthIn - prev.snowDepthIn);
      } else {
        cur.depthDeltaIn = 0;
      }
    }

    const latest = [...points].reverse().find((p) => p.snowDepthIn != null || p.tempF != null) || null;
    const nowMs = latest?.ts || Date.now();
    const sumSince = (hoursBack) => {
      const cutoff = nowMs - hoursBack * 3600_000;
      const slice = points.filter((p) => p.ts >= cutoff);
      const firstDepth = slice.find((p) => p.snowDepthIn != null)?.snowDepthIn ?? null;
      const lastDepth = [...slice].reverse().find((p) => p.snowDepthIn != null)?.snowDepthIn ?? null;
      const precipTotal = round1(slice.reduce((acc, p) => acc + (p.precipDeltaIn || 0), 0));
      const rainHours = slice.filter((p) => (p.precipDeltaIn || 0) >= 0.05 && p.tempF != null && p.tempF >= 34).length;
      const depthChange = firstDepth != null && lastDepth != null ? round1(lastDepth - firstDepth) : null;
      return { depthChangeIn: depthChange, precipIn: precipTotal, rainHours };
    };

    stations.push({
      ...meta,
      latest,
      summary24h: sumSince(24),
      summary48h: sumSince(48),
      summary72h: sumSince(72),
      summary7d: sumSince(168),
      points,
    });
  }

  return stations;
}

export function parseOpenMeteoPast(raw, meta) {
  const hourly = raw?.hourly || {};
  const units = raw?.hourly_units || {};
  const freezeIsFt = String(units.freezing_level_height || '').toLowerCase() === 'ft';
  const times = hourly.time || [];
  const points = [];
  for (let i = 0; i < times.length; i++) {
    const timeIso = parsePacificWallClockToIso(times[i]);
    if (!timeIso) continue;
    const snow = round1(hourly.snowfall?.[i]) ?? 0;
    const rain = round1(hourly.rain?.[i]) ?? 0;
    const temp = round1(hourly.temperature_2m?.[i]);
    const wind = round1(hourly.wind_speed_10m?.[i]);
    const gust = round1(hourly.wind_gusts_10m?.[i]);
    const freezeRaw = hourly.freezing_level_height?.[i];
    const freezeFt = freezeRaw != null ? (freezeIsFt ? Math.round(Number(freezeRaw)) : mToFt(freezeRaw)) : null;
    points.push({
      timeIso,
      ts: Date.parse(timeIso),
      snowfallIn: snow,
      rainIn: rain,
      precipIn: round1(hourly.precipitation?.[i]) ?? round1(rain + snow / 10),
      tempF: temp,
      windMph: wind,
      windGustMph: gust,
      freezingLevelFt: freezeFt,
    });
  }

  const nowMs = Date.now();
  const validPoints = points.filter((p) => p.ts <= nowMs + 3600_000);
  const roll = (hoursBack) => {
    const cutoff = nowMs - hoursBack * 3600_000;
    const slice = validPoints.filter((p) => p.ts >= cutoff);
    let sawRain = false;
    let rainThenFreeze = false;
    for (const p of slice) {
      if ((p.rainIn || 0) >= 0.06) sawRain = true;
      if (sawRain && p.tempF != null && p.tempF <= 30) rainThenFreeze = true;
    }
    return {
      snowIn: round1(slice.reduce((a, p) => a + (p.snowfallIn || 0), 0)) ?? 0,
      rainIn: round1(slice.reduce((a, p) => a + (p.rainIn || 0), 0)) ?? 0,
      maxWindGustMph: slice.length ? round1(Math.max(...slice.map((p) => p.windGustMph || 0))) : 0,
      hadRainThenFreeze: rainThenFreeze,
    };
  };

  const latest = validPoints[validPoints.length - 1] || null;
  return {
    ...meta,
    latest,
    roll24h: roll(24),
    roll48h: roll(48),
    roll72h: roll(72),
    roll7d: roll(168),
    points: validPoints,
  };
}

export async function onRequestGet({ request, waitUntil }) {
  return withEdgeCache(
    request,
    waitUntil,
    'https://cache.pnw-snow.internal/api/history/v3',
    300,
    async () => {
      const triplets = SNOTEL_STATIONS.map((s) => s.id).join(',');
      const snotelUrl =
        `https://wcc.sc.egov.usda.gov/awdbRestApi/services/v1/data` +
        `?stationTriplets=${encodeURIComponent(triplets)}` +
        `&elements=SNWD,WTEQ,TOBS,PREC&duration=HOURLY&beginDate=-168&endDate=0`;

      const pastUrls = WEATHER_POINTS.map(
        (wp) =>
          `https://api.open-meteo.com/v1/forecast?latitude=${wp.lat}&longitude=${wp.lon}&elevation=${wp.elevM}` +
          `&hourly=snowfall,rain,precipitation,temperature_2m,freezing_level_height,wind_speed_10m,wind_gusts_10m` +
          `&precipitation_unit=inch&temperature_unit=fahrenheit&wind_speed_unit=mph` +
          `&timezone=America/Los_Angeles&past_days=7&forecast_days=1`
      );

      const [snotelRes, ...pastRes] = await Promise.allSettled([
        fetchWithTimeout(snotelUrl, {}, 16000),
        ...pastUrls.map((u) => fetchWithTimeout(u, {}, 12000)),
      ]);

      const errors = [];
      let snotel = [];
      if (snotelRes.status === 'fulfilled' && snotelRes.value.ok) {
        try {
          snotel = parseSnotelHistory(await snotelRes.value.json());
        } catch (e) {
          errors.push(`snotel: ${e.message}`);
        }
      } else {
        errors.push('snotel: upstream unavailable');
      }

      const weatherHistory = {};
      for (let i = 0; i < WEATHER_POINTS.length; i++) {
        const wp = WEATHER_POINTS[i];
        const r = pastRes[i];
        if (r?.status === 'fulfilled' && r.value.ok) {
          try {
            weatherHistory[wp.spotId] = parseOpenMeteoPast(await r.value.json(), wp);
          } catch (e) {
            errors.push(`past-${wp.spotId}: ${e.message}`);
          }
        } else {
          errors.push(`past-${wp.spotId}: upstream unavailable`);
        }
      }

      const cacheSec = snotel.length ? 300 : 30;
      return jsonResponse(
        {
          fetchedAtIso: new Date().toISOString(),
          snotel,
          weatherHistory,
          errors,
        },
        { cacheSeconds: cacheSec, headers: snotel.length ? {} : { 'x-cache-ttl': '30' } }
      );
    }
  );
}
