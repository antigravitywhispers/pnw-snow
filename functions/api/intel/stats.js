import { jsonResponse } from '../_lib.js';
import { readIntelState, summarizeStats } from '../_intel-store.js';

export async function onRequestGet({ env }) {
  const state = await readIntelState(env);
  return jsonResponse(
    {
      kvConfigured: state.kvConfigured,
      triggerEnabled: state.triggerEnabled,
      ...summarizeStats(state.stats, state.pending),
    },
    { cacheSeconds: 0 }
  );
}
