import { jsonResponse } from '../_lib.js';
import { readIntelState, summarizeStats, recordTriggerRequest } from '../_intel-store.js';

// GET /api/intel/trigger — lightweight authenticated poll endpoint for the remote Antigravity automation.
export async function onRequestGet({ request, env }) {
  const expectedToken = env?.INTEL_UPLOAD_TOKEN;
  const auth = request.headers.get('authorization') || '';
  if (expectedToken && auth !== `Bearer ${expectedToken}`) {
    return jsonResponse({ error: 'Unauthorized' }, { status: 401, cacheSeconds: 0 });
  }
  const state = await readIntelState(env);
  const summary = summarizeStats(state.stats, state.pending);
  const staleDaily =
    !state.briefing ||
    Date.now() - Date.parse(state.briefing.generatedAt) > 20 * 60 * 60 * 1000;
  return jsonResponse(
    {
      shouldRun: Boolean(state.pending) || staleDaily,
      reason: state.pending ? 'on_demand' : staleDaily ? 'daily_due' : 'fresh',
      pending: state.pending,
      lastGeneratedAt: state.briefing?.generatedAt || null,
      runsToday: summary.runsToday,
      dailyTotalCap: summary.dailyTotalCap,
    },
    { cacheSeconds: 0 }
  );
}

// POST /api/intel/trigger — open, instruction-less trigger gated by 2-hour cooldown & daily cap.
// When the private INTEL_RUNNER Service Binding is attached, runs the locked-down Workers AI briefing
// inline in ~5-8s and returns the fresh briefing immediately; otherwise queues a pending flag.
export async function onRequestPost({ env }) {
  // Deliberately ignore request body so no external instructions can ever be injected.
  const result = await recordTriggerRequest(env);
  if (!result.ok) {
    return jsonResponse(result, { status: result.status, cacheSeconds: 0 });
  }

  if (env?.INTEL_RUNNER && typeof env.INTEL_RUNNER.fetch === 'function') {
    try {
      const runnerRes = await env.INTEL_RUNNER.fetch('https://internal/run', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ triggerType: 'on_demand' }),
      });
      if (runnerRes.ok) {
        const data = await runnerRes.json();
        const freshState = await readIntelState(env);
        return jsonResponse(
          {
            ok: true,
            status: 200,
            code: 'completed',
            message: 'Fresh AI & Reddit briefing synthesized!',
            briefing: data.briefing || freshState.briefing,
            summary: summarizeStats(freshState.stats, freshState.pending),
          },
          { status: 200, cacheSeconds: 0 }
        );
      }
    } catch {
      // Fall through cleanly to queued state if inline runner errors
    }
  }

  return jsonResponse(result, { status: result.status, cacheSeconds: 0 });
}
