// Shared KV contract, multi-model allowlist, per-model 24h caching, 2-hour per-model cooldown & daily cap for AI/Reddit Intel Briefing.

export const COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 hours per Workers AI model
export const HELIUM_COOLDOWN_MS = 60 * 60 * 1000; // 1 hour for on-demand Gemini Helium (XHigh)
export const PENDING_TTL_MS = 12 * 60 * 1000; // auto-expire queued laptop runs after 12 min
export const MODEL_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours per model cache
export const MODEL_CACHE_TTL_SEC = 86400;
export const DAILY_ON_DEMAND_CAP = 12; // allows comparing all models while well inside free daily Neurons
export const DAILY_TOTAL_CAP = 13; // + 1 daily scheduled default run

export const DEFAULT_MODEL_KEY = 'gpt-oss-120b';

// Priority order for automatic display when fresh (<24h): Fri-Mon Antigravity XHigh briefings take precedence over the daily serverless default.
export const PRIORITY_DISPLAY_KEYS = ['gemini-neon', 'gemini-helium'];

export const INTEL_MODELS = [
  {
    key: 'gemini-neon',
    label: 'Gemini Neon (XHigh)',
    shortLabel: 'Neon XHigh',
    provider: 'antigravity',
    cfModel: null,
    canTrigger: false,
    canSchedule: false,
    isPriorityTier: true,
    note: 'Antigravity top-tier · Fri–Mon auto-priority default when cached (<24h)',
  },
  {
    key: 'gemini-helium',
    label: 'Gemini Helium (XHigh)',
    shortLabel: 'Helium XHigh',
    provider: 'antigravity',
    cfModel: null,
    canTrigger: true,
    canSchedule: false,
    cooldownMs: HELIUM_COOLDOWN_MS,
    isPriorityTier: true,
    note: 'Antigravity reasoning · On-demand button (1h limit, laptop runner) · auto-priority when <24h',
  },
  {
    key: 'gpt-oss-120b',
    label: 'GPT-OSS 120B',
    shortLabel: 'GPT-OSS 120B',
    provider: 'workers_ai',
    cfModel: '@cf/openai/gpt-oss-120b',
    canTrigger: true,
    canSchedule: true,
    isPriorityTier: false,
    note: 'OpenAI 120B open reasoning · Recommended Free Serverless Default (Workers AI)',
  },
  {
    key: 'qwen3.8-27b',
    label: 'Qwen 3.8 27B',
    shortLabel: 'Qwen 3.8 27B',
    provider: 'workers_ai',
    cfModel: '@cf/qwen/qwen3.8-27b',
    canTrigger: true,
    canSchedule: true,
    isPriorityTier: false,
    note: 'Alibaba 27B reasoning · Cloudflare Workers AI (Free)',
  },
  {
    key: 'gemma-4-26b',
    label: 'Gemma 4 26B',
    shortLabel: 'Gemma 4 26B',
    provider: 'workers_ai',
    cfModel: '@cf/google/gemma-4-26b-a4b-it',
    canTrigger: true,
    canSchedule: true,
    isPriorityTier: false,
    note: 'Google Gemini-derived open reasoning · Cloudflare Workers AI (Free)',
  },
  {
    key: 'llama-3.3-70b',
    label: 'Llama 3.3 70B',
    shortLabel: 'Llama 3.3',
    provider: 'workers_ai',
    cfModel: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    canTrigger: true,
    canSchedule: true,
    isPriorityTier: false,
    note: 'Meta 70B fast instruct · Cloudflare Workers AI (Free)',
  },
];

export const INTEL_MODEL_MAP = Object.fromEntries(INTEL_MODELS.map((m) => [m.key, m]));

const KEY_BRIEFING = 'intel:latest';
const KEY_PENDING = 'intel:pending_trigger';
const KEY_STATS = 'intel:stats';
const KEY_DEFAULT_MODEL = 'intel:default_model';

export function modelKvKey(modelKey) {
  return `intel:model:${modelKey}`;
}

export function resolveModelKey(rawKey, rawModelLabel = '') {
  if (typeof rawKey === 'string' && INTEL_MODEL_MAP[rawKey.trim()]) {
    return rawKey.trim();
  }
  const low = String(rawModelLabel || '').toLowerCase();
  if (low.includes('neon')) return 'gemini-neon';
  if (low.includes('helium')) return 'gemini-helium';
  if (low.includes('gpt-oss')) return 'gpt-oss-120b';
  if (low.includes('gemma-4') || low.includes('gemma 4')) return 'gemma-4-26b';
  if (low.includes('qwen')) return 'qwen3.8-27b';
  if (low.includes('llama')) return 'llama-3.3-70b';
  return DEFAULT_MODEL_KEY;
}

export function resolveDisplayDefaultModel(briefingsByModel, scheduledDefaultModel) {
  for (const pk of PRIORITY_DISPLAY_KEYS) {
    if (briefingsByModel && briefingsByModel[pk]) return pk;
  }
  return scheduledDefaultModel || DEFAULT_MODEL_KEY;
}

export const BRIEFING_CHAR_LIMITS = {
  headline: 320,
  tripSanityCheck: 900,
  resortBlogHeadline: 180,
  resortBlogTakeaway: 470,
  redditIssueTitle: 160,
  redditIssueSummary: 340,
  xcArea: 80,
  xcVerdict: 80,
  xcSummary: 340,
};

function cleanStr(v, maxLen = 340) {
  if (typeof v !== 'string') return '';
  return v
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function cleanSentence(v, maxLen = 340) {
  if (typeof v !== 'string') return '';
  const s = v
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen);
  const lastPeriod = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  if (lastPeriod > maxLen * 0.55) return cut.slice(0, lastPeriod + 1).trim();
  const lastSpace = cut.lastIndexOf(' ');
  const base = (lastSpace > maxLen * 0.5 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\s]+$/, '');
  return base.length >= maxLen ? base.slice(0, maxLen - 1) + '…' : base + '…';
}

function cleanUrl(v) {
  if (typeof v !== 'string') return null;
  try {
    const u = new URL(v.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString().slice(0, 300) : null;
  } catch {
    return null;
  }
}

function todayPacificKey(nowMs = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(nowMs));
  const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${m.year}-${m.month}-${m.day}`;
}

export function validateAndSanitizeBriefing(input) {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Briefing body must be a JSON object' };
  }

  const severitySet = new Set(['high', 'medium', 'low', 'info']);
  const redditIssues = Array.isArray(input.redditIssues)
    ? input.redditIssues
        .slice(0, 8)
        .map((item) => ({
          spotId: cleanStr(item?.spotId || 'general', 32),
          severity: severitySet.has(item?.severity) ? item.severity : 'info',
          title: cleanStr(item?.title || '', BRIEFING_CHAR_LIMITS.redditIssueTitle),
          summary: cleanSentence(item?.summary || '', BRIEFING_CHAR_LIMITS.redditIssueSummary),
          subreddit: cleanStr(item?.subreddit || '', 40),
          postedAgo: cleanStr(item?.postedAgo || '', 32),
          url: cleanUrl(item?.url),
        }))
        .filter((i) => i.title)
    : [];

  const resortBlogs = Array.isArray(input.resortBlogs)
    ? input.resortBlogs
        .slice(0, 4)
        .map((b) => ({
          spotId: cleanStr(b?.spotId || '', 32),
          headline: cleanStr(b?.headline || '', BRIEFING_CHAR_LIMITS.resortBlogHeadline),
          takeaway: cleanSentence(b?.takeaway || '', BRIEFING_CHAR_LIMITS.resortBlogTakeaway),
          url: cleanUrl(b?.url),
        }))
        .filter((b) => b.takeaway || b.headline)
    : [];

  const xcVerdicts = Array.isArray(input.xcVerdicts)
    ? input.xcVerdicts
        .slice(0, 4)
        .map((x) => ({
          area: cleanStr(x?.area || '', BRIEFING_CHAR_LIMITS.xcArea),
          verdict: cleanStr(x?.verdict || '', BRIEFING_CHAR_LIMITS.xcVerdict),
          summary: cleanSentence(x?.summary || '', BRIEFING_CHAR_LIMITS.xcSummary),
          url: cleanUrl(x?.url),
        }))
        .filter((x) => x.area)
    : [];

  const generatedAt =
    typeof input.generatedAt === 'string' && !Number.isNaN(Date.parse(input.generatedAt))
      ? new Date(input.generatedAt).toISOString()
      : new Date().toISOString();

  const rawModel = cleanStr(input.model || 'antigravity-skill', 80);
  const modelKey = resolveModelKey(input.modelKey, rawModel);
  const meta = INTEL_MODEL_MAP[modelKey];

  const briefing = {
    schemaVersion: 1,
    generatedAt,
    cachedUntilIso: new Date(Date.parse(generatedAt) + MODEL_CACHE_TTL_MS).toISOString(),
    triggerType: input.triggerType === 'on_demand' ? 'on_demand' : 'scheduled_daily',
    modelKey,
    model: rawModel || (meta ? meta.label : 'antigravity-skill'),
    headline: cleanSentence(input.headline || 'PNW Snow Intelligence Briefing', BRIEFING_CHAR_LIMITS.headline),
    tripSanityCheck: cleanSentence(input.tripSanityCheck || '', BRIEFING_CHAR_LIMITS.tripSanityCheck),
    redditIssues,
    resortBlogs,
    xcVerdicts,
    sourcesChecked: Array.isArray(input.sourcesChecked)
      ? input.sourcesChecked.slice(0, 12).map((s) => cleanStr(s, 80)).filter(Boolean)
      : [],
    metrics: {
      bytesProcessed: Number.isFinite(Number(input?.metrics?.bytesProcessed))
        ? Math.max(0, Math.round(Number(input.metrics.bytesProcessed)))
        : null,
      postsScanned: Number.isFinite(Number(input?.metrics?.postsScanned))
        ? Math.max(0, Math.round(Number(input.metrics.postsScanned)))
        : null,
      durationSec: Number.isFinite(Number(input?.metrics?.durationSec))
        ? Math.max(0, Math.round(Number(input.metrics.durationSec) * 10) / 10)
        : null,
      promptTokens: Number.isFinite(Number(input?.metrics?.promptTokens))
        ? Math.max(0, Math.round(Number(input.metrics.promptTokens)))
        : null,
      outputTokens: Number.isFinite(Number(input?.metrics?.outputTokens))
        ? Math.max(0, Math.round(Number(input.metrics.outputTokens)))
        : null,
    },
  };

  return { ok: true, briefing };
}

export function defaultStats() {
  return {
    lastRunAtMs: null,
    lastTriggerAtMs: null,
    lastRunByModel: {},
    lastTriggerByModel: {},
    rateLimitedCount: 0,
    runs: [], // last 60 runs: { atIso, dateKey, triggerType, modelKey, model, bytesProcessed, durationSec, promptTokens, outputTokens }
  };
}

function isFresh24h(briefing, nowMs) {
  if (!briefing || !briefing.generatedAt) return false;
  const ts = Date.parse(briefing.generatedAt);
  return Number.isFinite(ts) && nowMs - ts <= MODEL_CACHE_TTL_MS;
}

export async function readIntelState(env, nowMs = Date.now()) {
  const kv = env?.INTEL_KV;
  if (!kv) {
    return {
      kvConfigured: false,
      triggerEnabled: env?.INTEL_TRIGGER_ENABLED !== 'false',
      defaultModel: DEFAULT_MODEL_KEY,
      displayDefaultModel: DEFAULT_MODEL_KEY,
      briefingsByModel: {},
      briefing: null,
      pending: null,
      stats: defaultStats(),
    };
  }

  const [rawDefault, latest, pending, stats, ...perModel] = await Promise.all([
    kv.get(KEY_DEFAULT_MODEL, 'text').catch(() => null),
    kv.get(KEY_BRIEFING, 'json').catch(() => null),
    kv.get(KEY_PENDING, 'json').catch(() => null),
    kv.get(KEY_STATS, 'json').catch(() => null),
    ...INTEL_MODELS.map((m) => kv.get(modelKvKey(m.key), 'json').catch(() => null)),
  ]);

  const cleanDefault =
    rawDefault && INTEL_MODEL_MAP[rawDefault.trim()]?.canSchedule
      ? rawDefault.trim()
      : DEFAULT_MODEL_KEY;

  const briefingsByModel = {};
  INTEL_MODELS.forEach((m, idx) => {
    const b = perModel[idx];
    if (isFresh24h(b, nowMs)) {
      briefingsByModel[m.key] = { ...b, modelKey: m.key };
    }
  });

  // Backwards compatibility: if legacy intel:latest is fresh and its model slot isn't populated yet, hydrate it.
  if (isFresh24h(latest, nowMs)) {
    const inferredKey = resolveModelKey(latest.modelKey, latest.model);
    if (!briefingsByModel[inferredKey]) {
      briefingsByModel[inferredKey] = { ...latest, modelKey: inferredKey };
    }
  }

  const normalizedStats = {
    ...defaultStats(),
    ...(stats || {}),
    lastRunByModel: { ...(stats?.lastRunByModel || {}) },
    lastTriggerByModel: { ...(stats?.lastTriggerByModel || {}) },
  };

  const displayDefaultModel = resolveDisplayDefaultModel(briefingsByModel, cleanDefault);

  const activePending =
    pending &&
    pending.requestedAtMs &&
    nowMs - Number(pending.requestedAtMs) <= PENDING_TTL_MS
      ? pending
      : null;

  return {
    kvConfigured: true,
    triggerEnabled: env?.INTEL_TRIGGER_ENABLED !== 'false',
    defaultModel: cleanDefault,
    displayDefaultModel,
    briefingsByModel,
    briefing: briefingsByModel[displayDefaultModel] || briefingsByModel[cleanDefault] || latest || null,
    pending: activePending,
    stats: normalizedStats,
  };
}

export function getModelCooldownMs(modelKey) {
  return INTEL_MODEL_MAP[modelKey]?.cooldownMs || COOLDOWN_MS;
}

export function getModelCooldownRemainingSec(stats, modelKey, nowMs = Date.now()) {
  const s = stats || defaultStats();
  const lastRun = Number(s.lastRunByModel?.[modelKey]) || 0;
  const lastTrig = Number(s.lastTriggerByModel?.[modelKey]) || 0;
  const lastAct = Math.max(lastRun, lastTrig);
  if (!lastAct) return 0;
  return Math.max(0, Math.ceil((lastAct + getModelCooldownMs(modelKey) - nowMs) / 1000));
}

export function summarizeStats(stats, pending, nowMs = Date.now(), defaultModel = DEFAULT_MODEL_KEY) {
  const s = stats || defaultStats();
  const today = todayPacificKey(nowMs);
  const weekCutoff = nowMs - 7 * 24 * 3600_000;
  const runs = Array.isArray(s.runs) ? s.runs : [];

  const runsToday = runs.filter((r) => r.dateKey === today);
  const onDemandToday = runsToday.filter((r) => r.triggerType === 'on_demand').length;
  const runs7d = runs.filter((r) => Date.parse(r.atIso) >= weekCutoff);
  const dailyCapReached = onDemandToday >= DAILY_ON_DEMAND_CAP || runsToday.length >= DAILY_TOTAL_CAP;

  const cooldownRemainingSec = getModelCooldownRemainingSec(s, defaultModel, nowMs);
  const nextAllowedMs = cooldownRemainingSec > 0 ? nowMs + cooldownRemainingSec * 1000 : nowMs;

  const cooldownByModel = {};
  for (const m of INTEL_MODELS) {
    cooldownByModel[m.key] = getModelCooldownRemainingSec(s, m.key, nowMs);
  }

  const totalTokens7d = runs7d.reduce(
    (acc, r) => acc + (r.promptTokens || 0) + (r.outputTokens || 0),
    0
  );
  const totalBytes7d = runs7d.reduce((acc, r) => acc + (r.bytesProcessed || 0), 0);

  return {
    today,
    runsToday: runsToday.length,
    onDemandToday,
    dailyOnDemandCap: DAILY_ON_DEMAND_CAP,
    dailyTotalCap: DAILY_TOTAL_CAP,
    runsLast7d: runs7d.length,
    rateLimitedCount: s.rateLimitedCount || 0,
    totalBytes7d,
    totalTokens7d: totalTokens7d || null,
    cooldownSeconds: COOLDOWN_MS / 1000,
    cooldownRemainingSec,
    cooldownByModel,
    nextTriggerAtIso: cooldownRemainingSec > 0 ? new Date(nextAllowedMs).toISOString() : null,
    canTriggerNow: cooldownRemainingSec === 0 && !dailyCapReached && !pending,
    dailyCapReached,
    pendingRequest: pending || null,
    recentRuns: runs.slice(0, 20),
  };
}

export function buildModelsPayload(state, nowMs = Date.now()) {
  const summary = summarizeStats(state.stats, state.pending, nowMs, state.defaultModel);
  return INTEL_MODELS.map((m) => {
    const cached = state.briefingsByModel?.[m.key] || null;
    const cooldownSec = summary.cooldownByModel[m.key] || 0;
    const isPending = state.pending?.modelKey === m.key;
    return {
      key: m.key,
      label: m.label,
      shortLabel: m.shortLabel,
      provider: m.provider,
      canTrigger: m.canTrigger,
      canSchedule: m.canSchedule,
      isPriorityTier: Boolean(m.isPriorityTier),
      note: m.note,
      isDefault: m.key === state.defaultModel,
      isActiveDisplayDefault: m.key === (state.displayDefaultModel || state.defaultModel),
      hasCached: Boolean(cached),
      isPending,
      generatedAt: cached?.generatedAt || null,
      cachedUntilIso: cached?.cachedUntilIso || (cached?.generatedAt ? new Date(Date.parse(cached.generatedAt) + MODEL_CACHE_TTL_MS).toISOString() : null),
      cooldownSeconds: Math.round(getModelCooldownMs(m.key) / 1000),
      cooldownRemainingSec: cooldownSec,
      canTriggerNow:
        m.canTrigger &&
        state.triggerEnabled &&
        state.kvConfigured &&
        !isPending &&
        cooldownSec === 0 &&
        !summary.dailyCapReached,
    };
  });
}

export async function setDefaultModel(env, modelKey) {
  const meta = typeof modelKey === 'string' ? INTEL_MODEL_MAP[modelKey.trim()] : null;
  if (!meta) {
    return { ok: false, status: 400, error: 'Unknown modelKey.' };
  }
  if (!meta.canSchedule) {
    return {
      ok: false,
      status: 400,
      error: `${meta.label} runs via Antigravity rather than Cloudflare Cron and cannot be set as the automated daily cron default.`,
    };
  }
  if (!env?.INTEL_KV) {
    return { ok: false, status: 503, error: 'INTEL_KV namespace is not bound.' };
  }
  await env.INTEL_KV.put(KEY_DEFAULT_MODEL, meta.key);
  const freshState = await readIntelState(env);
  return {
    ok: true,
    status: 200,
    defaultModel: freshState.defaultModel,
    displayDefaultModel: freshState.displayDefaultModel,
    models: buildModelsPayload(freshState),
    briefingsByModel: freshState.briefingsByModel,
    briefing: freshState.briefing,
    stats: summarizeStats(freshState.stats, freshState.pending, Date.now(), freshState.defaultModel),
  };
}

export async function recordTriggerRequest(env, requestedModelKey = null, nowMs = Date.now()) {
  const state = await readIntelState(env, nowMs);
  if (!state.triggerEnabled) {
    return { ok: false, status: 503, code: 'disabled', message: 'On-demand briefing trigger is paused via kill switch.' };
  }
  if (!state.kvConfigured) {
    return {
      ok: false,
      status: 503,
      code: 'kv_unconfigured',
      message: 'Bind INTEL_KV in Cloudflare Pages to enable briefing triggers.',
    };
  }

  const targetKey = requestedModelKey
    ? String(requestedModelKey).trim()
    : state.defaultModel;
  const meta = INTEL_MODEL_MAP[targetKey];
  if (!meta) {
    return { ok: false, status: 400, code: 'invalid_model', message: `Unsupported model: ${targetKey}` };
  }
  if (!meta.canTrigger) {
    return {
      ok: false,
      status: 400,
      code: 'manual_model',
      message: `${meta.label} runs via Antigravity (ask an Antigravity chat on Gemini Helium to "Run snow-intel-briefing").`,
    };
  }

  const summary = summarizeStats(state.stats, state.pending, nowMs, targetKey);
  if (summary.dailyCapReached) {
    state.stats.rateLimitedCount = (state.stats.rateLimitedCount || 0) + 1;
    await env.INTEL_KV.put(KEY_STATS, JSON.stringify(state.stats));
    return {
      ok: false,
      status: 429,
      code: 'daily_cap',
      modelKey: targetKey,
      message: `Daily cap reached (${summary.onDemandToday}/${DAILY_ON_DEMAND_CAP} on-demand runs today).`,
      summary: summarizeStats(state.stats, state.pending, nowMs, state.defaultModel),
    };
  }

  if (state.pending?.modelKey === targetKey) {
    return {
      ok: false,
      status: 429,
      code: 'already_pending',
      modelKey: targetKey,
      message: `${meta.label} is already queued and generating — check back in ~1–2 minutes.`,
      summary: summarizeStats(state.stats, state.pending, nowMs, state.defaultModel),
    };
  }

  const modelCooldown = getModelCooldownRemainingSec(state.stats, targetKey, nowMs);
  if (modelCooldown > 0) {
    state.stats.rateLimitedCount = (state.stats.rateLimitedCount || 0) + 1;
    await env.INTEL_KV.put(KEY_STATS, JSON.stringify(state.stats));
    const mins = Math.ceil(modelCooldown / 60);
    const hoursLabel = Math.round(getModelCooldownMs(targetKey) / 3600_000) === 1 ? '1-hour' : '2-hour';
    return {
      ok: false,
      status: 429,
      code: 'cooldown',
      modelKey: targetKey,
      message: `${meta.label} ${hoursLabel} cooldown active — next run allowed in ~${mins}m (you can still run other models now).`,
      summary: summarizeStats(state.stats, state.pending, nowMs, state.defaultModel),
    };
  }

  const prevTriggerForModel = state.stats.lastTriggerByModel[targetKey] || null;
  const pending = {
    requestedAtIso: new Date(nowMs).toISOString(),
    requestedAtMs: nowMs,
    reason: 'on_demand',
    modelKey: targetKey,
  };
  state.stats.lastTriggerAtMs = nowMs;
  state.stats.lastTriggerByModel[targetKey] = nowMs;
  await Promise.all([
    env.INTEL_KV.put(KEY_PENDING, JSON.stringify(pending)),
    env.INTEL_KV.put(KEY_STATS, JSON.stringify(state.stats)),
  ]);

  return {
    ok: true,
    status: 202,
    code: 'queued',
    modelKey: targetKey,
    prevTriggerForModel,
    message: `Instruction-less refresh trigger queued for ${meta.label}.`,
    summary: summarizeStats(state.stats, pending, nowMs, state.defaultModel),
  };
}

export async function rollbackTriggerRequest(env, modelKey, prevTriggerForModel) {
  if (!env?.INTEL_KV) return;
  const stats = (await env.INTEL_KV.get(KEY_STATS, 'json').catch(() => null)) || defaultStats();
  if (!stats.lastTriggerByModel) stats.lastTriggerByModel = {};
  if (prevTriggerForModel) {
    stats.lastTriggerByModel[modelKey] = prevTriggerForModel;
  } else {
    delete stats.lastTriggerByModel[modelKey];
  }
  await Promise.all([
    env.INTEL_KV.put(KEY_PENDING, JSON.stringify(null)),
    env.INTEL_KV.put(KEY_STATS, JSON.stringify(stats)),
  ]);
}

export async function saveUploadedBriefing(env, briefing, nowMs = Date.now()) {
  const state = await readIntelState(env, nowMs);
  if (!state.kvConfigured) {
    return { ok: false, status: 503, error: 'INTEL_KV namespace is not bound.' };
  }
  const modelKey = resolveModelKey(briefing.modelKey, briefing.model);
  const storedBriefing = {
    ...briefing,
    modelKey,
    cachedUntilIso: new Date(Date.parse(briefing.generatedAt) + MODEL_CACHE_TTL_MS).toISOString(),
  };

  const stats = state.stats || defaultStats();
  stats.lastRunAtMs = nowMs;
  if (!stats.lastRunByModel) stats.lastRunByModel = {};
  stats.lastRunByModel[modelKey] = nowMs;

  const entry = {
    atIso: storedBriefing.generatedAt,
    dateKey: todayPacificKey(nowMs),
    triggerType: state.pending?.modelKey === modelKey ? 'on_demand' : storedBriefing.triggerType,
    modelKey,
    model: storedBriefing.model,
    bytesProcessed: storedBriefing.metrics?.bytesProcessed ?? null,
    postsScanned: storedBriefing.metrics?.postsScanned ?? null,
    durationSec: storedBriefing.metrics?.durationSec ?? null,
    promptTokens: storedBriefing.metrics?.promptTokens ?? null,
    outputTokens: storedBriefing.metrics?.outputTokens ?? null,
  };
  stats.runs = [entry, ...(stats.runs || [])].slice(0, 60);

  const writes = [
    env.INTEL_KV.put(modelKvKey(modelKey), JSON.stringify(storedBriefing), {
      expirationTtl: MODEL_CACHE_TTL_SEC,
    }),
    env.INTEL_KV.put(KEY_PENDING, JSON.stringify(null)),
    env.INTEL_KV.put(KEY_STATS, JSON.stringify(stats)),
  ];
  // Only update legacy intel:latest when saving the current default model so other models never overwrite it
  if (modelKey === state.defaultModel) {
    writes.push(env.INTEL_KV.put(KEY_BRIEFING, JSON.stringify(storedBriefing)));
  }
  await Promise.all(writes);

  const freshState = await readIntelState(env, nowMs);
  return {
    ok: true,
    status: 200,
    modelKey,
    briefing: storedBriefing,
    defaultModel: freshState.defaultModel,
    displayDefaultModel: freshState.displayDefaultModel,
    models: buildModelsPayload(freshState, nowMs),
    briefingsByModel: freshState.briefingsByModel,
    summary: summarizeStats(freshState.stats, null, nowMs, freshState.defaultModel),
  };
}
