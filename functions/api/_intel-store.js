// Shared KV contract, strict schema validation, 2-hour cooldown & daily cap for AI/Reddit Intel Briefing.

export const COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 hours
export const DAILY_ON_DEMAND_CAP = 6; // + 1 daily scheduled = 7/day worst case
export const DAILY_TOTAL_CAP = 7;

const KEY_BRIEFING = 'intel:latest';
const KEY_PENDING = 'intel:pending_trigger';
const KEY_STATS = 'intel:stats';

function cleanStr(v, maxLen = 280) {
  if (typeof v !== 'string') return '';
  return v
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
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
    ? input.redditIssues.slice(0, 8).map((item) => ({
        spotId: cleanStr(item?.spotId || 'general', 32),
        severity: severitySet.has(item?.severity) ? item.severity : 'info',
        title: cleanStr(item?.title || '', 120),
        summary: cleanStr(item?.summary || '', 260),
        subreddit: cleanStr(item?.subreddit || '', 40),
        postedAgo: cleanStr(item?.postedAgo || '', 32),
        url: cleanUrl(item?.url),
      })).filter((i) => i.title)
    : [];

  const resortBlogs = Array.isArray(input.resortBlogs)
    ? input.resortBlogs.slice(0, 4).map((b) => ({
        spotId: cleanStr(b?.spotId || '', 32),
        headline: cleanStr(b?.headline || '', 140),
        takeaway: cleanStr(b?.takeaway || '', 360),
        url: cleanUrl(b?.url),
      })).filter((b) => b.takeaway || b.headline)
    : [];

  const xcVerdicts = Array.isArray(input.xcVerdicts)
    ? input.xcVerdicts.slice(0, 4).map((x) => ({
        area: cleanStr(x?.area || '', 60),
        verdict: cleanStr(x?.verdict || '', 60),
        summary: cleanStr(x?.summary || '', 260),
        url: cleanUrl(x?.url),
      })).filter((x) => x.area)
    : [];

  const generatedAt =
    typeof input.generatedAt === 'string' && !Number.isNaN(Date.parse(input.generatedAt))
      ? new Date(input.generatedAt).toISOString()
      : new Date().toISOString();

  const briefing = {
    schemaVersion: 1,
    generatedAt,
    triggerType: input.triggerType === 'on_demand' ? 'on_demand' : 'scheduled_daily',
    model: cleanStr(input.model || 'antigravity-skill', 60),
    headline: cleanStr(input.headline || 'PNW Snow Intelligence Briefing', 240),
    tripSanityCheck: cleanStr(input.tripSanityCheck || '', 680),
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
    rateLimitedCount: 0,
    runs: [], // last 60 runs: { atIso, dateKey, triggerType, model, bytesProcessed, durationSec, promptTokens, outputTokens }
  };
}

export async function readIntelState(env) {
  const kv = env?.INTEL_KV;
  if (!kv) {
    return {
      kvConfigured: false,
      triggerEnabled: env?.INTEL_TRIGGER_ENABLED !== 'false',
      briefing: null,
      pending: null,
      stats: defaultStats(),
    };
  }
  const [briefing, pending, stats] = await Promise.all([
    kv.get(KEY_BRIEFING, 'json'),
    kv.get(KEY_PENDING, 'json'),
    kv.get(KEY_STATS, 'json'),
  ]);
  return {
    kvConfigured: true,
    triggerEnabled: env?.INTEL_TRIGGER_ENABLED !== 'false',
    briefing: briefing || null,
    pending: pending || null,
    stats: stats || defaultStats(),
  };
}

export function summarizeStats(stats, pending, nowMs = Date.now()) {
  const s = stats || defaultStats();
  const today = todayPacificKey(nowMs);
  const weekCutoff = nowMs - 7 * 24 * 3600_000;
  const runs = Array.isArray(s.runs) ? s.runs : [];

  const runsToday = runs.filter((r) => r.dateKey === today);
  const onDemandToday = runsToday.filter((r) => r.triggerType === 'on_demand').length;
  const runs7d = runs.filter((r) => Date.parse(r.atIso) >= weekCutoff);
  const lastActivityMs = Math.max(s.lastRunAtMs || 0, s.lastTriggerAtMs || 0);
  const nextAllowedMs = lastActivityMs ? lastActivityMs + COOLDOWN_MS : nowMs;
  const cooldownRemainingSec = Math.max(0, Math.ceil((nextAllowedMs - nowMs) / 1000));
  const dailyCapReached = onDemandToday >= DAILY_ON_DEMAND_CAP || runsToday.length >= DAILY_TOTAL_CAP;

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
    nextTriggerAtIso: cooldownRemainingSec > 0 ? new Date(nextAllowedMs).toISOString() : null,
    canTriggerNow: cooldownRemainingSec === 0 && !dailyCapReached && !pending,
    dailyCapReached,
    pendingRequest: pending || null,
    recentRuns: runs.slice(0, 15),
  };
}

export async function recordTriggerRequest(env, nowMs = Date.now()) {
  const state = await readIntelState(env);
  if (!state.triggerEnabled) {
    return { ok: false, status: 503, code: 'disabled', message: 'On-demand briefing trigger is paused via kill switch.' };
  }
  if (!state.kvConfigured) {
    return {
      ok: false,
      status: 503,
      code: 'kv_unconfigured',
      message: 'Bind INTEL_KV in Cloudflare Pages to enable remote agent triggers.',
    };
  }

  const summary = summarizeStats(state.stats, state.pending, nowMs);
  if (state.pending) {
    return {
      ok: false,
      status: 429,
      code: 'already_pending',
      message: 'A refresh request is already queued for the remote Antigravity agent.',
      summary,
    };
  }
  if (summary.dailyCapReached) {
    state.stats.rateLimitedCount = (state.stats.rateLimitedCount || 0) + 1;
    await env.INTEL_KV.put(KEY_STATS, JSON.stringify(state.stats));
    return {
      ok: false,
      status: 429,
      code: 'daily_cap',
      message: `Daily cap reached (${summary.onDemandToday}/${DAILY_ON_DEMAND_CAP} on-demand runs today).`,
      summary: summarizeStats(state.stats, state.pending, nowMs),
    };
  }
  if (summary.cooldownRemainingSec > 0) {
    state.stats.rateLimitedCount = (state.stats.rateLimitedCount || 0) + 1;
    await env.INTEL_KV.put(KEY_STATS, JSON.stringify(state.stats));
    const mins = Math.ceil(summary.cooldownRemainingSec / 60);
    return {
      ok: false,
      status: 429,
      code: 'cooldown',
      message: `Global 2-hour cooldown active — next trigger allowed in ~${mins}m.`,
      summary: summarizeStats(state.stats, state.pending, nowMs),
    };
  }

  const pending = {
    requestedAtIso: new Date(nowMs).toISOString(),
    requestedAtMs: nowMs,
    reason: 'on_demand',
  };
  state.stats.lastTriggerAtMs = nowMs;
  await Promise.all([
    env.INTEL_KV.put(KEY_PENDING, JSON.stringify(pending)),
    env.INTEL_KV.put(KEY_STATS, JSON.stringify(state.stats)),
  ]);

  return {
    ok: true,
    status: 202,
    code: 'queued',
    message: 'Instruction-less refresh trigger queued for the remote Antigravity briefing skill.',
    summary: summarizeStats(state.stats, pending, nowMs),
  };
}

export async function saveUploadedBriefing(env, briefing, nowMs = Date.now()) {
  const state = await readIntelState(env);
  if (!state.kvConfigured) {
    return { ok: false, status: 503, error: 'INTEL_KV namespace is not bound.' };
  }
  const stats = state.stats || defaultStats();
  stats.lastRunAtMs = nowMs;
  const entry = {
    atIso: briefing.generatedAt,
    dateKey: todayPacificKey(nowMs),
    triggerType: state.pending ? 'on_demand' : briefing.triggerType,
    model: briefing.model,
    bytesProcessed: briefing.metrics?.bytesProcessed ?? null,
    postsScanned: briefing.metrics?.postsScanned ?? null,
    durationSec: briefing.metrics?.durationSec ?? null,
    promptTokens: briefing.metrics?.promptTokens ?? null,
    outputTokens: briefing.metrics?.outputTokens ?? null,
  };
  stats.runs = [entry, ...(stats.runs || [])].slice(0, 60);

  await Promise.all([
    env.INTEL_KV.put(KEY_BRIEFING, JSON.stringify(briefing)),
    env.INTEL_KV.put(KEY_PENDING, JSON.stringify(null)),
    env.INTEL_KV.put(KEY_STATS, JSON.stringify(stats)),
  ]);

  return { ok: true, status: 200, briefing, summary: summarizeStats(stats, null, nowMs) };
}
