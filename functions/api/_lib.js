// Shared helpers for Cloudflare Pages Functions (PNW Snow Hub)

export const DEFAULT_UA =
  'Mozilla/5.0 (compatible; PNW-Snow-Hub/1.0; +https://pnw-snow.pages.dev)';

export function jsonResponse(payload, { status = 200, cacheSeconds = 60, headers = {} } = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': cacheSeconds > 0 ? `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}` : 'no-store',
      'access-control-allow-origin': '*',
      ...headers,
    },
  });
}

/**
 * Cloudflare PoP-wide edge cache helper (`caches.default`) with graceful no-op in local dev.
 */
export async function withEdgeCache(request, waitUntil, cacheKeyUrl, ttlSeconds, producer) {
  const edgeCache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  const cacheKey = new Request(cacheKeyUrl, { method: 'GET' });
  if (edgeCache && ttlSeconds > 0) {
    try {
      const hit = await edgeCache.match(cacheKey);
      if (hit) {
        const res = new Response(hit.body, hit);
        res.headers.set('x-edge-cache', 'HIT');
        return res;
      }
    } catch {}
  }

  const response = await producer();
  if (edgeCache && ttlSeconds > 0 && response && response.ok) {
    const rawOverride = response.headers.get('x-cache-ttl');
    const overrideTtl = rawOverride !== null ? Number(rawOverride) : NaN;
    const effectiveTtl = Number.isFinite(overrideTtl) && overrideTtl >= 0 ? overrideTtl : ttlSeconds;
    if (effectiveTtl > 0) {
      const toStore = response.clone();
      toStore.headers.set('cache-control', `public, max-age=${effectiveTtl}, s-maxage=${effectiveTtl}`);
      const putPromise = edgeCache.put(cacheKey, toStore).catch(() => {});
      if (typeof waitUntil === 'function') waitUntil(putPromise);
      else await putPromise;
    }
  }
  if (response) {
    const out = new Response(response.body, response);
    out.headers.set('x-edge-cache', 'MISS');
    return out;
  }
  return response;
}

export async function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'user-agent': DEFAULT_UA,
        ...(options.headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Convert a Pacific wall-clock date/time (e.g. "2026-12-19 11:00" or "12/19/2026 11:00 AM")
 * to an exact UTC ISO string ("...Z") by probing America/Los_Angeles via Intl.DateTimeFormat.
 * Works identically on Cloudflare Workers (UTC) and local machines.
 */
export function parsePacificWallClockToIso(input, { forcePst = false } = {}) {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (/Z$|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }

  let y, mo, d, hh = 0, mm = 0, ss = 0;

  // ISO-like: YYYY-MM-DD[ T]HH:MM[:SS]
  const isoMatch = trimmed.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  // US-like: MM/DD/YYYY HH:MM[:SS] [AM|PM]
  const usMatch = trimmed.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?/i
  );

  if (isoMatch) {
    y = Number(isoMatch[1]);
    mo = Number(isoMatch[2]);
    d = Number(isoMatch[3]);
    hh = Number(isoMatch[4] || 0);
    mm = Number(isoMatch[5] || 0);
    ss = Number(isoMatch[6] || 0);
  } else if (usMatch) {
    mo = Number(usMatch[1]);
    d = Number(usMatch[2]);
    y = Number(usMatch[3]);
    hh = Number(usMatch[4] || 0);
    mm = Number(usMatch[5] || 0);
    ss = Number(usMatch[6] || 0);
    const ampm = (usMatch[7] || '').toUpperCase();
    if (ampm === 'PM' && hh < 12) hh += 12;
    if (ampm === 'AM' && hh === 12) hh = 0;
  } else {
    const fallback = new Date(trimmed);
    return Number.isNaN(fallback.getTime()) ? null : fallback.toISOString();
  }

  if (forcePst) {
    // SNOTEL AWDB timestamps in WA are always Pacific Standard Time (UTC-8, no DST).
    return new Date(Date.UTC(y, mo - 1, d, hh + 8, mm, ss)).toISOString();
  }

  // Probe America/Los_Angeles offset around this UTC guess
  const utcGuess = Date.UTC(y, mo - 1, d, hh + 8, mm, ss);
  const offsetMin = getPacificOffsetMinutes(new Date(utcGuess));
  let utcMs = Date.UTC(y, mo - 1, d, hh, mm, ss) - offsetMin * 60_000;
  // Re-probe once in case we crossed a DST boundary
  const offsetMin2 = getPacificOffsetMinutes(new Date(utcMs));
  if (offsetMin2 !== offsetMin) {
    utcMs = Date.UTC(y, mo - 1, d, hh, mm, ss) - offsetMin2 * 60_000;
  }
  return new Date(utcMs).toISOString();
}

export function getPacificOffsetMinutes(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === '24' ? 0 : Number(map.hour);
  const asUtc = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    hour,
    Number(map.minute),
    Number(map.second)
  );
  return Math.round((asUtc - date.getTime()) / 60_000);
}

export function getPacificDateKey(dateInput = Date.now()) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&hellip;/gi, '…')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&deg;/gi, '°')
    .replace(/&bull;|&diams;/gi, '·')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

export function htmlToCleanText(html = '') {
  return decodeHtmlEntities(
    String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<tr\b[^>]*>/gi, '\n')
      .replace(/<(?:br|p|div|li|h[1-6])\b[^>]*>/gi, '\n')
      .replace(/<t[dh]\b[^>]*>/gi, ' | ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

export function round1(v) {
  if (v == null || Number.isNaN(Number(v))) return null;
  return Math.round(Number(v) * 10) / 10;
}

export function round0(v) {
  if (v == null || Number.isNaN(Number(v))) return null;
  return Math.round(Number(v));
}

export function mToFt(m) {
  if (m == null || Number.isNaN(Number(m))) return null;
  return Math.round(Number(m) * 3.28084);
}

export function cToF(c) {
  if (c == null || Number.isNaN(Number(c))) return null;
  return round1((Number(c) * 9) / 5 + 32);
}

export function degToCompass(deg) {
  if (deg == null || Number.isNaN(Number(deg))) return null;
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round((((Number(deg) % 360) + 360) % 360) / 22.5) % 16];
}
