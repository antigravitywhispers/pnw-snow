import { jsonResponse } from './_lib.js';
import {
  readIntelState,
  summarizeStats,
  buildModelsPayload,
  validateAndSanitizeBriefing,
  saveUploadedBriefing,
} from './_intel-store.js';

export async function onRequestGet({ env }) {
  const state = await readIntelState(env);
  return jsonResponse(
    {
      kvConfigured: state.kvConfigured,
      triggerEnabled: state.triggerEnabled,
      defaultModel: state.defaultModel,
      displayDefaultModel: state.displayDefaultModel,
      models: buildModelsPayload(state),
      briefingsByModel: state.briefingsByModel,
      briefing: state.briefing,
      stats: summarizeStats(state.stats, state.pending, Date.now(), state.defaultModel),
    },
    { cacheSeconds: 0 }
  );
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

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload' }, { status: 400, cacheSeconds: 0 });
  }

  const check = validateAndSanitizeBriefing(body);
  if (!check.ok) {
    return jsonResponse({ error: check.error }, { status: 400, cacheSeconds: 0 });
  }

  const saved = await saveUploadedBriefing(env, check.briefing);
  if (!saved.ok) {
    return jsonResponse({ error: saved.error }, { status: saved.status, cacheSeconds: 0 });
  }
  return jsonResponse(
    {
      ok: true,
      modelKey: saved.modelKey,
      defaultModel: saved.defaultModel,
      displayDefaultModel: saved.displayDefaultModel,
      models: saved.models,
      briefingsByModel: saved.briefingsByModel,
      briefing: saved.briefing,
      stats: saved.summary,
    },
    { cacheSeconds: 0 }
  );
}
