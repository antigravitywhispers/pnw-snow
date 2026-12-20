import { fetchWithTimeout } from './_lib.js';

// Strictly allowlisted HTTPS webcam hosts — never an open proxy.
const ALLOWED_HOSTS = new Set([
  'images.wsdot.wa.gov',
  'ots-webcams.s3.amazonaws.com',
  'www.kongsbergers.org',
  'cdn.stevenspass.com',
  'webcams.stevenspass.com',
  'player.brownrice.com',
]);

export function isAllowedCamUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:' && ALLOWED_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function sniffImageContentType(bytes) {
  if (!bytes || bytes.length < 4) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif';
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

export async function onRequestGet({ request, waitUntil }) {
  const reqUrl = new URL(request.url);
  const target = reqUrl.searchParams.get('url') || '';
  const force = reqUrl.searchParams.get('force') === '1';
  if (!isAllowedCamUrl(target)) {
    return new Response('Forbidden webcam host', { status: 403 });
  }

  const edgeCache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  const cacheKey = new Request(`https://cache.pnw-snow.internal/api/cam-proxy?url=${encodeURIComponent(target)}`, {
    method: 'GET',
  });

  if (edgeCache && !force) {
    try {
      const hit = await edgeCache.match(cacheKey);
      if (hit) {
        const res = new Response(hit.body, hit);
        res.headers.set('x-edge-cache', 'HIT');
        return res;
      }
    } catch {}
  }

  try {
    const upstream = await fetchWithTimeout(
      target,
      {
        headers: {
          'user-agent': 'Mozilla/5.0 (compatible; PNW-Snow-Hub/1.0)',
          accept: 'image/avif,image/webp,image/jpeg,image/png,*/*',
        },
      },
      10000
    );
    if (!upstream.ok) {
      return new Response('Upstream webcam unavailable', { status: 502 });
    }
    const lastMod = upstream.headers.get('last-modified');
    if (lastMod) {
      const lastModMs = Date.parse(lastMod);
      // Reject multi-week-old static "unavailable" placeholder graphics (e.g. 2003 WSDOT airport placeholder)
      if (Number.isFinite(lastModMs) && Date.now() - lastModMs > 7 * 86400_000) {
        return new Response('Upstream webcam image is an expired placeholder', { status: 502 });
      }
    }
    let contentType = (upstream.headers.get('content-type') || '').trim();
    let bodyOut = upstream.body;
    if (!contentType.toLowerCase().startsWith('image/')) {
      // Allowlisted S3 buckets (e.g. ots-webcams) occasionally serve valid JPEGs as binary/octet-stream
      const buf = await upstream.arrayBuffer();
      const sniffed = sniffImageContentType(new Uint8Array(buf.slice(0, 12)));
      if (!sniffed) {
        return new Response('Upstream response is not an image', { status: 502 });
      }
      contentType = sniffed;
      bodyOut = buf;
    }
    const fetchedAtMs = String(Date.now());
    const headers = {
      'content-type': contentType,
      // Short 60s fresh edge cache + up to 1h stale-while-revalidate for fast initial loads
      'cache-control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=3600',
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'x-cam-last-modified, x-cam-fetched-at, x-edge-cache',
      'x-cam-fetched-at': fetchedAtMs,
      'x-edge-cache': 'MISS',
    };
    if (lastMod) {
      headers['last-modified'] = lastMod;
      headers['x-cam-last-modified'] = lastMod;
    }
    const resp = new Response(bodyOut, {
      status: 200,
      headers,
    });
    if (edgeCache) {
      const toStore = resp.clone();
      const putPromise = edgeCache.put(cacheKey, toStore).catch(() => {});
      if (typeof waitUntil === 'function') waitUntil(putPromise);
      else await putPromise;
    }
    return resp;
  } catch {
    return new Response('Webcam fetch timed out', { status: 504 });
  }
}
