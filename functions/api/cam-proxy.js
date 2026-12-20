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

export async function onRequestGet({ request }) {
  const reqUrl = new URL(request.url);
  const target = reqUrl.searchParams.get('url') || '';
  if (!isAllowedCamUrl(target)) {
    return new Response('Forbidden webcam host', { status: 403 });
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
    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    if (!contentType.toLowerCase().startsWith('image/')) {
      return new Response('Upstream response is not an image', { status: 502 });
    }
    const headers = {
      'content-type': contentType,
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'x-cam-last-modified',
    };
    const lastMod = upstream.headers.get('last-modified');
    if (lastMod) {
      headers['last-modified'] = lastMod;
      headers['x-cam-last-modified'] = lastMod;
    }
    return new Response(upstream.body, {
      status: 200,
      headers,
    });
  } catch {
    return new Response('Webcam fetch timed out', { status: 504 });
  }
}
