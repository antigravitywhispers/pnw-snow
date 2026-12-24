import { jsonResponse } from '../_lib.js';
import {
  readIntelState,
  summarizeStats,
  buildModelsPayload,
  recordTriggerRequest,
  rollbackTriggerRequest,
  INTEL_MODEL_MAP,
} from '../_intel-store.js';

// GET /api/intel/trigger — lightweight authenticated poll endpoint for external Antigravity runs.
export async function onRequestGet({ request, env }) {
  const expectedToken = env?.INTEL_UPLOAD_TOKEN;
  const auth = request.headers.get('authorization') || '';
  if (expectedToken && auth !== `Bearer ${expectedToken}`) {
    return jsonResponse({ error: 'Unauthorized' }, { status: 401, cacheSeconds: 0 });
  }
  const state = await readIntelState(env);
  const summary = summarizeStats(state.stats, state.pending, Date.now(), state.defaultModel);
  const staleDaily =
    !state.briefing ||
    Date.now() - Date.parse(state.briefing.generatedAt) > 20 * 60 * 60 * 1000;
  return jsonResponse(
    {
      shouldRun: Boolean(state.pending) || staleDaily,
      reason: state.pending ? 'on_demand' : staleDaily ? 'daily_due' : 'fresh',
      defaultModel: state.defaultModel,
      pending: state.pending,
      pendingModelKey: state.pending?.modelKey || null,
      lastGeneratedAt: state.briefing?.generatedAt || null,
      runsToday: summary.runsToday,
      dailyTotalCap: summary.dailyTotalCap,
    },
    { cacheSeconds: 0 }
  );
}

// POST /api/intel/trigger — open, instruction-less trigger gated by per-model 2-hour cooldown & daily cap.
// Strictly accepts only an allowlisted `modelKey` enum (ignores all other fields — zero prompt injection surface).
export async function onRequestPost({ request, env }) {
  let requestedModelKey = null;
  try {
    const body = await request.json();
    if (body && typeof body.modelKey === 'string') {
      requestedModelKey = body.modelKey.trim();
    }
  } catch {
    // Empty or non-JSON body defaults to the currently configured default model
  }

  const result = await recordTriggerRequest(env, requestedModelKey);
  if (!result.ok) {
    return jsonResponse(result, { status: result.status, cacheSeconds: 0 });
  }

  const targetKey = result.modelKey;
  const meta = INTEL_MODEL_MAP[targetKey];

  // Antigravity models (e.g. Gemini Helium XHigh) are executed asynchronously by the laptop runner polling GET /api/intel/trigger
  if (meta?.provider === 'antigravity') {
    const freshState = await readIntelState(env);
    return jsonResponse(
      {
        ok: true,
        status: 202,
        code: 'queued',
        modelKey: targetKey,
        message: `Queued ${meta.label} (1h limit) — Antigravity laptop runner will pick this up within ~1 min and publish here automatically.`,
        defaultModel: freshState.defaultModel,
        displayDefaultModel: freshState.displayDefaultModel,
        models: buildModelsPayload(freshState),
        briefingsByModel: freshState.briefingsByModel,
        summary: summarizeStats(freshState.stats, freshState.pending, Date.now(), freshState.defaultModel),
      },
      { status: 202, cacheSeconds: 0 }
    );
  }

  if (env?.INTEL_RUNNER && typeof env.INTEL_RUNNER.fetch === 'function') {
    try {
      const runnerRes = await env.INTEL_RUNNER.fetch('https://internal/run', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ triggerType: 'on_demand', modelKey: targetKey }),
      });
      const data = await runnerRes.json().catch(() => ({}));
      if (runnerRes.ok && data?.ok) {
        const freshState = await readIntelState(env);
        return jsonResponse(
          {
            ok: true,
            status: 200,
            code: 'completed',
            modelKey: targetKey,
            message: `Fresh ${meta?.label || targetKey} briefing synthesized (cached 24h)!`,
            briefing: data.briefing || freshState.briefingsByModel[targetKey] || freshState.briefing,
            defaultModel: freshState.defaultModel,
            displayDefaultModel: freshState.displayDefaultModel,
            models: buildModelsPayload(freshState),
            briefingsByModel: freshState.briefingsByModel,
            summary: summarizeStats(freshState.stats, freshState.pending, Date.now(), freshState.defaultModel),
          },
          { status: 200, cacheSeconds: 0 }
        );
      }
      // Roll back per-model cooldown if Workers AI returned an error so user can retry cleanly
      await rollbackTriggerRequest(env, targetKey, result.prevTriggerForModel);
      return jsonResponse(
        {
          ok: false,
          status: 502,
          code: 'runner_error',
          modelKey: targetKey,
          message: data?.error || `${meta?.label || targetKey} synthesis failed — please retry.`,
        },
        { status: 502, cacheSeconds: 0 }
      );
    } catch (err) {
      await rollbackTriggerRequest(env, targetKey, result.prevTriggerForModel);
      return jsonResponse(
        {
          ok: false,
          status: 502,
          code: 'runner_exception',
          modelKey: targetKey,
          message: `Runner error for ${meta?.label || targetKey}: ${String(err?.message || err).slice(0, 140)}`,
        },
        { status: 502, cacheSeconds: 0 }
      );
    }
  }

  return jsonResponse(result, { status: result.status, cacheSeconds: 0 });
}

// DELETE /api/intel/trigger — authenticated pending-queue cleanup (for laptop runner error recovery).
export async function onRequestDelete({ request, env }) {
  const expectedToken = env?.INTEL_UPLOAD_TOKEN;
  const auth = request.headers.get('authorization') || '';
  if (!expectedToken || auth !== `Bearer ${expectedToken}`) {
    return jsonResponse({ error: 'Unauthorized' }, { status: 401, cacheSeconds: 0 });
  }
  const url = new URL(request.url);
  const modelKey = (url.searchParams.get('modelKey') || '').trim();
  const rollback = url.searchParams.get('rollback') === '1';
  if (rollback && modelKey) {
    await rollbackTriggerRequest(env, modelKey, null);
  } else if (env?.INTEL_KV) {
    await env.INTEL_KV.put('intel:pending_trigger', JSON.stringify(null));
  }
  return jsonResponse({ ok: true, cleared: true }, { status: 200, cacheSeconds: 0 });
}
