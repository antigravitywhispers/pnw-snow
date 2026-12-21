// Dedicated 4-hour cached National Weather Service (NWS) mountain weather alerts endpoint.
// Caches globally in INTEL_KV (4h TTL) + Cloudflare PoP edge cache (4h TTL) + browser HTTP cache (4h max-age).
import { fetchWithTimeout, jsonResponse } from './_lib.js';

export const ALERTS_TTL_SEC = 4 * 60 * 60; // 4 hours (14,400 seconds)
const ALERTS_KV_KEY = 'alerts:nws:v1';
const ALERTS_EDGE_CACHE_URL = 'https://cache.pnw-snow.internal/api/alerts/v1';
const NWS_UA = '(pnw-snow-hub, antigravitywhispers@gmail.com)';

export function parseNwsAlerts(geojson) {
  return (geojson?.features || []).map((f) => ({
    id: f.id || f?.properties?.id,
    event: f?.properties?.event || 'Weather Alert',
    severity: f?.properties?.severity || 'Moderate',
    headline: f?.properties?.headline || '',
    sent: f?.properties?.sent || f?.properties?.effective || f?.properties?.onset || null,
    onset: f?.properties?.onset || null,
    ends: f?.properties?.ends || f?.properties?.expires || null,
    description: String(f?.properties?.description || '').slice(0, 600),
  }));
}

/**
 * Fetch active NWS alerts for Snoqualmie Pass and Stevens Pass with a 4-hour multi-layer cache
 * (Edge Cache -> Cloudflare KV -> upstream NWS API).
 */
export async function fetchCachedNwsAlerts(env, waitUntil) {
  const edgeCache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  const edgeKey = new Request(ALERTS_EDGE_CACHE_URL, { method: 'GET' });

  // 1) Cloudflare PoP-local Edge Cache (fastest, <5ms)
  if (edgeCache) {
    try {
      const hit = await edgeCache.match(edgeKey);
      if (hit) {
        const data = await hit.json();
        if (data && data.alerts) {
          return { ...data, cacheSource: 'edge' };
        }
      }
    } catch {}
  }

  // 2) Cloudflare global KV cache (4h TTL across all PoPs, ~20ms on edge cold-start)
  if (env?.INTEL_KV) {
    try {
      const kvData = await env.INTEL_KV.get(ALERTS_KV_KEY, 'json');
      if (kvData && kvData.alerts && kvData.fetchedAtIso) {
        const ageSec = (Date.now() - Date.parse(kvData.fetchedAtIso)) / 1000;
        if (Number.isFinite(ageSec) && ageSec >= 0 && ageSec < ALERTS_TTL_SEC) {
          const remainingTtl = Math.max(60, Math.round(ALERTS_TTL_SEC - ageSec));
          if (edgeCache) {
            const p = edgeCache
              .put(
                edgeKey,
                new Response(JSON.stringify(kvData), {
                  headers: {
                    'content-type': 'application/json; charset=utf-8',
                    'cache-control': `public, max-age=${remainingTtl}, s-maxage=${remainingTtl}`,
                  },
                })
              )
              .catch(() => {});
            if (typeof waitUntil === 'function') waitUntil(p);
          }
          return { ...kvData, cacheSource: 'kv' };
        }
      }
    } catch {}
  }

  // 3) Upstream NWS fetch (only runs once per 4 hours globally)
  const [nwsSnoqRes, nwsStevensRes] = await Promise.allSettled([
    fetchWithTimeout(
      'https://api.weather.gov/alerts/active?point=47.4204,-121.4138',
      { headers: { accept: 'application/geo+json', 'user-agent': NWS_UA } },
      8000
    ),
    fetchWithTimeout(
      'https://api.weather.gov/alerts/active?point=47.7448,-121.0890',
      { headers: { accept: 'application/geo+json', 'user-agent': NWS_UA } },
      8000
    ),
  ]);

  const errors = [];
  const alerts = { snoqualmie: [], stevens: [] };
  let anySucceeded = false;

  if (nwsSnoqRes.status === 'fulfilled' && nwsSnoqRes.value.ok) {
    try {
      alerts.snoqualmie = parseNwsAlerts(await nwsSnoqRes.value.json());
      anySucceeded = true;
    } catch (e) {
      errors.push(`nws-snoqualmie: ${e.message}`);
    }
  } else {
    errors.push('nws-snoqualmie: upstream unavailable');
  }

  if (nwsStevensRes.status === 'fulfilled' && nwsStevensRes.value.ok) {
    try {
      alerts.stevens = parseNwsAlerts(await nwsStevensRes.value.json());
      anySucceeded = true;
    } catch (e) {
      errors.push(`nws-stevens: ${e.message}`);
    }
  } else {
    errors.push('nws-stevens: upstream unavailable');
  }

  const payload = {
    fetchedAtIso: new Date().toISOString(),
    ttlSeconds: ALERTS_TTL_SEC,
    alerts,
    errors,
  };

  // Cache for full 4h when upstream responded cleanly; short 2m fallback if NWS was unreachable
  const effectiveTtl = anySucceeded ? ALERTS_TTL_SEC : 120;
  const writes = [];
  if (edgeCache) {
    writes.push(
      edgeCache
        .put(
          edgeKey,
          new Response(JSON.stringify(payload), {
            headers: {
              'content-type': 'application/json; charset=utf-8',
              'cache-control': `public, max-age=${effectiveTtl}, s-maxage=${effectiveTtl}`,
            },
          })
        )
        .catch(() => {})
    );
  }
  if (env?.INTEL_KV && anySucceeded) {
    writes.push(
      env.INTEL_KV.put(ALERTS_KV_KEY, JSON.stringify(payload), {
        expirationTtl: ALERTS_TTL_SEC,
      }).catch(() => {})
    );
  }
  if (writes.length) {
    const p = Promise.all(writes);
    if (typeof waitUntil === 'function') waitUntil(p);
    else await p;
  }

  return { ...payload, cacheSource: 'live' };
}

export async function onRequestGet({ env, waitUntil }) {
  const data = await fetchCachedNwsAlerts(env, waitUntil);
  const ttl = data.errors?.length === 2 ? 120 : ALERTS_TTL_SEC;
  return jsonResponse(data, {
    cacheSeconds: ttl,
    headers: {
      'cache-control': `public, max-age=${ttl}, s-maxage=${ttl}, stale-while-revalidate=3600`,
      'x-alerts-cache': data.cacheSource || 'live',
    },
  });
}
