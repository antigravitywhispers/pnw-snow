import { jsonResponse } from '../_lib.js';
import { readIntelState, summarizeStats, buildModelsPayload } from '../_intel-store.js';

export async function onRequestGet({ env }) {
  const state = await readIntelState(env);
  return jsonResponse(
    {
      kvConfigured: state.kvConfigured,
      triggerEnabled: state.triggerEnabled,
      defaultModel: state.defaultModel,
      models: buildModelsPayload(state),
      ...summarizeStats(state.stats, state.pending, Date.now(), state.defaultModel),
    },
    { cacheSeconds: 0 }
  );
}
