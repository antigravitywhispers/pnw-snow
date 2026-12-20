import { jsonResponse } from '../_lib.js';
import { setDefaultModel } from '../_intel-store.js';

// POST /api/intel/default — switch which allowlisted serverless model runs daily at 9:00 AM PT.
export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON payload' }, { status: 400, cacheSeconds: 0 });
  }
  const res = await setDefaultModel(env, body?.modelKey);
  return jsonResponse(res, { status: res.status, cacheSeconds: 0 });
}
