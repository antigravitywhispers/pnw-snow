import { jsonResponse } from '../_lib.js';

const KEY_REDDIT_CACHE = 'intel:reddit_cache';
const ALLOWED_SUBS = ['stevenspass', 'SummitAtSnoqualmie'];

function cleanStr(v, maxLen = 260) {
  if (typeof v !== 'string') return '';
  return v.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function cleanRedditUrl(v, sub) {
  if (typeof v !== 'string') return null;
  try {
    const u = new URL(v.trim());
    if (u.protocol !== 'https:') return null;
    if (!/^(?:www\.|old\.)?reddit\.com$/i.test(u.hostname)) return null;
    if (!u.pathname.toLowerCase().startsWith(`/r/${sub.toLowerCase()}/`)) return null;
    return u.toString().slice(0, 300);
  } catch {
    return null;
  }
}

export function sanitizeRedditCachePayload(body, nowMs = Date.now()) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Payload must be a JSON object' };
  }
  const out = {
    fetchedAt: new Date(nowMs).toISOString(),
    fetchedAtMs: nowMs,
    via: cleanStr(body.via || 'reddit-sync', 40),
    stevenspass: [],
    SummitAtSnoqualmie: [],
  };

  for (const sub of ALLOWED_SUBS) {
    const raw = Array.isArray(body[sub]) ? body[sub] : [];
    out[sub] = raw
      .slice(0, 15)
      .map((p) => {
        const title = cleanStr(p?.title || '', 140);
        const url = cleanRedditUrl(p?.url, sub);
        const createdUtc = Number(p?.createdUtc) || 0;
        if (!title || !url) return null;
        return {
          title,
          snippet: cleanStr(p?.snippet || '', 260),
          createdUtc,
          url,
        };
      })
      .filter(Boolean);
  }

  return { ok: true, cache: out };
}

export async function onRequestPost({ request, env }) {
  const expectedToken = env?.INTEL_UPLOAD_TOKEN;
  if (!expectedToken) {
    return jsonResponse(
      { error: 'INTEL_UPLOAD_TOKEN secret is not configured on Cloudflare Pages.' },
      { status: 503, cacheSeconds: 0 }
    );
  }
  const auth = request.headers.get('authorization') || '';
  if (auth !== `Bearer ${expectedToken}`) {
    return jsonResponse({ error: 'Unauthorized' }, { status: 401, cacheSeconds: 0 });
  }
  if (!env?.INTEL_KV) {
    return jsonResponse({ error: 'INTEL_KV namespace is not bound.' }, { status: 503, cacheSeconds: 0 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload' }, { status: 400, cacheSeconds: 0 });
  }

  const check = sanitizeRedditCachePayload(body);
  if (!check.ok) {
    return jsonResponse({ error: check.error }, { status: 400, cacheSeconds: 0 });
  }

  await env.INTEL_KV.put(KEY_REDDIT_CACHE, JSON.stringify(check.cache));
  return jsonResponse(
    {
      ok: true,
      fetchedAt: check.cache.fetchedAt,
      counts: {
        stevenspass: check.cache.stevenspass.length,
        SummitAtSnoqualmie: check.cache.SummitAtSnoqualmie.length,
      },
    },
    { cacheSeconds: 0 }
  );
}
