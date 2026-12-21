import { fetchWithTimeout, jsonResponse, withEdgeCache, round1 } from './_lib.js';

const KIRKLAND = { lat: 47.6754, lon: -122.1963 };

const DESTINATIONS = [
  { id: 'snoqualmie', name: 'Summit at Snoqualmie', corridor: 'I-90', lat: 47.4204, lon: -121.4138, baseMin: 48, baseMi: 51 },
  { id: 'stevens', name: 'Stevens Pass', corridor: 'US-2', lat: 47.7448, lon: -121.089, baseMin: 80, baseMi: 70 },
  { id: 'hyak', name: 'Hyak Sno-Park', corridor: 'I-90', lat: 47.3924, lon: -121.391, baseMin: 50, baseMi: 53 },
  { id: 'crystal_springs', name: 'Crystal Springs / Erling Stordahl', corridor: 'I-90', lat: 47.3073, lon: -121.3186, baseMin: 57, baseMi: 62 },
  { id: 'cabin_creek', name: 'Cabin Creek Sno-Park', corridor: 'I-90', lat: 47.2965, lon: -121.2886, baseMin: 56, baseMi: 62 },
];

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

async function fetchRouteForDest(dest, tomtomKey) {
  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${KIRKLAND.lat},${KIRKLAND.lon}&destination=${dest.lat},${dest.lon}&travelmode=driving`;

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
            source: 'TomTom Live Traffic',
            isLiveTraffic: true,
            coords,
            googleMapsUrl,
          };
        }
      }
    } catch {}
  }

  // Keyless OSRM fallback (real driving geometry + baseline ETA)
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
          trafficDelayMin: null,
          distanceMi: round1(r.distance / 1609.34),
          source: 'OSRM Baseline (add TOMTOM_API_KEY for live traffic)',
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
    trafficDelayMin: null,
    distanceMi: dest.baseMi,
    source: 'Baseline Estimate',
    isLiveTraffic: false,
    coords: [
      [KIRKLAND.lon, KIRKLAND.lat],
      [dest.lon, dest.lat],
    ],
    googleMapsUrl,
  };
}

export async function onRequestGet({ request, env, waitUntil }) {
  const tomtomKey = env?.TOMTOM_API_KEY || '';
  const cacheUrl = `https://cache.pnw-snow.internal/api/drive/v5?tt=${tomtomKey ? '1' : '0'}`;

  return withEdgeCache(request, waitUntil, cacheUrl, 180, async () => {
    const [passesRes, alertsRes, camsRes, wxRes, ...routeResults] = await Promise.allSettled([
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
      ...DESTINATIONS.map((d) => fetchRouteForDest(d, tomtomKey)),
    ]);

    const errors = [];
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

    const routes = {};
    for (let i = 0; i < DESTINATIONS.length; i++) {
      const dest = DESTINATIONS[i];
      const rr = routeResults[i];
      routes[dest.id] =
        rr?.status === 'fulfilled'
          ? rr.value
          : {
              spotId: dest.id,
              name: dest.name,
              corridor: dest.corridor,
              durationMin: dest.baseMin,
              trafficDelayMin: null,
              distanceMi: dest.baseMi,
              source: 'Baseline Estimate',
              isLiveTraffic: false,
              coords: [
                [KIRKLAND.lon, KIRKLAND.lat],
                [dest.lon, dest.lat],
              ],
              googleMapsUrl: `https://www.google.com/maps/dir/?api=1&origin=${KIRKLAND.lat},${KIRKLAND.lon}&destination=${dest.lat},${dest.lon}&travelmode=driving`,
            };
    }

    return jsonResponse(
      {
        fetchedAtIso: new Date().toISOString(),
        origin: KIRKLAND,
        liveTrafficEnabled: Boolean(tomtomKey),
        passes,
        roadAlerts,
        cams,
        weatherStations,
        routes,
        errors,
      },
      { cacheSeconds: 180 }
    );
  });
}
