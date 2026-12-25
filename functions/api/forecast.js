import { fetchWithTimeout, jsonResponse, withEdgeCache, parsePacificWallClockToIso, mToFt, round1 } from './_lib.js';

const SPOT_COORDS = {
  snoqualmie: { lat: 47.4204, lon: -121.4138, elevM: 945, baseElevFt: 3000 },
  stevens: { lat: 47.7448, lon: -121.089, elevM: 1238, baseElevFt: 4061 },
  cabin_creek: { lat: 47.2965, lon: -121.2886, elevM: 780, baseElevFt: 2500 },
  crystal_springs: { lat: 47.3073, lon: -121.3186, elevM: 760, baseElevFt: 2420 },
  hyak: { lat: 47.3924, lon: -121.391, elevM: 810, baseElevFt: 2600 },
};

const MODELS = ['gfs_hrrr', 'ecmwf_ifs', 'gfs_global', 'gem_hrdps_continental'];

export function parseOpenMeteoForecast(raw, spotId) {
  const hourly = raw?.hourly || {};
  const units = raw?.hourly_units || {};
  const times = hourly.time || [];
  const meta = SPOT_COORDS[spotId] || SPOT_COORDS.stevens;

  const toFreezeFt = (val, unitStr) => {
    if (val == null || Number.isNaN(Number(val))) return null;
    return String(unitStr || '').toLowerCase() === 'ft' ? Math.round(Number(val)) : mToFt(val);
  };

  const hours = [];
  const byDay = new Map();

  for (let i = 0; i < times.length; i++) {
    const timeIso = parsePacificWallClockToIso(times[i]);
    if (!timeIso) continue;
    const dateKey = times[i].slice(0, 10);

    const models = {};
    const snowVals = [];
    const rainVals = [];
    const tempVals = [];
    const freezeVals = [];
    const windVals = [];
    const gustVals = [];
    const cloudVals = [];
    const codeVals = [];

    for (const model of MODELS) {
      const snow = hourly[`snowfall_${model}`]?.[i] ?? null;
      const rain = hourly[`rain_${model}`]?.[i] ?? null;
      const precip = hourly[`precipitation_${model}`]?.[i] ?? null;
      const temp = hourly[`temperature_2m_${model}`]?.[i] ?? null;
      const freezeRaw = hourly[`freezing_level_height_${model}`]?.[i] ?? null;
      const freezeUnit = units[`freezing_level_height_${model}`] || units.freezing_level_height || 'm';
      const freezeFt = toFreezeFt(freezeRaw, freezeUnit);
      const wind = hourly[`wind_speed_10m_${model}`]?.[i] ?? null;
      const gust = hourly[`wind_gusts_10m_${model}`]?.[i] ?? null;
      const cloud = hourly[`cloud_cover_${model}`]?.[i] ?? null;
      const code = hourly[`weather_code_${model}`]?.[i] ?? null;

      if (snow != null || temp != null || wind != null) {
        models[model] = {
          snowfallIn: round1(snow),
          rainIn: round1(rain),
          precipIn: round1(precip),
          tempF: round1(temp),
          freezingLevelFt: freezeFt,
          windMph: round1(wind),
          windGustMph: round1(gust),
          cloudCoverPct: cloud != null ? Math.round(Number(cloud)) : null,
          weatherCode: code != null ? Number(code) : null,
        };
      }
      if (snow != null) snowVals.push(Number(snow));
      if (rain != null) rainVals.push(Number(rain));
      if (temp != null) tempVals.push(Number(temp));
      if (freezeFt != null) freezeVals.push(Number(freezeFt));
      if (wind != null) windVals.push(Number(wind));
      if (gust != null) gustVals.push(Number(gust));
      if (cloud != null) cloudVals.push(Number(cloud));
      if (code != null) codeVals.push(Number(code));
    }

    const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
    const sortedCodes = [...codeVals].sort((a, b) => a - b);
    const medianCode = sortedCodes.length ? sortedCodes[Math.floor(sortedCodes.length / 2)] : null;
    const hourNum = Number(String(times[i]).slice(11, 13));
    const row = {
      timeIso,
      dateKey,
      snowfallIn: round1(avg(snowVals)) ?? 0,
      rainIn: round1(avg(rainVals)) ?? 0,
      tempF: round1(avg(tempVals)),
      freezingLevelFt: freezeVals.length ? Math.round(avg(freezeVals)) : null,
      windMph: round1(avg(windVals)),
      windGustMph: round1(avg(gustVals)),
      cloudCoverPct: cloudVals.length ? Math.round(avg(cloudVals)) : null,
      weatherCode: medianCode,
      models,
    };
    hours.push(row);

    if (!byDay.has(dateKey)) {
      byDay.set(dateKey, {
        dateKey,
        snowIn: 0,
        rainIn: 0,
        temps: [],
        freezes: [],
        winds: [],
        clouds: [],
        dayClouds: [],
        maxWindGustMph: 0,
        sawRain: false,
        sawPostRainFreeze: false,
      });
    }
    const day = byDay.get(dateKey);
    day.snowIn += row.snowfallIn || 0;
    day.rainIn += row.rainIn || 0;
    if (row.tempF != null) day.temps.push(row.tempF);
    if (row.freezingLevelFt != null) day.freezes.push(row.freezingLevelFt);
    if (row.windMph != null) day.winds.push(row.windMph);
    if (row.cloudCoverPct != null) {
      day.clouds.push(row.cloudCoverPct);
      if (hourNum >= 8 && hourNum <= 17) day.dayClouds.push(row.cloudCoverPct);
    }
    if ((row.windGustMph || 0) > day.maxWindGustMph) day.maxWindGustMph = row.windGustMph;
    if ((row.rainIn || 0) >= 0.08) day.sawRain = true;
    if (day.sawRain && row.tempF != null && row.tempF <= 30) day.sawPostRainFreeze = true;
  }

  const daily = [...byDay.values()].map((d) => {
    const cloudPool = d.dayClouds.length ? d.dayClouds : d.clouds;
    return {
      dateKey: d.dateKey,
      snowIn: round1(d.snowIn) ?? 0,
      rainIn: round1(d.rainIn) ?? 0,
      tempAvgF: d.temps.length ? round1(d.temps.reduce((a, b) => a + b, 0) / d.temps.length) : null,
      tempMinF: d.temps.length ? round1(Math.min(...d.temps)) : null,
      tempMaxF: d.temps.length ? round1(Math.max(...d.temps)) : null,
      avgFreezingFt: d.freezes.length ? Math.round(d.freezes.reduce((a, b) => a + b, 0) / d.freezes.length) : null,
      avgWindMph: d.winds.length ? round1(d.winds.reduce((a, b) => a + b, 0) / d.winds.length) : 0,
      maxWindGustMph: round1(d.maxWindGustMph) ?? 0,
      avgCloudCoverPct: cloudPool.length ? Math.round(cloudPool.reduce((a, b) => a + b, 0) / cloudPool.length) : null,
      hadRainThenFreeze: d.sawPostRainFreeze,
    };
  });

  return {
    spotId,
    baseElevFt: meta.baseElevFt,
    fetchedAtIso: new Date().toISOString(),
    hours,
    daily,
  };
}

async function fetchSpotForecast(spotId, modelsList = MODELS) {
  const meta = SPOT_COORDS[spotId] || SPOT_COORDS.stevens;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${meta.lat}&longitude=${meta.lon}` +
    `&elevation=${meta.elevM}` +
    `&hourly=snowfall,rain,precipitation,temperature_2m,freezing_level_height,wind_speed_10m,wind_gusts_10m,cloud_cover,weather_code` +
    `&models=${modelsList.join(',')}` +
    `&precipitation_unit=inch&temperature_unit=fahrenheit&wind_speed_unit=mph` +
    `&timezone=America/Los_Angeles&forecast_days=7`;
  const res = await fetchWithTimeout(url, {}, 12000);
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const raw = await res.json();
  return parseOpenMeteoForecast(raw, spotId);
}

export async function onRequestGet({ request, waitUntil }) {
  const url = new URL(request.url);
  const mode = url.searchParams.get('mode') || 'spot';
  const spotId = url.searchParams.get('spot') || 'snoqualmie';
  const cacheUrl = `https://cache.pnw-snow.internal/api/forecast/v4?mode=${encodeURIComponent(mode)}&spot=${encodeURIComponent(spotId)}`;

  return withEdgeCache(request, waitUntil, cacheUrl, 600, async () => {
    try {
      if (mode === 'all') {
        const spotIds = Object.keys(SPOT_COORDS);
        const settled = await Promise.allSettled(spotIds.map((id) => fetchSpotForecast(id)));
        const bySpot = {};
        const dailyBySpot = {};
        const errors = [];
        settled.forEach((res, idx) => {
          const id = spotIds[idx];
          if (res.status === 'fulfilled') {
            bySpot[id] = res.value;
            dailyBySpot[id] = res.value.daily;
          } else {
            errors.push(`${id}: ${res.reason?.message || 'failed'}`);
          }
        });
        return jsonResponse({ fetchedAtIso: new Date().toISOString(), bySpot, dailyBySpot, errors }, { cacheSeconds: 600 });
      }

      const data = await fetchSpotForecast(spotId);
      return jsonResponse(data, { cacheSeconds: 600 });
    } catch (err) {
      return jsonResponse({ error: String(err?.message || err) }, { status: 502, cacheSeconds: 0 });
    }
  });
}
