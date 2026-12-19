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
export async function onRequestPost({ env }) {
  // Deliberately ignore request body so no external instructions can ever be injected.
  const result = await recordTriggerRequest(env);
  return jsonResponse(result, { status: result.status, cacheSeconds: 0 });
}
