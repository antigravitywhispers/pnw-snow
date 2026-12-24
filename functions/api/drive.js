import { fetchWithTimeout, jsonResponse, withEdgeCache, round1 } from './_lib.js';

const KIRKLAND = { lat: 47.6754, lon: -122.1963 };
export const DRIVE_GOOGLE_TTL_SEC = 900; // 15-minute global shared cache when Google Maps Routes API is active
export const DRIVE_FALLBACK_TTL_SEC = 180; // 3-minute cache when using TomTom/OSRM fallback

/**
 * Global Cloudflare KV-backed cache helper for /api/drive so every PoP worldwide
 * shares one 15-minute Google Maps Routes snapshot instead of triggering per-PoP misses.
 */
export async function getOrFillDriveKvCache(kv, kvKey, ttlSeconds, nowMs, producer, waitUntil = null) {
  if (kv && ttlSeconds > 0) {
    try {
      const cached = await kv.get(kvKey, 'json');
      if (cached && cached.payload && Number(cached.expiresAtMs) > nowMs) {
        const remainingSec = Math.max(15, Math.ceil((Number(cached.expiresAtMs) - nowMs) / 1000));
        return { payload: cached.payload, hit: true, remainingSec };
      }
    } catch {}
  }

  const payload = await producer();
  const effectiveTtl = Number(payload?.cacheTtlSeconds) > 0 ? Number(payload.cacheTtlSeconds) : ttlSeconds;
  if (kv && effectiveTtl > 0 && payload) {
    const entry = {
      fetchedAtMs: nowMs,
      expiresAtMs: nowMs + effectiveTtl * 1000,
      payload,
    };
    const putPromise = kv
      .put(kvKey, JSON.stringify(entry), { expirationTtl: Math.max(60, effectiveTtl) })
      .catch(() => {});
    if (typeof waitUntil === 'function') waitUntil(putPromise);
    else await putPromise;
  }
  return { payload, hit: false, remainingSec: effectiveTtl };
}

const DESTINATIONS = [
  { id: 'snoqualmie', name: 'Summit at Snoqualmie', corridor: 'I-90', lat: 47.4204, lon: -121.4138, baseMin: 48, baseMi: 51, passShare: 0.5 },
  { id: 'stevens', name: 'Stevens Pass', corridor: 'US-2', lat: 47.7448, lon: -121.089, baseMin: 80, baseMi: 70, passShare: 0 },
  { id: 'hyak', name: 'Hyak Sno-Park', corridor: 'I-90', lat: 47.3924, lon: -121.391, baseMin: 50, baseMi: 53.3, passShare: 0.55, derivedI90: true, corridorFraction: 0.223 },
  { id: 'crystal_springs', name: 'Crystal Springs / Erling Stordahl', corridor: 'I-90', lat: 47.3073, lon: -121.3186, baseMin: 57, baseMi: 61.6, passShare: 0.72, derivedI90: true, corridorFraction: 0.98 },
  { id: 'cabin_creek', name: 'Cabin Creek Sno-Park', corridor: 'I-90', lat: 47.2965, lon: -121.2886, baseMin: 56, baseMi: 62, passShare: 0.75 },
];

const PRIMARY_DESTINATIONS = DESTINATIONS.filter((d) => !d.derivedI90);

function sliceCorridorPolyline(coords, targetLon, targetLat) {
  if (!Array.isArray(coords) || coords.length < 2) {
    return [
      [KIRKLAND.lon, KIRKLAND.lat],
      [targetLon, targetLat],
    ];
  }
  let bestIdx = coords.length - 1;
  let bestDist2 = Infinity;
  for (let i = 1; i < coords.length; i++) {
    const [lon, lat] = coords[i];
    const dx = lon - targetLon;
    const dy = lat - targetLat;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDist2) {
      bestDist2 = d2;
      bestIdx = i;
    }
  }
  const sliced = coords.slice(0, bestIdx + 1);
  const last = sliced[sliced.length - 1];
  if (!last || Math.hypot(last[0] - targetLon, last[1] - targetLat) > 0.003) {
    sliced.push([targetLon, targetLat]);
  }
  return sliced;
}

/**
 * Derive intermediate I-90 corridor destinations (Hyak, Crystal Springs) from the two
 * live I-90 anchor routes (Snoqualmie Pass MP 52 and Cabin Creek MP 63) to save 40%
 * of routing API quota while staying within ~0-1 min of direct Google Maps queries.
 */
export function deriveI90CorridorRoute(dest, snoqRoute, cabinRoute, googleMapsUrl) {
  const frac = Math.min(1, Math.max(0, Number(dest.corridorFraction ?? 0.5)));
  const hasBoth =
    snoqRoute &&
    cabinRoute &&
    Number.isFinite(snoqRoute.durationMin) &&
    Number.isFinite(cabinRoute.durationMin) &&
    snoqRoute.provider === cabinRoute.provider;

  if (hasBoth) {
    const durationMin = Math.max(
      snoqRoute.durationMin,
      Math.round(snoqRoute.durationMin + (cabinRoute.durationMin - snoqRoute.durationMin) * frac)
    );
    const hasHist =
      Number.isFinite(snoqRoute.historicDurationMin) && Number.isFinite(cabinRoute.historicDurationMin);
    const historicDurationMin = hasHist
      ? Math.round(snoqRoute.historicDurationMin + (cabinRoute.historicDurationMin - snoqRoute.historicDurationMin) * frac)
      : dest.baseMin;
    const trafficDelayMin = snoqRoute.isLiveTraffic ? Math.max(0, durationMin - historicDurationMin) : null;
    const hasDist = Number.isFinite(snoqRoute.distanceMi) && Number.isFinite(cabinRoute.distanceMi);
    const distanceMi = hasDist
      ? round1(snoqRoute.distanceMi + (cabinRoute.distanceMi - snoqRoute.distanceMi) * frac)
      : dest.baseMi;
    return {
      spotId: dest.id,
      name: dest.name,
      corridor: dest.corridor,
      durationMin,
      historicDurationMin,
      freeFlowDurationMin: historicDurationMin,
      trafficDelayMin,
      distanceMi,
      provider: cabinRoute.provider,
      source:
        cabinRoute.provider === 'google'
          ? 'Google Maps Live Traffic (I-90 corridor)'
          : cabinRoute.source,
      isLiveTraffic: Boolean(cabinRoute.isLiveTraffic),
      derivedFromCorridor: true,
      coords: sliceCorridorPolyline(cabinRoute.coords, dest.lon, dest.lat),
      googleMapsUrl,
    };
  }

  // Fallback if only one anchor route succeeded
  const anchor = cabinRoute?.isLiveTraffic ? cabinRoute : snoqRoute;
  if (anchor && Number.isFinite(anchor.durationMin)) {
    const offsetMin = anchor.spotId === 'cabin_creek' ? dest.baseMin - 56 : dest.baseMin - 48;
    const durationMin = Math.max(20, anchor.durationMin + offsetMin);
    const historicDurationMin = Number.isFinite(anchor.historicDurationMin)
      ? Math.max(20, anchor.historicDurationMin + offsetMin)
      : dest.baseMin;
    return {
      spotId: dest.id,
      name: dest.name,
      corridor: dest.corridor,
      durationMin,
      historicDurationMin,
      freeFlowDurationMin: historicDurationMin,
      trafficDelayMin: anchor.isLiveTraffic ? Math.max(0, durationMin - historicDurationMin) : null,
      distanceMi: dest.baseMi,
      provider: anchor.provider,
      source: anchor.provider === 'google' ? 'Google Maps Live Traffic (I-90 corridor)' : anchor.source,
      isLiveTraffic: Boolean(anchor.isLiveTraffic),
      derivedFromCorridor: true,
      coords: sliceCorridorPolyline(anchor.coords, dest.lon, dest.lat),
      googleMapsUrl,
    };
  }

  return {
    spotId: dest.id,
    name: dest.name,
    corridor: dest.corridor,
    durationMin: dest.baseMin,
    historicDurationMin: dest.baseMin,
    trafficDelayMin: null,
    distanceMi: dest.baseMi,
    provider: 'baseline',
    source: 'Baseline Estimate',
    isLiveTraffic: false,
    derivedFromCorridor: true,
    coords: [
      [KIRKLAND.lon, KIRKLAND.lat],
      [dest.lon, dest.lat],
    ],
    googleMapsUrl,
  };
}

export function decodeGooglePolyline(encoded = '') {
  if (!encoded || typeof encoded !== 'string') return [];
  const pts = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let b;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    pts.push([round1((lng / 1e5) * 1000) / 1000, round1((lat / 1e5) * 1000) / 1000]);
  }
  const step = Math.max(1, Math.floor(pts.length / 45));
  return pts.filter((_, idx) => idx % step === 0 || idx === pts.length - 1);
}

export function parseGoogleComputeRoutes(payload, dest, googleMapsUrl) {
  const route = payload?.routes?.[0];
  if (!route) return null;
  const parseSec = (v) => {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    const m = String(v || '').match(/^(\d+(?:\.\d+)?)s$/);
    return m ? Number(m[1]) : null;
  };
  const durSec = parseSec(route.duration);
  if (durSec == null) return null;
  const staticSec = parseSec(route.staticDuration);
  const durationMin = Math.round(durSec / 60);
  const historicDurationMin = staticSec != null ? Math.round(staticSec / 60) : null;
  const trafficDelayMin =
    historicDurationMin != null ? Math.max(0, durationMin - historicDurationMin) : 0;
  const coords = decodeGooglePolyline(route.polyline?.encodedPolyline || '');
  return {
    spotId: dest.id,
    name: dest.name,
    corridor: dest.corridor,
    durationMin,
    historicDurationMin,
    freeFlowDurationMin: historicDurationMin,
    trafficDelayMin,
    distanceMi: route.distanceMeters ? round1(route.distanceMeters / 1609.34) : dest.baseMi,
    provider: 'google',
    source: 'Google Maps Live Traffic',
    isLiveTraffic: true,
    coords: coords.length >= 2 ? coords : [[KIRKLAND.lon, KIRKLAND.lat], [dest.lon, dest.lat]],
    googleMapsUrl,
  };
}

function parseWsdotDotNetDate(val) {
  if (!val) return null;
  if (typeof val === 'string') {
    const m = val.match(/\/Date\((\d+)(?:[+-]\d{4})?\)\//);
    if (m) return new Date(Number(m[1])).toISOString();
    const ts = Date.parse(val);
    if (Number.isFinite(ts)) return new Date(ts).toISOString();
  }
  return null;
}

export function parseWsdotTravelTimes(rawList) {
  const list = Array.isArray(rawList) ? rawList : [];
  const norm = list
    .map((item) => {
      const id = Number(item.travelTimeID ?? item.TravelTimeID);
      const route = String(item.route ?? item.Name ?? item.Description ?? '').trim();
      const currentMin = Number(item.currentTime ?? item.CurrentTime);
      const averageMin = Number(item.averageTime ?? item.AverageTime);
      const distanceMi = Number(item.distance ?? item.Distance);
      const status = String(item.laneStatus ?? 'Open').trim();
      const coveredRoutes = String(item.coveredRoutes ?? item.StartPoint?.RoadName ?? '').trim();
      const updatedIso = parseWsdotDotNetDate(item.timeUpdated ?? item.TimeUpdated);
      if (!route || !Number.isFinite(currentMin) || !Number.isFinite(averageMin)) return null;
      return {
        id: Number.isFinite(id) ? id : null,
        route,
        coveredRoutes,
        distanceMi: Number.isFinite(distanceMi) ? round1(distanceMi) : null,
        currentMin: Math.round(currentMin),
        averageMin: Math.round(averageMin),
        delayMin: currentMin > 0 && averageMin > 0 ? Math.max(0, Math.round(currentMin - averageMin)) : 0,
        status,
        updatedIso,
      };
    })
    .filter(Boolean);

  const pick = (idMatch, re) =>
    norm.find((x) => x.id === idMatch) || norm.find((x) => re.test(x.route)) || null;

  const i90PassEb = pick(114, /north\s*bend\s+to\s+ellensburg/i);
  const i90PassWb = pick(115, /ellensburg\s+to\s+north\s*bend/i);
  const i90ApproachEb = pick(5, /^bellevue\s+to\s+issaquah$/i);
  const i90ApproachWb = pick(8, /^issaquah\s+to\s+bellevue$/i);

  return {
    i90PassEb,
    i90PassWb,
    i90ApproachEb,
    i90ApproachWb,
    updatedIso: i90PassEb?.updatedIso || i90ApproachEb?.updatedIso || null,
    source: 'WSDOT Real-Time Travel Sensors',
  };
}

export function applyWsdotCorridorBlend(route, dest, wsdotTravelTimes) {
  if (!route || !dest || dest.corridor !== 'I-90' || !wsdotTravelTimes) return route;
  // When Google Maps live traffic is active, keep Google's direct crowd-probe ETA untouched
  if (route.provider === 'google') return route;

  const passEb = wsdotTravelTimes.i90PassEb;
  const appEb = wsdotTravelTimes.i90ApproachEb;
  const passDelayMin =
    passEb && passEb.currentMin > 0 && passEb.averageMin > 0 && !/closed/i.test(passEb.status || '')
      ? Math.max(0, passEb.currentMin - passEb.averageMin)
      : 0;
  const approachDelayMin =
    appEb && appEb.currentMin > 0 && appEb.averageMin > 0 && !/closed/i.test(appEb.status || '')
      ? Math.max(0, appEb.currentMin - appEb.averageMin)
      : 0;

  const share = dest.passShare || 0.5;
  // Ignore minor <= 4 min sensor jitter on clear roads; blend whenever pass sensors show meaningful slowdown
  const wsdotPassShareDelay = passDelayMin >= 5 ? Math.round(passDelayMin * share) : 0;
  const wsdotApproachDelay = approachDelayMin >= 4 ? approachDelayMin : 0;
  const wsdotEstDelayMin = wsdotPassShareDelay + wsdotApproachDelay;

  if (wsdotEstDelayMin <= 0) {
    return { ...route, wsdotDelayMin: 0, wsdotBlended: false };
  }

  const existingDelay = route.trafficDelayMin ?? 0;
  if (wsdotEstDelayMin <= existingDelay) {
    return { ...route, wsdotDelayMin: wsdotEstDelayMin, wsdotBlended: false };
  }

  const baseMin =
    route.historicDurationMin ??
    route.freeFlowDurationMin ??
    Math.max(dest.baseMin, route.durationMin - existingDelay);
  const blendedDurationMin = Math.max(route.durationMin, baseMin + wsdotEstDelayMin);
  const blendedDelayMin = Math.max(existingDelay, wsdotEstDelayMin);

  return {
    ...route,
    durationMin: blendedDurationMin,
    historicDurationMin: route.historicDurationMin ?? baseMin,
    trafficDelayMin: blendedDelayMin,
    tomtomDelayMin: route.provider === 'tomtom' ? existingDelay : null,
    wsdotDelayMin: wsdotEstDelayMin,
    wsdotBlended: true,
    isLiveTraffic: true,
    source:
      route.provider === 'tomtom'
        ? 'TomTom + WSDOT I-90 Sensors'
        : 'WSDOT I-90 Sensors + OSRM',
  };
}

export function parseWsdotPassReports(geojson) {
  const passes = {};
  for (const feat of geojson?.features || []) {
    const a = feat?.attributes || {};
    const name = String(a.PassName || '');
    const lower = name.toLowerCase();
    if (lower.includes('stevens')) {
      passes.stevens = {
        passName: name,
        corridor: 'US-2',
        elevationFt: a.Elevation ?? 4061,
        weather: String(a.Weather || '').trim(),
        roadCondition: String(a.RoadCondition || '').trim(),
        eastbound: String(a.PublicMessage1 || '').trim(),
        westbound: String(a.PublicMessage2 || '').trim(),
        sourceUrl: 'https://wsdot.com/travel/real-time/mountainpasses/stevens',
      };
    } else if (lower.includes('snoqualmie')) {
      passes.snoqualmie = {
        passName: name,
        corridor: 'I-90',
        elevationFt: a.Elevation ?? 3022,
        weather: String(a.Weather || '').trim(),
        roadCondition: String(a.RoadCondition || '').trim(),
        eastbound: String(a.PublicMessage1 || '').trim(),
        westbound: String(a.PublicMessage2 || '').trim(),
        sourceUrl: 'https://wsdot.com/travel/real-time/mountainpasses/snoqualmie',
      };
    }
  }
  return passes;
}

export function parseWsdotRoadAlerts(geojson) {
  const keepRoads = /^(US\s*2|I-?90|I-?405|SR\s*520|SR\s*522|SR\s*906)$/i;
  return (geojson?.features || [])
    .map((f) => {
      const a = f?.attributes || {};
      return {
        id: a.OBJECTID,
        road: String(a.Road || '').trim(),
        direction: String(a.RoadDirection || '').trim(),
        category: a.EventCategoryDescription || 'Alert',
        priority: a.EventPriorityID ?? 4,
        roadClosedFlag: Number(a.RoadClosedFlag) || 0,
        headline: String(a.HeadlineMessage || '').trim(),
        updatedIso: a.LastModifiedDate ? new Date(a.LastModifiedDate).toISOString() : null,
      };
    })
    .filter((a) => keepRoads.test(a.road) && a.headline)
    .sort((a, b) => b.roadClosedFlag - a.roadClosedFlag || a.priority - b.priority)
    .slice(0, 12);
}

export function parseWsdotCamsAndWeather(camsJson, wxJson) {
  // Exclude cameras currently returning WSDOT's static "image unavailable" placeholder
  const excludedPatterns = [
    /airports\/Easton/i,
    /\bEaston\b/i,
    /Big Windy/i,
    /Big Creek/i,
    /Ensign Ranch/i,
    /West Nelson/i,
  ];
  const priorityTitles = [
    { match: /West Stevens Pass.*Ski Lodge/i, spotId: 'stevens', priority: 1, featured: true },
    { match: /East Stevens Pass Summit/i, spotId: 'stevens', priority: 1 },
    { match: /Old Faithful|Skykomish|Scenic|Deception/i, spotId: 'stevens', priority: 2 },
    { match: /Snoqualmie Summit/i, spotId: 'snoqualmie', priority: 1, featured: true },
    { match: /Stampede Pass|Cabin Creek|Price Creek/i, spotId: 'cabin_creek', priority: 1 },
    { match: /Hyak/i, spotId: 'hyak', priority: 2 },
    { match: /Franklin Falls|Denny Creek|Asahel/i, spotId: 'snoqualmie', priority: 2 },
  ];

  const cams = [];
  const seen = new Set();
  for (const f of camsJson?.features || []) {
    const a = f?.attributes || {};
    const g = f?.geometry || {};
    const title = String(a.CameraTitle || '').trim();
    const img = String(a.ImageURL || '').trim();
    if (!title || !img || seen.has(img)) continue;
    if (excludedPatterns.some((re) => re.test(title) || re.test(img))) continue;
    const rule = priorityTitles.find((r) => r.match.test(title));
    if (!rule) continue;
    seen.add(img);
    cams.push({
      id: `wsdot-${a.OBJECTID}`,
      spotId: rule.spotId,
      title,
      corridor: rule.spotId === 'stevens' ? 'US-2' : 'I-90',
      priority: rule.priority,
      kind: 'image',
      imageUrl: `/api/cam-proxy?url=${encodeURIComponent(img)}`,
      fallbackUrl: img,
      lat: g.y ?? null,
      lon: g.x ?? null,
      sourceUrl:
        rule.spotId === 'stevens'
          ? 'https://wsdot.com/travel/real-time/mountainpasses/stevens'
          : 'https://wsdot.com/travel/real-time/mountainpasses/snoqualmie',
    });
  }
  const sortCams = (arr) => arr.sort((a, b) => a.priority - b.priority || a.title.localeCompare(b.title));
  // Balance corridors explicitly so alphabetical I-90 sorting never starves US-2 Stevens Pass cams
  const i90SnoqCams = sortCams(cams.filter((c) => c.spotId === 'snoqualmie')).slice(0, 5);
  const us2Cams = sortCams(cams.filter((c) => c.corridor === 'US-2')).slice(0, 4);
  const i90XcCams = sortCams(cams.filter((c) => c.spotId === 'cabin_creek' || c.spotId === 'hyak')).slice(0, 5);
  const balancedCams = [...i90SnoqCams, ...us2Cams, ...i90XcCams];

  const weatherStations = (wxJson?.features || [])
    .map((f) => {
      const a = f?.attributes || {};
      const g = f?.geometry || {};
      // Note WSDOT's live schema typo: "TemperatureFarhenheit"
      const tempF = Number(a.TemperatureFarhenheit ?? a.TemperatureInFahrenheit);
      const windMph = Number(a.WindSpeed ?? a.WindSpeedInMPH);
      return {
        id: `wsdot-wx-${a.OBJECTID}`,
        name: String(a.WeatherStationDescription || a.StationName || '').trim(),
        tempF: Number.isFinite(tempF) ? tempF : null,
        windMph: Number.isFinite(windMph) ? windMph : null,
        windDir: a.CardinalCompassDirection && a.CardinalCompassDirection !== 'N/A' ? a.CardinalCompassDirection : null,
        updatedIso: a.WeatherReportDateTime ? new Date(a.WeatherReportDateTime).toISOString() : null,
        lat: g.y ?? null,
        lon: g.x ?? null,
      };
    })
    .filter((w) => w.name && (w.tempF != null || w.windMph != null));

  return { cams: balancedCams, weatherStations };
}

async function fetchRouteForDest(dest, { googleKey = '', tomtomKey = '', errors = null } = {}) {
  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${KIRKLAND.lat},${KIRKLAND.lon}&destination=${dest.lat},${dest.lon}&travelmode=driving`;

  // 1) Primary (when configured): Google Maps Routes API v2 (TRAFFIC_AWARE_OPTIMAL + staticDuration baseline)
  if (googleKey) {
    try {
      const gRes = await fetchWithTimeout(
        'https://routes.googleapis.com/directions/v2:computeRoutes',
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'X-Goog-Api-Key': googleKey,
            'X-Goog-FieldMask':
              'routes.duration,routes.staticDuration,routes.distanceMeters,routes.polyline.encodedPolyline',
          },
          body: JSON.stringify({
            origin: { location: { latLng: { latitude: KIRKLAND.lat, longitude: KIRKLAND.lon } } },
            destination: { location: { latLng: { latitude: dest.lat, longitude: dest.lon } } },
            travelMode: 'DRIVE',
            routingPreference: 'TRAFFIC_AWARE_OPTIMAL',
          }),
        },
        8000
      );
      if (gRes.ok) {
        const parsed = parseGoogleComputeRoutes(await gRes.json(), dest, googleMapsUrl);
        if (parsed) return parsed;
      } else if (Array.isArray(errors)) {
        let reason = '';
        try {
          const errJson = await gRes.json();
          reason = [errJson?.error?.status, errJson?.error?.message].filter(Boolean).join(': ').slice(0, 140);
        } catch {}
        errors.push(`google-${dest.id}: HTTP ${gRes.status}${reason ? ` (${reason})` : ''}`);
      }
    } catch (e) {
      if (Array.isArray(errors)) errors.push(`google-${dest.id}: ${e?.message || 'fetch failed'}`);
    }
  }

  // 2) TomTom Routing API (live traffic + historic baseline; blended with WSDOT I-90 sensors downstream)
  if (tomtomKey) {
    try {
      const ttUrl =
        `https://api.tomtom.com/routing/1/calculateRoute/` +
        `${KIRKLAND.lat},${KIRKLAND.lon}:${dest.lat},${dest.lon}/json` +
        `?traffic=true&departAt=now&computeTravelTimeFor=all&travelMode=car&routeRepresentation=polyline&key=${encodeURIComponent(tomtomKey)}`;
      const res = await fetchWithTimeout(ttUrl, {}, 8000);
      if (res.ok) {
        const d = await res.json();
        const route = d?.routes?.[0];
        const summary = route?.summary;
        const pts = (route?.legs?.[0]?.points || []).map((p) => [round1(p.longitude * 1000) / 1000, round1(p.latitude * 1000) / 1000]);
        // Downsample polyline to ~45 points for crisp lightweight SVG rendering
        const step = Math.max(1, Math.floor(pts.length / 45));
        const coords = pts.filter((_, idx) => idx % step === 0 || idx === pts.length - 1);
        if (summary) {
          const durationMin = Math.round(summary.travelTimeInSeconds / 60);
          const historicDurationMin = summary.historicTrafficTravelTimeInSeconds
            ? Math.round(summary.historicTrafficTravelTimeInSeconds / 60)
            : null;
          const freeFlowDurationMin = summary.noTrafficTravelTimeInSeconds
            ? Math.round(summary.noTrafficTravelTimeInSeconds / 60)
            : null;
          const jamDelayMin = Math.round((summary.trafficDelayInSeconds || 0) / 60);
          // TomTom's trafficDelayInSeconds only counts discrete jam sections; comparing live vs historic captures slower snow/flow speeds too
          const historicDeltaMin =
            historicDurationMin != null ? Math.max(0, durationMin - historicDurationMin) : 0;
          return {
            spotId: dest.id,
            name: dest.name,
            corridor: dest.corridor,
            durationMin,
            historicDurationMin,
            freeFlowDurationMin,
            trafficDelayMin: Math.max(jamDelayMin, historicDeltaMin),
            jamDelayMin,
            distanceMi: round1(summary.lengthInMeters / 1609.34),
            provider: 'tomtom',
            source: 'TomTom Live Traffic',
            isLiveTraffic: true,
            coords,
            googleMapsUrl,
          };
        }
      }
    } catch {}
  }

  // 3) Keyless OSRM fallback (real driving geometry + baseline ETA)
  try {
    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${KIRKLAND.lon},${KIRKLAND.lat};${dest.lon},${dest.lat}?overview=simplified&geometries=geojson`;
    const res = await fetchWithTimeout(osrmUrl, {}, 8000);
    if (res.ok) {
      const d = await res.json();
      const r = d?.routes?.[0];
      if (r) {
        return {
          spotId: dest.id,
          name: dest.name,
          corridor: dest.corridor,
          durationMin: Math.round(r.duration / 60),
          historicDurationMin: Math.round(r.duration / 60),
          trafficDelayMin: null,
          distanceMi: round1(r.distance / 1609.34),
          provider: 'osrm',
          source: 'OSRM Baseline (add GOOGLE_MAPS_API_KEY or TOMTOM_API_KEY)',
          isLiveTraffic: false,
          coords: r.geometry?.coordinates || [],
          googleMapsUrl,
        };
      }
    }
  } catch {}

  return {
    spotId: dest.id,
    name: dest.name,
    corridor: dest.corridor,
    durationMin: dest.baseMin,
    historicDurationMin: dest.baseMin,
    trafficDelayMin: null,
    distanceMi: dest.baseMi,
    provider: 'baseline',
    source: 'Baseline Estimate',
    isLiveTraffic: false,
    coords: [
      [KIRKLAND.lon, KIRKLAND.lat],
      [dest.lon, dest.lat],
    ],
    googleMapsUrl,
  };
}

async function fetchWsdotTravelTimes(wsdotAccessCode = '') {
  // Primary: WSDOT Real-Time Travel Center public JSON service (no API key required)
  try {
    const res = await fetchWithTimeout(
      'https://wsdot.com/travel/real-time/service/api/GetTravelTimeInfo',
      {
        headers: {
          accept: 'application/json',
          referer: 'https://wsdot.com/travel/real-time/traveltimes',
        },
      },
      8000
    );
    if (res.ok) {
      const parsed = parseWsdotTravelTimes(await res.json());
      if (parsed.i90PassEb || parsed.i90ApproachEb) return parsed;
    }
  } catch {}

  // Backup: Official WSDOT Traveler Info REST API (when WSDOT_ACCESS_CODE secret is configured)
  if (wsdotAccessCode) {
    try {
      const url = `https://wsdot.wa.gov/Traffic/api/TravelTimes/TravelTimesREST.svc/GetTravelTimesAsJson?AccessCode=${encodeURIComponent(wsdotAccessCode)}`;
      const res = await fetchWithTimeout(url, { headers: { accept: 'application/json' } }, 8000);
      if (res.ok) {
        const parsed = parseWsdotTravelTimes(await res.json());
        if (parsed.i90PassEb || parsed.i90ApproachEb) return parsed;
      }
    } catch {}
  }

  return null;
}

export async function onRequestGet({ request, env, waitUntil }) {
  const googleKey = env?.GOOGLE_MAPS_API_KEY || '';
  const tomtomKey = env?.TOMTOM_API_KEY || '';
  const wsdotCode = env?.WSDOT_ACCESS_CODE || '';
  const kv = env?.INTEL_KV || null;
  const ttlSeconds = googleKey ? DRIVE_GOOGLE_TTL_SEC : DRIVE_FALLBACK_TTL_SEC;
  const variant = `g=${googleKey ? '1' : '0'}&tt=${tomtomKey ? '1' : '0'}&ws=${wsdotCode ? '1' : '0'}`;
  const cacheUrl = `https://cache.pnw-snow.internal/api/drive/v7?${variant}`;
  const kvKey = `drive:v7:${variant}`;
  const edgeTtl = kv ? Math.min(ttlSeconds, 300) : ttlSeconds;

  return withEdgeCache(request, waitUntil, cacheUrl, edgeTtl, async () => {
    const nowMs = Date.now();
    const { payload, hit, remainingSec } = await getOrFillDriveKvCache(
      kv,
      kvKey,
      ttlSeconds,
      nowMs,
      async () => {
        const errors = [];
        const [passesRes, alertsRes, camsRes, wxRes, wsdotTtRes, ...routeResults] = await Promise.allSettled([
          fetchWithTimeout(
            'https://data.wsdot.wa.gov/arcgis/rest/services/TravelInformation/TravelInfoMtPassReports/FeatureServer/0/query?where=1%3D1&outFields=*&f=json'
          ),
          fetchWithTimeout(
            'https://data.wsdot.wa.gov/arcgis/rest/services/TravelInformation/TravelInfoRoadAlerts/FeatureServer/0/query?where=1%3D1&geometry=-122.3,47.2,-120.85,47.85&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&outFields=*&f=json'
          ),
          fetchWithTimeout(
            'https://data.wsdot.wa.gov/arcgis/rest/services/TravelInformation/TravelInfoCamerasWeather/FeatureServer/0/query?where=1%3D1&geometry=-121.75,47.20,-120.95,47.82&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&outFields=*&f=json'
          ),
          fetchWithTimeout(
            'https://data.wsdot.wa.gov/arcgis/rest/services/TravelInformation/TravelInfoCamerasWeather/FeatureServer/1/query?where=1%3D1&geometry=-121.75,47.20,-120.95,47.82&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&outFields=*&f=json'
          ),
          fetchWsdotTravelTimes(wsdotCode),
          // Only query the 3 distinct corridor anchors (Snoqualmie, Stevens, Cabin Creek) to save 40% routing API quota;
          // Hyak and Crystal Springs are derived directly along I-90 between Snoqualmie and Cabin Creek.
          ...PRIMARY_DESTINATIONS.map((d) => fetchRouteForDest(d, { googleKey, tomtomKey, errors })),
        ]);

        let passes = {};
        if (passesRes.status === 'fulfilled' && passesRes.value.ok) {
          try {
            passes = parseWsdotPassReports(await passesRes.value.json());
          } catch (e) {
            errors.push(`wsdot-passes: ${e.message}`);
          }
        } else {
          errors.push('wsdot-passes: upstream unavailable');
        }

        let roadAlerts = [];
        if (alertsRes.status === 'fulfilled' && alertsRes.value.ok) {
          try {
            roadAlerts = parseWsdotRoadAlerts(await alertsRes.value.json());
          } catch (e) {
            errors.push(`wsdot-alerts: ${e.message}`);
          }
        }

        let cams = [];
        let weatherStations = [];
        if (camsRes.status === 'fulfilled' && camsRes.value.ok) {
          try {
            const camsJson = await camsRes.value.json();
            const wxJson = wxRes.status === 'fulfilled' && wxRes.value.ok ? await wxRes.value.json() : {};
            const parsed = parseWsdotCamsAndWeather(camsJson, wxJson);
            cams = parsed.cams;
            weatherStations = parsed.weatherStations;
          } catch (e) {
            errors.push(`wsdot-cams: ${e.message}`);
          }
        }

        const wsdotTravelTimes =
          wsdotTtRes.status === 'fulfilled' && wsdotTtRes.value ? wsdotTtRes.value : null;

        const routes = {};
        for (let i = 0; i < PRIMARY_DESTINATIONS.length; i++) {
          const dest = PRIMARY_DESTINATIONS[i];
          const rr = routeResults[i];
          const rawRoute =
            rr?.status === 'fulfilled'
              ? rr.value
              : {
                  spotId: dest.id,
                  name: dest.name,
                  corridor: dest.corridor,
                  durationMin: dest.baseMin,
                  historicDurationMin: dest.baseMin,
                  trafficDelayMin: null,
                  distanceMi: dest.baseMi,
                  provider: 'baseline',
                  source: 'Baseline Estimate',
                  isLiveTraffic: false,
                  coords: [
                    [KIRKLAND.lon, KIRKLAND.lat],
                    [dest.lon, dest.lat],
                  ],
                  googleMapsUrl: `https://www.google.com/maps/dir/?api=1&origin=${KIRKLAND.lat},${KIRKLAND.lon}&destination=${dest.lat},${dest.lon}&travelmode=driving`,
                };
          routes[dest.id] = applyWsdotCorridorBlend(rawRoute, dest, wsdotTravelTimes);
        }

        for (const dest of DESTINATIONS.filter((d) => d.derivedI90)) {
          const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${KIRKLAND.lat},${KIRKLAND.lon}&destination=${dest.lat},${dest.lon}&travelmode=driving`;
          routes[dest.id] = deriveI90CorridorRoute(dest, routes.snoqualmie, routes.cabin_creek, googleMapsUrl);
        }

        const hasGoogleActive = Object.values(routes).some((r) => r.provider === 'google');
        const hasWsdotActive = Boolean(wsdotTravelTimes?.i90PassEb);
        const trafficProvider = hasGoogleActive
          ? 'Google Maps Live Traffic'
          : tomtomKey && hasWsdotActive
            ? 'TomTom + WSDOT I-90 Sensors'
            : tomtomKey
              ? 'TomTom Live Traffic'
              : hasWsdotActive
                ? 'WSDOT I-90 Sensors'
                : 'Baseline Estimate';

        // If Google is configured and active (or quota-throttled), hold the full 15m TTL;
        // if Google hit a transient network hiccup and fell back, retry sooner (3m).
        const googleQuotaHit = errors.some((e) => /429|RESOURCE_EXHAUSTED/i.test(e));
        const effectiveTtl =
          googleKey && !hasGoogleActive && !googleQuotaHit ? DRIVE_FALLBACK_TTL_SEC : ttlSeconds;

        return {
          fetchedAtIso: new Date(nowMs).toISOString(),
          origin: KIRKLAND,
          liveTrafficEnabled: Boolean(hasGoogleActive || tomtomKey || hasWsdotActive),
          trafficProvider,
          cacheTtlSeconds: effectiveTtl,
          googleAnchorCount: PRIMARY_DESTINATIONS.length,
          wsdotTravelTimes,
          passes,
          roadAlerts,
          cams,
          weatherStations,
          routes,
          errors,
        };
      },
      waitUntil
    );

    const responseCacheSec = Math.min(remainingSec, edgeTtl);
    return jsonResponse(payload, {
      cacheSeconds: responseCacheSec,
      headers: {
        'x-drive-kv-cache': kv ? (hit ? 'HIT' : 'MISS') : 'BYPASS',
        'x-cache-ttl': String(responseCacheSec),
      },
    });
  });
}
