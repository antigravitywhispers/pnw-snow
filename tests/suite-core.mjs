// Zero-dependency test suite executable under both Node (`node --test`) and headless Firefox SpiderMonkey.

import {
  evaluatePassAccess,
  evaluateClosureAlert,
  evaluateXcGrooming,
  recommendDiscipline,
  formatDisciplineLabel,
  classifySkyCondition,
  summarizeUpcomingRain,
  buildNext24hBreakdown,
  evaluateDriveStatus,
  classifyDriveEta,
  extractCriticalOpsAlerts,
  evaluateTravelWindowHazards,
  buildWeeklyPlan,
  findForecastWindows,
  findClosestHistoryPoint,
  computeDailyModelSpread,
  analyzeRainFreezeCycle,
  describeFreezeVsTerrain,
  classifyPrecipHour,
  formatFreshness,
  cacheBustUrl,
  readValidClientCache,
  readValidAlertsCache,
  CLIENT_CACHE_TTL_MS,
  ALERTS_CACHE_TTL_MS,
  CLIENT_CACHE_VERSION,
  SPOTS,
  QUICK_LINK_GROUPS,
  fmtSnow,
  fmtTemp,
} from '../public/js/snow-engine.js';

import { parsePacificWallClockToIso, decodeHtmlEntities } from '../functions/api/_lib.js';
import {
  parseSnoqualmieReportPal,
  parseSnoqualmieCamEmbeds,
  parseStevensOnTheSnow,
  parseStevensBlogPosts,
  parseKongsbergersGrooming,
  formatCloseTimeLabel,
  parseSnoqualmieHoursForDate,
  resolveStevensClosingTime,
} from '../functions/api/resorts.js';
import { sanitizeRedditCachePayload } from '../functions/api/intel/reddit-cache.js';
import {
  renderSnowStakeGaugeSvg,
} from '../public/js/charts.js';
import { parseNwsAlerts, ALERTS_TTL_SEC } from '../functions/api/alerts.js';
import {
  DRIVE_GOOGLE_TTL_SEC,
  parseWsdotPassReports,
  parseWsdotCamsAndWeather,
  parseWsdotTravelTimes,
  applyWsdotCorridorBlend,
  decodeGooglePolyline,
  parseGoogleComputeRoutes,
  deriveI90CorridorRoute,
  getOrFillDriveKvCache,
} from '../functions/api/drive.js';
import { parseOpenMeteoForecast } from '../functions/api/forecast.js';
import { isAllowedCamUrl, sniffImageContentType } from '../functions/api/cam-proxy.js';
import {
  validateAndSanitizeBriefing,
  BRIEFING_CHAR_LIMITS,
  recordTriggerRequest,
  saveUploadedBriefing,
  setDefaultModel,
  readIntelState,
  COOLDOWN_MS,
  HELIUM_COOLDOWN_MS,
  MODEL_CACHE_TTL_MS,
  DAILY_ON_DEMAND_CAP,
} from '../functions/api/_intel-store.js';

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

function assertEqual(actual, expected, label = '') {
  if (actual !== expected) {
    throw new Error(`${label ? `${label}: ` : ''}expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function makeMockKv() {
  const map = new Map();
  return {
    async get(k, type) {
      if (!map.has(k)) return null;
      const v = map.get(k);
      return type === 'json' ? JSON.parse(v) : v;
    },
    async put(k, v) {
      map.set(k, typeof v === 'string' ? v : JSON.stringify(v));
    },
  };
}

export const TEST_CASES = [
  {
    // Verify 2026-27 Stevens Select, Snoqualmie Off-Peak, and Sno-Park access rules across weekdays, weekends, and holiday blackouts.
    name: 'evaluatePassAccess handles Stevens Select, Snoqualmie Off-Peak, and Sno-Park rules',
    async fn() {
      const cases = [
        // Sat Dec 19: Stevens Select is peak (3 PM+ night only), Snoqualmie Off-Peak is NOT yet peak (valid all day!)
        { spot: 'stevens', iso: '2026-12-19T18:00:00Z', status: 'night-only', day: false, night: true },
        { spot: 'snoqualmie', iso: '2026-12-19T18:00:00Z', status: 'all-day', day: true, night: true },
        // Mon Dec 21: regular off-peak Monday -> valid all day at both resorts
        { spot: 'stevens', iso: '2026-12-21T19:00:00Z', status: 'all-day', day: true, night: false },
        { spot: 'snoqualmie', iso: '2026-12-21T19:00:00Z', status: 'all-day', day: true, night: false },
        // Thu Dec 24 (Christmas Eve): valid all day, NO night ops at either resort
        { spot: 'stevens', iso: '2026-12-24T19:00:00Z', status: 'all-day', day: true, night: false },
        { spot: 'snoqualmie', iso: '2026-12-24T19:00:00Z', status: 'all-day', day: true, night: false },
        // Fri Dec 25 (Christmas Day): valid all day + night ops
        { spot: 'stevens', iso: '2026-12-25T19:00:00Z', status: 'all-day', day: true, night: true },
        { spot: 'snoqualmie', iso: '2026-12-25T19:00:00Z', status: 'all-day', day: true, night: true },
        // Mon Jan 18 (MLK Day): peak blackout on both resorts
        { spot: 'stevens', iso: '2027-01-18T19:00:00Z', status: 'blackout-no-night', day: false, night: false },
        { spot: 'snoqualmie', iso: '2027-01-18T19:00:00Z', status: 'blackout-no-night', day: false, night: false },
        // Sat Jan 16: both peak -> night-only after 3 PM
        { spot: 'snoqualmie', iso: '2027-01-16T19:00:00Z', status: 'night-only', day: false, night: true },
        // Cabin Creek Sno-Park valid all day
        { spot: 'cabin_creek', iso: '2027-01-18T19:00:00Z', status: 'all-day', day: true, night: true },
      ];
      for (const c of cases) {
        const res = evaluatePassAccess(c.spot, c.iso);
        assertEqual(res.status, c.status, `${c.spot} ${c.iso} status`);
        assertEqual(res.dayAllowed, c.day, `${c.spot} ${c.iso} dayAllowed`);
        assertEqual(res.nightAllowed, c.night, `${c.spot} ${c.iso} nightAllowed`);
      }
      // Christmas Eve reminder explicitly notes no night skiing
      const xmasStevens = evaluatePassAccess('stevens', '2026-12-24T19:00:00Z');
      assert(xmasStevens.windowText.includes('4:00 PM') && /no night/i.test(xmasStevens.reminder), 'Stevens Christmas Eve text');
      const xmasSnoq = evaluatePassAccess('snoqualmie', '2026-12-24T19:00:00Z');
      assert(xmasSnoq.windowText.includes('4:00 PM') && /no night/i.test(xmasSnoq.reminder), 'Snoqualmie Christmas Eve text');
      // Live schedule override: cancelled night ops on a peak Saturday flips night-only -> blackout-no-night
      const cancelledPeak = evaluatePassAccess('stevens', '2027-01-16T19:00:00Z', { nightOpsToday: false, closesAt: '4 PM' });
      assertEqual(cancelledPeak.status, 'blackout-no-night', 'cancelled peak night ops status');
      assertEqual(cancelledPeak.nightAllowed, false, 'cancelled peak nightAllowed');
      assert(/closes 4 PM/i.test(cancelledPeak.reminder), 'cancelled peak reminder includes closesAt');
      // Live schedule override: cancelled night ops on an off-peak Friday stays valid all day but notes daytime-only
      const cancelledOffPeak = evaluatePassAccess('snoqualmie', '2026-12-18T19:00:00Z', { nightOpsToday: false, closesAt: '4 PM' });
      assertEqual(cancelledOffPeak.status, 'all-day', 'cancelled off-peak status');
      assertEqual(cancelledOffPeak.nightAllowed, false, 'cancelled off-peak nightAllowed');
      assert(/no night skiing today/i.test(cancelledOffPeak.reminder), 'cancelled off-peak reminder');
    },
  },
  {
    // Verify closure alert colors (green/yellow/orange/red) and confirm double-black ("expert") runs are strictly ignored.
    name: 'evaluateClosureAlert tiers and ignores double-black expert runs',
    async fn() {
      const baseLifts = [
        { name: 'L1', status: 'Open' },
        { name: 'L2', status: 'Open' },
        { name: 'L3', status: 'Open' },
        { name: 'L4', status: 'Open' },
      ];
      // Only double-black expert runs closed -> must be green 100%!
      const onlyExpertClosed = evaluateClosureAlert({
        resortStatus: 'Open',
        lifts: baseLifts,
        trails: [
          { name: 'Green1', difficulty: 'novice', status: 'Open' },
          { name: 'Blue1', difficulty: 'intermediate', status: 'Open' },
          { name: 'Black1', difficulty: 'advanced', status: 'Open' },
          { name: 'DoubleBlack1', difficulty: 'expert', status: 'Closed' },
          { name: 'DoubleBlack2', difficulty: 'expert', status: 'Closed' },
        ],
      });
      assertEqual(onlyExpertClosed.level, 'green', 'expert-only closed must be green');
      assertEqual(onlyExpertClosed.openPct, 100, 'expert-only closed openPct');

      // 80% open (1 single-black closed out of 5) -> yellow
      const yellowCase = evaluateClosureAlert({
        resortStatus: 'Open',
        lifts: baseLifts,
        trails: [
          { difficulty: 'novice', status: 'Open' },
          { difficulty: 'intermediate', status: 'Open' },
          { difficulty: 'intermediate', status: 'Open' },
          { difficulty: 'advanced', status: 'Open' },
          { difficulty: 'advanced', status: 'Closed' },
        ],
      });
      assertEqual(yellowCase.level, 'yellow', '80% open must be yellow');
      assertEqual(yellowCase.chipLabel, '80% Open', 'yellow chipLabel omits wordy prefix');

      // 60% open (<75%) -> orange
      const orangeCase = evaluateClosureAlert({
        resortStatus: 'Open',
        liftsOpen: 10,
        liftsTotal: 14,
        runsOpen: 35,
        runsTotal: 57,
      });
      assertEqual(orangeCase.level, 'orange', '<75% open must be orange');
      assertEqual(orangeCase.chipLabel, '61% Open', 'orange chipLabel omits Limited prefix');

      // 47% open (<50%) -> red
      const redCase = evaluateClosureAlert({
        resortStatus: 'Open',
        liftsOpen: 8,
        liftsTotal: 14,
        runsOpen: 27,
        runsTotal: 57,
      });
      assertEqual(redCase.level, 'red', '<50% open must be red');
      assertEqual(redCase.chipLabel, '47% Open', 'red chipLabel omits Red Alert prefix');

      // Closed resort -> red
      const closedCase = evaluateClosureAlert({ resortStatus: 'Closed', liftsOpen: 0, liftsTotal: 25, runsOpen: 0, runsTotal: 126 });
      assertEqual(closedCase.level, 'red', 'closed resort must be red');
    },
  },
  {
    // Verify discipline recommender matches user preferences across powder, light powder/slush, firm groomed, rain, and XC.
    name: 'recommendDiscipline picks correct snow sport across all 5 disciplines',
    async fn() {
      const cases = [
        { type: 'resort', cond: { snow24In: 12, rain24In: 0, tempF: 26, windGustMph: 20, freezingLevelFt: 2500, baseElevFt: 4000 }, primary: 'Snowboard' },
        { type: 'resort', cond: { snow24In: 3, rain24In: 0, tempF: 29, windGustMph: 14, freezingLevelFt: 2800, baseElevFt: 3000 }, primary: 'Snowskate', secondary: 'Snowboard' },
        { type: 'resort', cond: { snow24In: 1.8, rain24In: 0, tempF: 27, windGustMph: 12, freezingLevelFt: 2600, baseElevFt: 3000 }, primary: 'Snowskate', secondary: 'Alpine Ski' },
        { type: 'resort', cond: { snow24In: 0, rain24In: 0, tempF: 36, windGustMph: 10, freezingLevelFt: 3400, baseElevFt: 3000 }, primary: 'Snowskate', secondary: 'Alpine Ski' },
        { type: 'resort', cond: { snow24In: 0.5, rain24In: 0, tempF: 24, windGustMph: 12, freezingLevelFt: 2000, baseElevFt: 4000 }, primary: 'Alpine Ski' },
        { type: 'resort', cond: { snow24In: 0, rain24In: 0.4, tempF: 39, windGustMph: 25, freezingLevelFt: 5500, baseElevFt: 3000 }, primary: 'Hold / Wait' },
        { type: 'xc', cond: { snow24In: 7, rain24In: 0, tempF: 25, baseElevFt: 2500 }, primary: 'Classic XC' },
        { type: 'xc', cond: { snow24In: 0.5, rain24In: 0, tempF: 26, baseElevFt: 2500 }, primary: 'Skate XC' },
        { type: 'xc', cond: { snow24In: 0, rain24In: 0, tempF: 22, hadRainThenFreeze: true, baseElevFt: 2500 }, primary: 'Skip XC' },
      ];
      for (const c of cases) {
        const res = recommendDiscipline(c.cond, c.type);
        assertEqual(res.primary, c.primary, `${c.type} ${JSON.stringify(c.cond)}`);
        if (c.secondary) {
          assertEqual(res.secondary, c.secondary, `paired ski/snowboard for ${JSON.stringify(c.cond)}`);
        }
        if (res.primary === 'Snowskate') {
          assert(
            res.secondary === 'Snowboard' || res.secondary === 'Alpine Ski',
            'Snowskate MUST always include explicit Alpine Ski vs Snowboard pairing'
          );
          assertEqual(formatDisciplineLabel(res), `Snowskate / ${res.secondary}`, 'formatDisciplineLabel includes paired Ski/Snowboard');
        }
      }
    },
  },
  {
    // Verify XC grooming verdicts reject ice/washed-out reports, caution on no-grooming heavy snow, and green-light corduroy.
    name: 'evaluateXcGrooming parses Kongsbergers prose into actionable verdicts',
    async fn() {
      const icy = evaluateXcGrooming('Trails refroze into a sheet of ice overnight.', [], {});
      assertEqual(icy.tier, 'avoid', 'icy should avoid');

      const washed = evaluateXcGrooming('Pouring rain washed out lower trails.', [], {});
      assertEqual(washed.tier, 'avoid', 'washed out should avoid');

      const wetHeavy = evaluateXcGrooming('Wet heavy bottomless snow. No grooming this morning.', [], { snow24In: 5 });
      assertEqual(wetHeavy.tier, 'caution', 'no grooming heavy snow should caution');
      assertEqual(wetHeavy.discipline, 'Classic XC', 'heavy snow recommends Classic XC');

      const groomed = evaluateXcGrooming('Freshly groomed corduroy and classic tracks set.', [{ name: 'The Road', status: 'Groomed' }], { snow24In: 0.5, tempF: 26 });
      assertEqual(groomed.tier, 'great', 'fresh corduroy should be great');
      assertEqual(groomed.discipline, 'Skate XC', 'firm corduroy prefers Skate XC');

      const missing = evaluateXcGrooming('', [], { snow24In: 0, rain24In: 0, tempF: 26 }, { hasReport: false });
      assertEqual(missing.tier, 'unknown', 'missing grooming report must not invent Good verdict');
    },
  },
  {
    // Verify WSDOT road/chain restriction badges report clean restrictions without vehicle-specific callouts.
    name: 'evaluateDriveStatus reports clean WSDOT road and chain restrictions',
    async fn() {
      const awdExempt = evaluateDriveStatus(
        { eastbound: 'Chains required on all vehicles except all wheel drive.', roadCondition: 'Compact snow' },
        [],
        []
      );
      assertEqual(awdExempt.level, 'yellow', 'chains-except-AWD triggers yellow restriction badge');
      assertEqual(awdExempt.badge, 'Chains Required (Except AWD)');
      assertEqual(awdExempt.hasRestriction, true);

      const noRestr = evaluateDriveStatus(
        { eastbound: 'No restrictions.', roadCondition: 'Bare and dry' },
        [],
        []
      );
      assertEqual(noRestr.level, 'green', 'no restrictions triggers green');
      assertEqual(noRestr.hasRestriction, false);

      const chainsAll = evaluateDriveStatus(
        { eastbound: 'Chains required on all vehicles.', roadCondition: 'Heavy snow' },
        [],
        []
      );
      assertEqual(chainsAll.level, 'orange', 'chains on all vehicles (including AWD) triggers orange');

      const closed = evaluateDriveStatus(
        { eastbound: 'Pass closed due to avalanche control.' },
        [],
        []
      );
      assertEqual(closed.level, 'red', 'pass closed triggers red');

      // Overnight exit ramp construction must NOT trigger false Pass Closed red badge
      const rampOnly = evaluateDriveStatus(
        { eastbound: 'Traction Tires Advised.', roadCondition: 'Bare and wet.' },
        [{ road: 'I-90', roadClosedFlag: 0, headline: 'The eastbound I-90 off-ramp to Factoria Blvd will be closed overnight.' }],
        []
      );
      assertEqual(rampOnly.level, 'yellow', 'traction advised with off-ramp notice should not flag pass closed');

      // 4-tier drive ETA traffic color coding: normal, slower, much_slower, nodata
      assertEqual(classifyDriveEta({ durationMin: 50, historicDurationMin: 48, trafficDelayMin: 2, isLiveTraffic: true }, 48).tier, 'normal', 'normal traffic -> green');
      assertEqual(classifyDriveEta({ durationMin: 57, historicDurationMin: 47, trafficDelayMin: 2, isLiveTraffic: true }, 48).tier, 'slower', 'live vs historic snow slowdown (+10m / +21%) -> slower (yellow) even when jam delay is 2m');
      assertEqual(classifyDriveEta({ durationMin: 92, historicDurationMin: 47, trafficDelayMin: 20, isLiveTraffic: true }, 48).tier, 'much_slower', 'heavy delay -> much slower (red)');
      assertEqual(classifyDriveEta({ durationMin: 48, trafficDelayMin: null, isLiveTraffic: false }, 48).tier, 'nodata', 'no live traffic -> nodata (gray)');
      assertEqual(classifyDriveEta(null, 48).tier, 'nodata', 'missing route -> nodata (gray)');
    },
  },
  {
    // Verify Weekly Trip Recommender prefers Monday/Friday weekdays over Weekend Nights when weekday conditions are solid, and flags Weekend Nights when storms only hit weekends.
    name: 'buildWeeklyPlan prefers Mon/Fri when good and flags Weekend Nights when superior',
    async fn() {
      // Scenario A: Both Mon Dec 21 and Sat Dec 19 have good snow -> Monday weekday should win
      const dailyGoodMon = {
        stevens: [
          { dateKey: '2026-12-19', snowIn: 7, rainIn: 0, tempAvgF: 27, maxWindGustMph: 20, avgFreezingFt: 2500 },
          { dateKey: '2026-12-21', snowIn: 8, rainIn: 0, tempAvgF: 26, maxWindGustMph: 16, avgFreezingFt: 2400 },
        ],
        snoqualmie: [],
        cabin_creek: [{ dateKey: '2026-12-20', snowIn: 1, rainIn: 0, tempAvgF: 27, maxWindGustMph: 10, avgFreezingFt: 2300 }],
      };
      const planA = buildWeeklyPlan(dailyGoodMon);
      assert(planA.bestWeekdayResort?.dateKey === '2026-12-21', 'Monday should be top weekday resort');
      assert(planA.headline.includes('Prefer Mon 12/21'), `Expected Monday preference headline, got: ${planA.headline}`);
      assert(planA.bestWeekendXc?.spotId === 'cabin_creek', 'Weekend XC should pick Cabin Creek');

      // Scenario B: Rain on Monday & Friday, big powder on Saturday night -> Weekend Night should win
      const dailyWeekendOnly = {
        stevens: [
          { dateKey: '2026-12-19', snowIn: 12, rainIn: 0, tempAvgF: 25, maxWindGustMph: 18, avgFreezingFt: 2400 },
          { dateKey: '2026-12-21', snowIn: 0, rainIn: 0.6, tempAvgF: 40, maxWindGustMph: 20, avgFreezingFt: 5800 },
          { dateKey: '2026-12-25', snowIn: 0, rainIn: 0.5, tempAvgF: 39, maxWindGustMph: 20, avgFreezingFt: 5600 },
        ],
      };
      const planB = buildWeeklyPlan(dailyWeekendOnly);
      assert(planB.headline.includes('Weekend Night'), `Expected Weekend Night headline, got: ${planB.headline}`);
    },
  },
  {
    // Verify precipitation classifier, storm window detection, history nearest-point matching, freshness, cacheBustUrl, and units.
    name: 'engine utilities handle precip classification, storm windows, history scrub, and data URIs',
    async fn() {
      assertEqual(classifyPrecipHour({ snowfallIn: 0.5, rainIn: 0, tempF: 26 }), 'snow');
      assertEqual(classifyPrecipHour({ snowfallIn: 0, rainIn: 0.15, tempF: 38 }), 'rain');
      assertEqual(classifyPrecipHour({ snowfallIn: 0.2, rainIn: 0.08, tempF: 33 }), 'mix');
      assertEqual(classifyPrecipHour({ snowfallIn: 0, rainIn: 0, precipIn: 0 }), 'dry');

      const hours = Array.from({ length: 10 }, (_, i) => ({
        timeIso: new Date(Date.UTC(2026, 11, 19, 12 + i)).toISOString(),
        snowfallIn: i >= 2 && i <= 6 ? 0.8 : 0,
        rainIn: 0,
        tempF: 27,
        freezingLevelFt: 2600,
        windGustMph: 22,
      }));
      const wins = findForecastWindows(hours, 3500);
      assertEqual(wins.length, 1, 'should detect 1 storm window');
      assertEqual(wins[0].id, 'S1');
      assertEqual(wins[0].totalSnowIn, 4);

      const closest = findClosestHistoryPoint(
        [{ ts: 1000, v: 1 }, { ts: 4000, v: 2 }, { ts: 9000, v: 3 }],
        4200,
        500
      );
      assertEqual(closest?.v, 2, 'nearest history point');

      assertEqual(cacheBustUrl('data:image/svg+xml,abc', 123), 'data:image/svg+xml,abc', 'must not mutate data URIs');
      assert(cacheBustUrl('https://x.test/cam.jpg', 99).includes('_t=99'), 'must bust normal URLs');

      const fresh = formatFreshness('2026-12-19T19:00:00Z', 60, Date.parse('2026-12-19T19:20:00Z'));
      assertEqual(fresh.isStale, false);
      const stale = formatFreshness('2026-12-19T17:00:00Z', 60, Date.parse('2026-12-19T19:20:00Z'));
      assertEqual(stale.isStale, true);

      assertEqual(fmtSnow(10, 'metric'), '25.4 cm');
      assertEqual(fmtTemp(32, 'metric'), '0°C');

      const haz = evaluateTravelWindowHazards(
        [{ timeIso: '2026-12-19T19:00:00Z', snowfallIn: 0.9, rainIn: 0, windGustMph: 25, tempF: 27 }],
        '2026-12-19',
        false
      );
      assertEqual(haz.outbound.risk, 'high', 'heavy snow rate in outbound window should flag high risk');

      // Short-TTL (30m) SWR client cache: <=30m hydrates immediately, >30m is strictly purged
      const nowMs = Date.parse('2026-12-20T05:00:00Z');
      const freshCache = readValidClientCache(
        JSON.stringify({ version: CLIENT_CACHE_VERSION, savedAtMs: nowMs - 10 * 60_000, data: { resorts: { ok: 1 } } }),
        nowMs
      );
      assertEqual(freshCache.valid, true, '10m old cache must hydrate');
      assertEqual(freshCache.ageMin, 10);

      const expiredCache = readValidClientCache(
        JSON.stringify({ version: CLIENT_CACHE_VERSION, savedAtMs: nowMs - CLIENT_CACHE_TTL_MS - 1000, data: { resorts: { ok: 1 } } }),
        nowMs
      );
      assertEqual(expiredCache.valid, false, '>30m old cache must NOT hydrate');
      assertEqual(expiredCache.expired, true, '>30m old cache must be marked expired for purge');

      // 4-hour weather alerts cache & Snoqualmie-first default order
      assertEqual(SPOTS[0].id, 'snoqualmie', 'Snoqualmie must be default first spot');
      assertEqual(ALERTS_TTL_SEC, 14400, 'Server weather alerts TTL is 4 hours');
      const freshAlerts = readValidAlertsCache(
        JSON.stringify({ version: CLIENT_CACHE_VERSION, savedAtMs: nowMs - 2 * 3600_000, data: { alerts: { snoqualmie: [], stevens: [] } } }),
        nowMs
      );
      assertEqual(freshAlerts.valid, true, '2h old alerts cache must hydrate within 4h TTL');
      const expiredAlerts = readValidAlertsCache(
        JSON.stringify({ version: CLIENT_CACHE_VERSION, savedAtMs: nowMs - ALERTS_CACHE_TTL_MS - 1000, data: { alerts: { snoqualmie: [], stevens: [] } } }),
        nowMs
      );
      assertEqual(expiredAlerts.valid, false, '>4h old alerts cache must expire');
      const parsedNws = parseNwsAlerts({ features: [{ id: 'a1', properties: { event: 'Winter Storm Warning', sent: '2026-12-19T14:00:00Z', headline: 'Heavy snow' } }] });
      assertEqual(parsedNws[0].sent, '2026-12-19T14:00:00Z', 'NWS alert preserves sent timestamp for age display');
    },
  },
  {
    // Verify Pacific wall-clock to UTC ISO conversion handles both winter PST (-08:00) and summer PDT (-07:00) accurately.
    name: 'parsePacificWallClockToIso handles PST, PDT, and forced SNOTEL PST accurately',
    async fn() {
      assertEqual(parsePacificWallClockToIso('2026-12-19 10:00'), '2026-12-19T18:00:00.000Z', 'winter PST');
      assertEqual(parsePacificWallClockToIso('2026-07-15 10:00'), '2026-07-15T17:00:00.000Z', 'summer PDT');
      assertEqual(parsePacificWallClockToIso('2026-07-15 10:00', { forcePst: true }), '2026-07-15T18:00:00.000Z', 'SNOTEL forced PST');
    },
  },
  {
    // Regression test real upstream parser fixtures for Snoqualmie ReportPal, Stevens OnTheSnow, Kongsbergers, WSDOT (TemperatureFarhenheit typo), and cam-proxy allowlist.
    name: 'upstream edge parsers handle live HTML/JSON fixtures and strict cam-proxy allowlist',
    async fn() {
      const snoqLong = 'A'.repeat(2800) + ' Stay tuned and keep thinking snow!';
      const snoq = parseSnoqualmieReportPal({
        updated: '2026-12-19T19:03:10Z',
        operations: { resortStatus: 'Closed' },
        currentConditions: {
          resortwide: { numLiftsOpen: 0, numLiftsTotal: 25, numTrailsOpen: 0, numTrailsTotal: 126 },
          resortLocations: { location: [{ name: 'Summit West', snow24Hours: { inches: '10' }, base: { inches: '24' } }] },
        },
        comments: { comment: [{ text: `<p><b>Dec 19</b> Opening tomorrow at Summit West! ${snoqLong}</p>` }, { text: '<p><b>Dec 18</b> Earlier update.</p>' }] },
        facilities: {
          areas: {
            area: [
              {
                name: 'Summit West',
                lifts: { lift: [{ name: 'Pacific Crest', status: 'Closed' }] },
                trails: { trail: [{ name: 'Wildside', status: 'Closed', difficulty: 'advanced' }] },
              },
              { name: 'Terrain Parks', lifts: null, trails: null },
            ],
          },
        },
      });
      assertEqual(snoq.snow24In, 10);
      assert(snoq.dailyReport.text.endsWith('Stay tuned and keep thinking snow!'), 'Snoqualmie latest report must NEVER truncate mid-word');
      assertEqual(snoq.dailyReport.olderEntries.length, 1, 'Earlier Snoqualmie entries preserved separately');

      const stevensPosts = parseStevensBlogPosts([
        { title: { rendered: 'Winter Update: Dec. 18, 2026' }, date_gmt: '2026-12-18T23:54:18', link: 'https://blog.stevenspass.com/winter-update-dec-18-2026/', content: { rendered: '<p>Hi Everyone &ndash; 7th Heaven opened&hellip; See you on the slopes!</p>' } },
      ]);
      assertEqual(stevensPosts.length, 1);
      assert(stevensPosts[0].text.includes('–') && stevensPosts[0].text.includes('…'), 'HTML entities decoded cleanly');
      assert(stevensPosts[0].text.endsWith('See you on the slopes!'), 'Stevens blog post preserved untruncated');
      assertEqual(decodeHtmlEntities('Think snow&hellip;'), 'Think snow…');

      const embeds = parseSnoqualmieCamEmbeds(
        '<iframe src="https://camstreamer.com/embed/ABC123?rel=0" title="Silver Fir Base"></iframe>'
      );
      assertEqual(embeds.length, 1);
      assertEqual(embeds[0].title, 'Snoqualmie · Silver Fir Base');

      const stev = parseStevensOnTheSnow(
        '\\"openFlag\\":1,\\"lifts\\":{\\"open\\":8,\\"total\\":14,\\"details\\":null},\\"runs\\":{\\"open\\":27,\\"openPercent\\":47,\\"total\\":57,\\"details\\":null},\\"snow\\":{\\"base\\":null,\\"middle\\":172.72,\\"summit\\":null,\\"last24\\":58.42,\\"last48\\":76.2,\\"last72\\":88.9}',
        'https://ots-webcams.s3.amazonaws.com/427/24794/2026-12-19_1933/xl.jpg'
      );
      assertEqual(stev.resort.liftsOpen, 8);
      assertEqual(stev.resort.snow24In, 23);
      assertEqual(stev.cams.length, 1);

      const kongs = parseKongsbergersGrooming(`
        <h2>Trail Grooming Status (as of Saturday, Dec 19)</h2>
        <table><tr><td>The Road</td><td>Groomed</td></tr><tr><td>Trollhaugen Trails</td><td>Rolled</td></tr></table>
        <h2>Trail Groomer Reports</h2>
        <span class="timestamp">Saturday, Dec 19, 2026 4:36 am PST</span>
        We have received wet heavy snow. No grooming this morning.
      `);
      assertEqual(kongs.cabinCreekTrails.find((t) => t.name === 'The Road')?.status, 'Groomed');
      assertEqual(kongs.erlingStordahlTrails.find((t) => t.name === 'Trollhaugen Trails')?.status, 'Rolled');
      assertEqual(kongs.reports.length, 1);
      assertEqual(kongs.reports[0].timestampIso, '2026-12-19T12:36:00.000Z');

      const passes = parseWsdotPassReports({
        features: [
          { attributes: { PassName: 'Stevens Pass US 2', Elevation: 4061, Weather: 'Snowing.', RoadCondition: 'Compact snow', PublicMessage1: 'Chains required except AWD' } },
        ],
      });
      assertEqual(passes.stevens.elevationFt, 4061);

      const ws = parseWsdotCamsAndWeather(
        {
          features: [
            { attributes: { OBJECTID: 1, CameraTitle: 'I-90 at MP 52: Snoqualmie Summit', ImageURL: 'https://images.wsdot.wa.gov/sc/090VC05200.jpg' }, geometry: { x: -121.4, y: 47.4 } },
            { attributes: { OBJECTID: 2, CameraTitle: 'Easton Airport', ImageURL: 'https://images.wsdot.wa.gov/airports/EastonW.jpg' }, geometry: { x: -121.18, y: 47.25 } },
            { attributes: { OBJECTID: 3, CameraTitle: 'US 2 at MP 64.6: East Stevens Pass Summit', ImageURL: 'https://images.wsdot.wa.gov/nc/002vc06458.jpg' }, geometry: { x: -121.08, y: 47.74 } },
            { attributes: { OBJECTID: 4, CameraTitle: 'I-90 At MP 62.97 Stampede Pass Exit 62', ImageURL: 'https://images.wsdot.wa.gov/SC/090vc06297.jpg' }, geometry: { x: -121.3, y: 47.3 } },
          ],
        },
        { features: [{ attributes: { OBJECTID: 2, WeatherStationDescription: 'Stampede Pass', TemperatureFarhenheit: '27', WindSpeed: '6' } }] }
      );
      assertEqual(ws.cams.length, 3, 'excludes dead Easton Airport placeholder while keeping live US-2 + I-90 cams');
      assertEqual(ws.cams.some((c) => /Easton/i.test(c.title)), false, 'Easton Airport must be excluded');
      assertEqual(ws.cams.some((c) => c.corridor === 'US-2'), true, 'US-2 East Stevens Pass Summit included');
      assertEqual(ws.weatherStations[0].tempF, 27, 'handles WSDOT TemperatureFarhenheit typo');

      assertEqual(isAllowedCamUrl('https://images.wsdot.wa.gov/sc/090VC05200.jpg'), true);
      assertEqual(isAllowedCamUrl('https://evil.example.com/ssrf.jpg'), false);
      assertEqual(isAllowedCamUrl('http://images.wsdot.wa.gov/insecure.jpg'), false);
      assertEqual(sniffImageContentType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg', 'sniffs JPEG magic bytes');
      assertEqual(sniffImageContentType(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), 'image/png', 'sniffs PNG magic bytes');
      assertEqual(sniffImageContentType(new Uint8Array([0x3c, 0x68, 0x74, 0x6d])), null, 'rejects HTML payload');

      // Verify Open-Meteo freezing_level_height does not double-convert ft -> ft
      const fcFt = parseOpenMeteoForecast({
        hourly_units: { freezing_level_height_gfs_hrrr: 'ft' },
        hourly: {
          time: ['2026-12-19T12:00'],
          snowfall_gfs_hrrr: [0.5],
          rain_gfs_hrrr: [0],
          temperature_2m_gfs_hrrr: [28],
          freezing_level_height_gfs_hrrr: [3248],
          wind_speed_10m_gfs_hrrr: [12],
          wind_gusts_10m_gfs_hrrr: [22],
        },
      }, 'snoqualmie');
      assertEqual(fcFt.hours[0].freezingLevelFt, 3248, 'freezing level already in ft must not multiply by 3.28');
      assertEqual(fcFt.daily[0].avgWindMph, 12, 'daily forecast includes avgWindMph alongside maxWindGustMph');
      assertEqual(fcFt.daily[0].maxWindGustMph, 22, 'daily forecast preserves maxWindGustMph');
      const fcM = parseOpenMeteoForecast({
        hourly_units: { freezing_level_height_gfs_hrrr: 'm' },
        hourly: {
          time: ['2026-12-19T12:00'],
          snowfall_gfs_hrrr: [0.5],
          rain_gfs_hrrr: [0],
          temperature_2m_gfs_hrrr: [28],
          freezing_level_height_gfs_hrrr: [1000],
          wind_speed_10m_gfs_hrrr: [12],
          wind_gusts_10m_gfs_hrrr: [22],
        },
      }, 'stevens');
      assertEqual(fcM.hours[0].freezingLevelFt, 3281, 'freezing level in m converts to ft');
    },
  },
  {
    // Verify multi-model per-model 24h caching (no overwriting), per-model 2-hour cooldown, default selector, daily cap, and kill switch.
    name: 'intel store enforces per-model 24h cache isolation, per-model 2h cooldown, default selector, daily cap, and kill switch',
    async fn() {
      const t0 = Date.parse('2026-12-19T16:00:00Z');
      const checkLlama = validateAndSanitizeBriefing({
        generatedAt: new Date(t0 + 60_000).toISOString(),
        modelKey: 'llama-3.3-70b',
        model: 'Llama 3.3 70B (Cloudflare Workers AI)',
        headline: '<b>Storm</b> alert from Llama',
        redditIssues: [{ spotId: 'stevens', severity: 'high', title: '<script>x</script>Lot A full', summary: 'Filled early', url: 'javascript:alert(1)' }],
      });
      assertEqual(checkLlama.ok, true);
      assertEqual(checkLlama.briefing.headline, 'Storm alert from Llama', 'strips HTML tags');
      assertEqual(checkLlama.briefing.redditIssues[0].url, null, 'rejects non-http(s) URLs');

      // Verify expanded (~30% higher) character caps preserve longer prose and cleanly cap overflow without mid-word slices
      const longHeadline = 'Stevens Pass received 14 inches overnight with cold snow across mid-mountain and Snoqualmie Summit West opens today. '.repeat(2).trim();
      const longSanity = 'Monday weekday looks best for Stevens Pass Select Pass with full daytime access and lighter crowds than Sunday. '.repeat(7).trim();
      const longSummary = 'Riders report deep snow on Skyline and Tye Mill with steady winds near the ridge and parking reservations enforced before 10 AM on weekends. Keep an eye on WSDOT chain advisories along US-2 before heading out from Kirkland for an afternoon or Monday session.';
      const longTakeaway = 'Morning operations report 14 inches of new snow, mid-mountain base at 52 inches, and avalanche mitigation underway on backside bowls. Single-black terrain on Skyline is open while upper ridge lifts remain on wind hold until gusts ease later this morning. Parking reservations are required before 10 AM on peak weekends.';
      const longCheck = validateAndSanitizeBriefing({
        generatedAt: new Date(t0 + 90_000).toISOString(),
        modelKey: 'gemini-neon',
        model: 'Gemini Neon (XHigh)',
        headline: longHeadline,
        tripSanityCheck: longSanity,
        redditIssues: [{ spotId: 'stevens', severity: 'medium', title: 'r/stevenspass: Skyline deep snow and weekend reservation reminders', summary: longSummary, subreddit: 'r/stevenspass', postedAgo: '2h ago', url: 'https://www.reddit.com/r/stevenspass/comments/abc/test/' }],
        resortBlogs: [{ spotId: 'stevens', headline: 'Stevens Pass Morning Report: 14 inches overnight with backside mitigation', takeaway: longTakeaway, url: 'https://blog.stevenspass.com/' }],
        xcVerdicts: [{ area: 'Cabin Creek & Erling Stordahl (Crystal Springs)', verdict: 'Caution · Classic Only (Wet/Rolled)', summary: longSummary, url: 'https://www.kongsbergers.org/GroomingReport.html' }],
      });
      assertEqual(longCheck.briefing.headline, longHeadline, 'headline <= 320 preserved untruncated');
      assertEqual(longCheck.briefing.tripSanityCheck, longSanity, 'tripSanityCheck <= 900 preserved untruncated');
      assertEqual(longCheck.briefing.redditIssues[0].summary, longSummary, 'redditIssues[].summary <= 340 preserved untruncated');
      assertEqual(longCheck.briefing.resortBlogs[0].takeaway, longTakeaway, 'resortBlogs[].takeaway <= 470 preserved untruncated');
      assertEqual(longCheck.briefing.xcVerdicts[0].summary, longSummary, 'xcVerdicts[].summary <= 340 preserved untruncated');

      const overflowCheck = validateAndSanitizeBriefing({
        generatedAt: new Date(t0 + 95_000).toISOString(),
        modelKey: 'gemini-neon',
        headline: 'First sentence stays intact here. ' + 'word '.repeat(90),
      });
      assert(overflowCheck.briefing.headline.length <= BRIEFING_CHAR_LIMITS.headline, 'overflow capped to <= headline limit');
      assert(!overflowCheck.briefing.headline.endsWith('wor'), 'overflow never slices mid-word');

      const checkHelium = validateAndSanitizeBriefing({
        generatedAt: new Date(t0 + 120_000).toISOString(),
        modelKey: 'gemini-helium',
        model: 'Gemini Helium (Antigravity)',
        headline: 'Helium deep dive verdict',
      });

      const kv = makeMockKv();
      const env = { INTEL_KV: kv, INTEL_TRIGGER_ENABLED: 'true' };

      // 1) First trigger on llama-3.3-70b succeeds and saves
      const r1 = await recordTriggerRequest(env, 'llama-3.3-70b', t0);
      assertEqual(r1.ok, true, 'first llama trigger allowed');
      await saveUploadedBriefing(env, checkLlama.briefing, t0 + 60_000);

      // 2) Immediate second trigger on SAME model blocked by per-model 2h cooldown
      const r2 = await recordTriggerRequest(env, 'llama-3.3-70b', t0 + 10 * 60_000);
      assertEqual(r2.ok, false, 'within 2h cooldown for same model must be rejected');
      assertEqual(r2.code, 'cooldown');
      assertEqual(r2.summary.rateLimitedCount, 1, 'rateLimitedCount increments immediately in response');

      // 3) Immediate trigger on a DIFFERENT model (gpt-oss-120b) IS allowed right away!
      const rDiff = await recordTriggerRequest(env, 'gpt-oss-120b', t0 + 11 * 60_000);
      assertEqual(rDiff.ok, true, 'different model must not be blocked by llama cooldown');

      // 4) Saving Gemini Helium briefing must NOT overwrite Llama 3.3 briefing, and automatically takes display priority when fresh!
      await saveUploadedBriefing(env, checkHelium.briefing, t0 + 120_000);
      const stateBoth = await readIntelState(env, t0 + 15 * 60_000);
      assertEqual(stateBoth.defaultModel, 'gpt-oss-120b', 'default serverless model is gpt-oss-120b');
      assertEqual(stateBoth.displayDefaultModel, 'gemini-helium', 'fresh helium takes auto-display priority');
      assertEqual(stateBoth.briefingsByModel['llama-3.3-70b']?.headline, 'Storm alert from Llama', 'llama preserved');
      assertEqual(stateBoth.briefingsByModel['gemini-helium']?.headline, 'Helium deep dive verdict', 'helium cached separately');

      // 4b) Saving Gemini Neon XHigh takes priority over Helium while preserving both!
      const checkNeon = validateAndSanitizeBriefing({
        generatedAt: new Date(t0 + 180_000).toISOString(),
        modelKey: 'gemini-neon',
        model: 'Gemini Neon (XHigh)',
        headline: 'Neon XHigh priority verdict',
      });
      await saveUploadedBriefing(env, checkNeon.briefing, t0 + 180_000);
      const stateWithNeon = await readIntelState(env, t0 + 20 * 60_000);
      assertEqual(stateWithNeon.displayDefaultModel, 'gemini-neon', 'fresh neon xhigh takes top auto-display priority');
      assertEqual(stateWithNeon.briefingsByModel['gemini-helium']?.headline, 'Helium deep dive verdict', 'helium still preserved');

      // 5) 24h cache expiry removes stale model briefings and falls back displayDefaultModel cleanly to serverless default
      const stateExpired = await readIntelState(env, t0 + MODEL_CACHE_TTL_MS + 600_000);
      assertEqual(Boolean(stateExpired.briefingsByModel['gemini-helium']), false, 'helium expires after 24h');
      assertEqual(Boolean(stateExpired.briefingsByModel['gemini-neon']), false, 'neon expires after 24h');
      assertEqual(stateExpired.displayDefaultModel, 'gpt-oss-120b', 'falls back to serverless default after 24h');

      // 6) Default model switching: allows schedulable serverless models, rejects Antigravity-only Helium for cron
      const setOk = await setDefaultModel(env, 'gemma-4-26b');
      assertEqual(setOk.ok, true, 'can switch default to gemma-4-26b');
      assertEqual(setOk.defaultModel, 'gemma-4-26b');
      const setHelium = await setDefaultModel(env, 'gemini-helium');
      assertEqual(setHelium.ok, false, 'helium cannot be set as Cloudflare Cron default');

      // 7) Triggering llama after 2h + 1m succeeds
      const r3 = await recordTriggerRequest(env, 'llama-3.3-70b', t0 + COOLDOWN_MS + 120_000);
      assertEqual(r3.ok, true, 'after 2h cooldown must succeed');

      // 8) Exhaust daily on-demand cap across models within the same Pacific day
      const models = ['llama-3.3-70b', 'gpt-oss-120b', 'gemma-4-26b', 'qwen3.8-27b'];
      let now = t0 + COOLDOWN_MS + 180_000;
      const capKv = makeMockKv();
      const capEnv = { INTEL_KV: capKv, INTEL_TRIGGER_ENABLED: 'true' };
      for (let i = 0; i < DAILY_ON_DEMAND_CAP; i++) {
        const mk = models[i % models.length];
        if (i > 0 && i % models.length === 0) now += COOLDOWN_MS + 60_000;
        const ok = await recordTriggerRequest(capEnv, mk, now);
        assertEqual(ok.ok, true, `run ${i + 1} (${mk}) within daily cap`);
        await saveUploadedBriefing(capEnv, { ...checkLlama.briefing, modelKey: mk, triggerType: 'on_demand', generatedAt: new Date(now + 10_000).toISOString() }, now + 10_000);
        now += 60_000;
      }
      const capped = await recordTriggerRequest(capEnv, 'llama-3.3-70b', now + COOLDOWN_MS + 60_000);
      assertEqual(capped.ok, false, 'exceeding daily cap rejected');
      assertEqual(capped.code, 'daily_cap');

      // 9) Kill switch blocks triggers immediately
      const paused = await recordTriggerRequest({ INTEL_KV: kv, INTEL_TRIGGER_ENABLED: 'false' }, 'llama-3.3-70b', now + 99999999);
      assertEqual(paused.code, 'disabled');

      // 10) Gemini Helium (XHigh) on-demand button queues cleanly with a strict 1-hour rate limit (and rejects duplicate pending triggers)
      const hKv = makeMockKv();
      const hEnv = { INTEL_KV: hKv, INTEL_TRIGGER_ENABLED: 'true' };
      const h1 = await recordTriggerRequest(hEnv, 'gemini-helium', t0);
      assertEqual(h1.ok, true, 'first helium trigger queues cleanly');
      assertEqual(h1.status, 202);
      assertEqual(h1.code, 'queued');
      // Duplicate click while still pending is rejected
      const hDup = await recordTriggerRequest(hEnv, 'gemini-helium', t0 + 30_000);
      assertEqual(hDup.ok, false);
      assertEqual(hDup.code, 'already_pending');
      // Complete the helium briefing upload (clears pending)
      await saveUploadedBriefing(hEnv, { ...checkHelium.briefing, generatedAt: new Date(t0 + 45_000).toISOString() }, t0 + 45_000);
      // 45 minutes later: still blocked by 1-hour cooldown
      const hCool = await recordTriggerRequest(hEnv, 'gemini-helium', t0 + 45 * 60_000);
      assertEqual(hCool.ok, false, 'within 1-hour cooldown helium must be rejected');
      assertEqual(hCool.code, 'cooldown');
      assert(hCool.message.includes('1-hour'), 'cooldown message states 1-hour limit');
      // 62 minutes later (> 1 hour, < 2 hours): allowed!
      const hOkAgain = await recordTriggerRequest(hEnv, 'gemini-helium', t0 + HELIUM_COOLDOWN_MS + 120_000);
      assertEqual(hOkAgain.ok, true, 'after 1-hour cooldown helium trigger succeeds again');
    },
  },
  {
    name: 'reddit-cache sanitizer enforces subreddit allowlist and drops spoofed URLs',
    async fn() {
      const res = sanitizeRedditCachePayload({
        via: 'arctic-shift',
        stevenspass: [
          { title: '<b>Lot A</b> full at 8:30', snippet: 'Park at Yodelin', createdUtc: 1797527121, url: 'https://www.reddit.com/r/stevenspass/comments/abc/lot_a/' },
          { title: 'Spoofed blog', snippet: 'Fake', createdUtc: 1797527121, url: 'https://blog.stevenspass.com/fake/' },
          { title: 'Wrong sub', snippet: 'Cross', createdUtc: 1797527121, url: 'https://www.reddit.com/r/skiing/comments/xyz/' },
        ],
        SummitAtSnoqualmie: [
          { title: 'Opening Day', snippet: 'Thin cover on West', createdUtc: 1797403520, url: 'https://www.reddit.com/r/SummitAtSnoqualmie/comments/def/opening/' },
        ],
      });
      assertEqual(res.ok, true);
      assertEqual(res.cache.stevenspass.length, 1, 'only valid r/stevenspass URL kept');
      assertEqual(res.cache.stevenspass[0].title, 'Lot A full at 8:30', 'strips HTML');
      assertEqual(res.cache.SummitAtSnoqualmie.length, 1, 'valid r/SummitAtSnoqualmie URL kept');
    },
  },
  {
    name: 'visualization helpers compute multi-model spread, rain-freeze crust states, and freeze-vs-terrain gauges',
    async fn() {
      // 1) Multi-model daily spread (min / median / max / confidence)
      const hrs = Array.from({ length: 24 }, (_, i) => ({
        dateKey: '2026-12-21',
        snowfallIn: 0.4,
        models: {
          gfs_hrrr: { snowfallIn: 0.5 },      // 12"
          ecmwf_ifs: { snowfallIn: 0.4 },     // 9.6"
          gfs_global: { snowfallIn: 0.2 },    // 4.8"
          gem_hrdps_continental: { snowfallIn: 0.45 }, // 10.8"
        },
      }));
      const sp = computeDailyModelSpread(hrs);
      assertEqual(sp['2026-12-21'].minSnowIn, 4.8, 'min model total');
      assertEqual(sp['2026-12-21'].maxSnowIn, 12, 'max model total');
      assertEqual(sp['2026-12-21'].confidence, 'Wide Spread', '7.2" spread flags Wide Spread');

      // 2) Rain -> Freeze crust cycle detector: exposed vs buried vs clean
      const t0 = Date.parse('2026-12-19T12:00:00Z');
      const exposedPts = [
        { ts: t0, rainIn: 0.12, snowfallIn: 0, tempF: 35, snowDepthIn: 30, windMph: 12, windGustMph: 20 },
        { ts: t0 + 3600_000, rainIn: 0.14, snowfallIn: 0, tempF: 34, snowDepthIn: 29.5, windMph: 15, windGustMph: 25 },
        { ts: t0 + 2 * 3600_000, rainIn: 0, snowfallIn: 0.2, tempF: 29, snowDepthIn: 29.5, windMph: 22, windGustMph: 38 },
        { ts: t0 + 3 * 3600_000, rainIn: 0, snowfallIn: 0.3, tempF: 26, snowDepthIn: 30, windMph: 14, windGustMph: 24 },
      ];
      const expRes = analyzeRainFreezeCycle(exposedPts, t0 + 4 * 3600_000, 48);
      assertEqual(expRes.state, 'exposed', 'rain + freeze + 0.5" snow -> exposed crust');
      assertEqual(expRes.buried, false);
      assert(expRes.freezeUpTs === t0 + 2 * 3600_000, 'detects exact freeze-up timestamp');

      const buriedPts = [
        ...exposedPts.slice(0, 2),
        { ts: t0 + 2 * 3600_000, rainIn: 0, snowfallIn: 2.0, tempF: 28, snowDepthIn: 31, windMph: 18, windGustMph: 28 },
        { ts: t0 + 3 * 3600_000, rainIn: 0, snowfallIn: 2.5, tempF: 25, snowDepthIn: 33.5, windMph: 12, windGustMph: 18 },
      ];
      const burRes = analyzeRainFreezeCycle(buriedPts, t0 + 4 * 3600_000, 48);
      assertEqual(burRes.state, 'buried', 'rain + freeze + 4.5" fresh snow -> buried crust');
      assertEqual(burRes.buried, true);

      const cleanPts = [
        { ts: t0, rainIn: 0, snowfallIn: 1.5, tempF: 24, snowDepthIn: 50, windMph: 10, windGustMph: 16 },
        { ts: t0 + 3600_000, rainIn: 0, snowfallIn: 1.5, tempF: 23, snowDepthIn: 52, windMph: 10, windGustMph: 18 },
      ];
      assertEqual(analyzeRainFreezeCycle(cleanPts, t0 + 2 * 3600_000, 48).state, 'clean', 'all-snow window is clean');

      // 3) Freeze vs terrain elevation callout (Option B + Option E mountain SVG)
      assertEqual(describeFreezeVsTerrain(2600, 4061).tier, 'cold', 'below base is cold/all-snow');
      assertEqual(describeFreezeVsTerrain(3180, 3000).tier, 'mix', 'near base is mix');
      assertEqual(describeFreezeVsTerrain(4800, 4061).tier, 'rain', 'well above base is rain');
      const snoqSvg = renderSnowStakeGaugeSvg({
        id: 'snoqualmie',
        name: 'Summit at Snoqualmie',
        type: 'resort',
        baseDepthIn: 42,
        snow48In: 9,
        snow24In: 9,
        snow12In: 7.5,
        baseElevFt: 3000,
        summitElevFt: 5400,
        freezingLevelFt: 3002,
      });
      assert(snoqSvg.includes('id="mtn-clip-snoqualmie"') && snoqSvg.includes('clip-path="url(#mtn-clip-snoqualmie)"'), 'unique mountain clipPath per resort');
      assert(snoqSvg.includes('Ski Area') && snoqSvg.includes('Base 3.0k') && snoqSvg.includes('Top 5.4k'), 'Option E Ski Area band and elevation labels');
      assert(snoqSvg.includes('stroke="var(--snow-24)"') && snoqSvg.includes('A 2.8,2.8 0 1 1'), 'renders vector snowflake and water droplet icons');
      const stevensSvg = renderSnowStakeGaugeSvg({
        id: 'stevens',
        name: 'Stevens Pass',
        type: 'resort',
        baseDepthIn: 71,
        snow48In: 4,
        snow24In: 4,
        snow12In: 4,
        baseElevFt: 4061,
        summitElevFt: 5845,
        freezingLevelFt: 2559,
      });
      assertEqual(stevensSvg.includes('id="mtn-clip-stevens"'), true, 'distinct clipPath id for Stevens');
    },
  },
  {
    // Verify extractCriticalOpsAlerts highlights power outages, early closures, blocked XC lots, pass closures,
    // and high-signal Reddit ops issues while filtering stale posts, resolved notices, and duplicate weather warnings.
    name: 'extractCriticalOpsAlerts surfaces active disruptions without stale or weather-only false positives',
    async fn() {
      const nowMs = Date.parse('2026-12-24T21:20:00Z');
      const alerts = extractCriticalOpsAlerts({
        nowMs,
        resorts: {
          snoqualmie: {
            dailyReport: {
              title: 'Summit at Snoqualmie Mountain Report',
              updatedIso: '2026-12-24T20:10:00Z',
              text:
                'Thursday, December 24, 2026\nNoon Update\nSummit West will remain closed today due to the power outage. Summit Central will close at 3 pm.\nFriday, December 18, 2026\nCountdown to winter!',
            },
          },
          stevens: {
            dailyReport: {
              // 3 days old AND resolved ("power is restored") -> must NOT trigger!
              title: 'Operations Update: Dec. 21, 2026',
              updatedIso: '2026-12-24T20:10:00Z',
              text: 'Hello Everyone! First off, power is restored and we are planning for normal operations tomorrow (12/22).',
            },
          },
        },
        grooming: {
          reports: [
            {
              timestampIso: '2026-12-24T18:03:00Z',
              text: 'UPDATE: tree has fallen bringing down the powerlines this morning blocking the plow from accessing the parking lots.',
            },
          ],
        },
        drive: {
          passes: {
            snoqualmie: { roadCondition: 'Compact snow and ice', eastbound: 'Chains required except AWD', westbound: 'Chains required except AWD' },
            stevens: { roadCondition: 'Compact snow and ice', eastbound: 'Chains required except AWD', westbound: 'Chains required except AWD' },
          },
        },
        intelBriefing: {
          generatedAt: '2026-12-24T19:09:19Z',
          redditIssues: [
            {
              spotId: 'stevens',
              severity: 'high',
              title: 'r/stevenspass: Another power outage reported',
              summary: 'A morning post reports another power outage at Stevens Pass. Verify official lift status.',
              subreddit: 'r/stevenspass',
              postedAgo: '4h ago',
            },
            {
              spotId: 'stevens',
              severity: 'medium',
              title: 'r/stevenspass: Dec 25 parking sold out',
              summary: 'Christmas Day (Dec 25) parking passes are sold out.',
              subreddit: 'r/stevenspass',
              postedAgo: '1d ago',
            },
            {
              // Duplicate NWS Winter Storm Warning with no ops disruption -> must be filtered out!
              spotId: 'snoqualmie',
              severity: 'high',
              title: 'r/SummitAtSnoqualmie: Winter Storm Warning through Dec 25',
              summary: 'Posts highlight a Winter Storm Warning with 35 to 56 inches of snow.',
              subreddit: 'r/SummitAtSnoqualmie',
              postedAgo: '1d ago',
            },
          ],
        },
      });

      assert(alerts.some((a) => a.spotId === 'snoqualmie' && a.source === 'Official Report' && /3 pm/i.test(a.text) && /power/i.test(a.label)), 'surfaces Snoqualmie official power outage + 3 pm close');
      assert(alerts.some((a) => a.spotId === 'xc' && a.source === 'Kongsbergers' && /powerlines/i.test(a.text)), 'surfaces Kongsbergers downed powerlines blocking plow');
      assert(alerts.some((a) => a.spotId === 'stevens' && a.topic === 'power' && /r\/stevenspass/.test(a.source)), 'surfaces Stevens fresh Reddit power outage');
      assert(alerts.some((a) => a.spotId === 'stevens' && a.topic === 'parking'), 'surfaces Stevens parking sold out');
      assert(!alerts.some((a) => a.spotId === 'stevens' && a.source === 'Official Report'), 'ignores stale Dec 21 Stevens resolved power post');
      assert(!alerts.some((a) => /Winter Storm Warning/i.test(a.text)), 'filters plain NWS weather warning duplicate');

      // Active highway closure triggers top priority Pass Closed alert
      const closedAlerts = extractCriticalOpsAlerts({
        nowMs,
        drive: { passes: { stevens: { roadCondition: 'Closed due to avalanche control', eastbound: 'Closed', westbound: 'Closed' } } },
      });
      assertEqual(closedAlerts.length, 1, 'surfaces highway pass closure');
      assertEqual(closedAlerts[0].topic, 'pass_closed');

      // Normal clear day with resolved/normal reports -> empty array (banner stays hidden)
      const quietAlerts = extractCriticalOpsAlerts({
        nowMs,
        resorts: {
          snoqualmie: { dailyReport: { updatedIso: '2026-12-24T17:00:00Z', text: 'Thursday, December 24, 2026\nGreat groomed corduroy across all lifts today!' } },
        },
      });
      assertEqual(quietAlerts.length, 0, 'normal day emits zero critical ops alerts');
    },
  },
  {
    // Verify upcoming rain intensity classification, sky cover icons (sunny/partly-cloudy/cloudy),
    // Open-Meteo cloud_cover parsing, and next-24h hourly snow/rain/mix breakdown.
    name: 'rain outlook, sky cover classifier, and 24h hourly breakdown handle snow, mix, rain, and clear skies',
    async fn() {
      // 1) Sky condition classifier
      assertEqual(classifySkyCondition({ cloudCoverPct: 12, snowfallIn: 0, rainIn: 0 }).state, 'sunny', '<30% cloud -> sunny');
      assertEqual(classifySkyCondition({ cloudCoverPct: 50, snowfallIn: 0, rainIn: 0 }).state, 'partly-cloudy', '30-70% cloud -> partly-cloudy');
      assertEqual(classifySkyCondition({ cloudCoverPct: 88, snowfallIn: 0, rainIn: 0 }).state, 'cloudy', '>70% cloud -> cloudy');
      assertEqual(classifySkyCondition({ cloudCoverPct: 80, snowfallIn: 0.4, rainIn: 0 }).state, 'cloudy', 'active snow -> cloudy');

      // 2) Rain intensity tiers (none / light / moderate / heavy)
      const t0 = Date.parse('2026-12-25T20:00:00Z');
      const mkHrs = (rainFn, snowFn = () => 0, tempFn = () => 36) =>
        Array.from({ length: 24 }, (_, i) => ({
          timeIso: new Date(t0 + i * 3600_000).toISOString(),
          dateKey: '2026-12-25',
          rainIn: rainFn(i),
          snowfallIn: snowFn(i),
          tempF: tempFn(i),
          cloudCoverPct: i < 6 ? 15 : i < 12 ? 50 : 92,
        }));

      const drySummary = summarizeUpcomingRain(mkHrs(() => 0, () => 0.3, () => 26), t0, 24);
      assertEqual(drySummary.willRain, false, 'all-snow 24h -> willRain false');
      assertEqual(drySummary.intensity, 'none');

      const lightSummary = summarizeUpcomingRain(mkHrs((i) => (i === 4 || i === 5 ? 0.05 : 0)), t0, 24);
      assertEqual(lightSummary.willRain, true, 'light rain detected');
      assertEqual(lightSummary.intensity, 'light');
      assertEqual(lightSummary.rainingNow, false, 'rain starts later');

      const modSummary = summarizeUpcomingRain(mkHrs((i) => (i < 4 ? 0.14 : 0)), t0, 24);
      assertEqual(modSummary.intensity, 'moderate', '0.14"/hr -> moderate');
      assertEqual(modSummary.rainingNow, true, 'raining now detected');

      const heavySummary = summarizeUpcomingRain(mkHrs((i) => (i === 2 ? 0.34 : 0.05)), t0, 24);
      assertEqual(heavySummary.intensity, 'heavy', '0.34"/hr -> heavy');
      assertEqual(heavySummary.severity, 'red');

      // 3) Next 24h hourly breakdown with snow + mix + rain + sky states
      const mixedHrs = mkHrs(
        (i) => (i >= 18 ? 0.12 : i >= 14 ? 0.05 : 0),
        (i) => (i < 16 ? 0.4 : 0),
        (i) => (i >= 18 ? 37 : i >= 14 ? 33 : 27)
      );
      const b24 = buildNext24hBreakdown(mixedHrs, t0);
      assertEqual(b24.items.length, 24, 'returns 24 hourly rows');
      assert(b24.snowHours > 0 && b24.mixHours > 0 && b24.rainHours > 0, 'detects snow, mix, and rain hours');
      assertEqual(b24.mixSummary, 'Snow & Rain Mix');
      assertEqual(b24.minTempF, 27, 'tracks 24h min expected temp');
      assertEqual(b24.maxTempF, 37, 'tracks 24h max expected temp');
      assert(b24.avgTempF != null && b24.avgTempF > 27 && b24.avgTempF < 37, 'computes 24h expected average temp');

      // 4) Open-Meteo parser extracts hourly cloudCoverPct & daily avgCloudCoverPct
      const omParsed = parseOpenMeteoForecast(
        {
          hourly_units: { freezing_level_height_gfs_hrrr: 'm' },
          hourly: {
            time: ['2026-12-25T10:00', '2026-12-25T11:00'],
            snowfall_gfs_hrrr: [0, 0.2],
            rain_gfs_hrrr: [0, 0],
            precipitation_gfs_hrrr: [0, 0.02],
            temperature_2m_gfs_hrrr: [26, 27],
            freezing_level_height_gfs_hrrr: [800, 820],
            wind_speed_10m_gfs_hrrr: [10, 12],
            wind_gusts_10m_gfs_hrrr: [18, 22],
            cloud_cover_gfs_hrrr: [20, 80],
            weather_code_gfs_hrrr: [1, 71],
          },
        },
        'snoqualmie'
      );
      assertEqual(omParsed.hours[0].cloudCoverPct, 20, 'parses hourly cloudCoverPct');
      assertEqual(omParsed.hours[1].weatherCode, 71, 'parses hourly weatherCode');
      assertEqual(omParsed.daily[0].avgCloudCoverPct, 50, 'computes daily avgCloudCoverPct');

      // 5) Quick Links directory preserves all 13 original source links with descriptive labels
      const allQuickLinks = QUICK_LINK_GROUPS.flatMap((g) => g.links);
      assertEqual(allQuickLinks.length, 13, 'includes all 13 original user links');
      for (const lk of allQuickLinks) {
        assert(lk.label && lk.label.length >= 6, `label present for ${lk.url}`);
        assert(lk.info && lk.info.length >= 12, `descriptive info present for ${lk.label}`);
        assert(/^https:\/\//.test(lk.url), `valid https URL for ${lk.label}`);
      }
    },
  },
  {
    // Verify WSDOT TravelTimes parsing/blending (both public and REST schemas) plus Google Maps Routes API v2 decoding.
    name: 'drive parsers blend WSDOT I-90 sensors with TomTom and decode Google Routes API v2 responses',
    async fn() {
      // 1) WSDOT public GetTravelTimeInfo schema
      const wsPub = parseWsdotTravelTimes([
        { travelTimeID: 114, route: 'North Bend to Ellensburg (EB)', distance: 74.9, averageTime: 73, currentTime: 116, laneStatus: 'Open', timeUpdated: '2026-12-21T19:22:00Z' },
        { travelTimeID: 115, route: 'Ellensburg to North Bend (WB)', distance: 78.56, averageTime: 73, currentTime: 114, laneStatus: 'Open', timeUpdated: '2026-12-21T19:22:00Z' },
        { travelTimeID: 5, route: 'Bellevue to Issaquah', distance: 9.28, averageTime: 9, currentTime: 9, laneStatus: 'Open', timeUpdated: '2026-12-21T19:25:00Z' },
      ]);
      assertEqual(wsPub.i90PassEb.currentMin, 116);
      assertEqual(wsPub.i90PassEb.delayMin, 43);
      assertEqual(wsPub.i90PassWb.delayMin, 41);

      // 2) WSDOT REST GetTravelTimesAsJson schema (/Date(...)/ timestamps)
      const wsRest = parseWsdotTravelTimes([
        { TravelTimeID: 114, Name: 'North Bend to Ellensburg (EB)', Distance: 74.9, AverageTime: 73, CurrentTime: 103, TimeUpdated: '/Date(1797880920000-0800)/' },
      ]);
      assertEqual(wsRest.i90PassEb.delayMin, 30);
      assert(wsRest.i90PassEb.updatedIso.endsWith('Z'), 'parses WSDOT .NET /Date()/ timestamp');

      // 3) Blend raises sparse TomTom ETA on I-90 storm (+43m pass -> +22m Snoqualmie share)
      const snoqDest = { id: 'snoqualmie', corridor: 'I-90', baseMin: 48, passShare: 0.5 };
      const ttSnoq = { spotId: 'snoqualmie', corridor: 'I-90', durationMin: 52, historicDurationMin: 49, trafficDelayMin: 3, provider: 'tomtom', source: 'TomTom Live Traffic', isLiveTraffic: true };
      const blended = applyWsdotCorridorBlend(ttSnoq, snoqDest, wsPub);
      assertEqual(blended.wsdotBlended, true, 'blends when WSDOT pass delay exceeds TomTom');
      assertEqual(blended.trafficDelayMin, 22, '50% of 43m I-90 pass delay = 22m');
      assertEqual(blended.durationMin, 71, '49m historic + 22m WSDOT pass delay = 71m');
      assertEqual(blended.source, 'TomTom + WSDOT I-90 Sensors');

      // 4) Clear day WSDOT sensors leave TomTom untouched; Google Maps provider untouched; US-2 untouched
      const wsClear = parseWsdotTravelTimes([
        { travelTimeID: 114, route: 'North Bend to Ellensburg (EB)', averageTime: 73, currentTime: 75, laneStatus: 'Open' },
      ]);
      const clearRes = applyWsdotCorridorBlend(ttSnoq, snoqDest, wsClear);
      assertEqual(clearRes.durationMin, 52, 'minor <=4m WSDOT jitter does not alter TomTom');
      assertEqual(clearRes.wsdotBlended, false);

      const gRoute = { ...ttSnoq, provider: 'google', source: 'Google Maps Live Traffic' };
      assertEqual(applyWsdotCorridorBlend(gRoute, snoqDest, wsPub).durationMin, 52, 'Google route is never overwritten by WSDOT blend');

      const stDest = { id: 'stevens', corridor: 'US-2', baseMin: 80, passShare: 0 };
      const ttSt = { ...ttSnoq, spotId: 'stevens', corridor: 'US-2', durationMin: 85 };
      assertEqual(applyWsdotCorridorBlend(ttSt, stDest, wsPub).durationMin, 85, 'US-2 Stevens unaffected by I-90 sensors');

      // 5) Google Maps Routes API v2 response parsing & polyline decoding
      const poly = decodeGooglePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
      assertEqual(poly.length, 3, 'decodes standard Google encoded polyline');
      assert(Math.abs(poly[0][1] - 38.5) < 0.01 && Math.abs(poly[0][0] - -120.2) < 0.01, 'first decoded point matches [lon, lat]');

      const parsedG = parseGoogleComputeRoutes(
        { routes: [{ duration: '4620s', staticDuration: '2880s', distanceMeters: 82560, polyline: { encodedPolyline: '_p~iF~ps|U_ulLnnqC' } }] },
        { id: 'snoqualmie', name: 'Summit at Snoqualmie', corridor: 'I-90', lat: 47.4204, lon: -121.4138, baseMin: 48, baseMi: 51 },
        'https://www.google.com/maps/dir/?api=1'
      );
      assertEqual(parsedG.durationMin, 77, '4620s -> 77m');

      // 6) I-90 corridor derivation (Hyak & Crystal Springs derived from Snoqualmie + Cabin Creek to cut API calls by 40%)
      const gSnoq = {
        spotId: 'snoqualmie',
        durationMin: 83,
        historicDurationMin: 53,
        distanceMi: 50.8,
        provider: 'google',
        source: 'Google Maps Live Traffic',
        isLiveTraffic: true,
        coords: [[-122.196, 47.675], [-121.414, 47.420]],
      };
      const gCabin = {
        spotId: 'cabin_creek',
        durationMin: 102,
        historicDurationMin: 62,
        distanceMi: 62.0,
        provider: 'google',
        source: 'Google Maps Live Traffic',
        isLiveTraffic: true,
        coords: [[-122.196, 47.675], [-121.414, 47.420], [-121.391, 47.392], [-121.319, 47.307], [-121.289, 47.297]],
      };
      const dHyak = deriveI90CorridorRoute(
        { id: 'hyak', name: 'Hyak Sno-Park', corridor: 'I-90', lat: 47.3924, lon: -121.391, baseMin: 50, baseMi: 53.3, corridorFraction: 0.223 },
        gSnoq,
        gCabin,
        'https://www.google.com/maps/dir/?api=1'
      );
      assertEqual(dHyak.durationMin, 87, 'Hyak interpolated between Snoq 83m and Cabin 102m -> 87m');
      assertEqual(dHyak.historicDurationMin, 55, 'Hyak historic baseline -> 55m');
      assertEqual(dHyak.trafficDelayMin, 32, 'Hyak delay -> +32m');
      assertEqual(dHyak.derivedFromCorridor, true, 'marked derivedFromCorridor');
      assertEqual(dHyak.coords.length, 3, 'Hyak polyline sliced from Cabin Creek corridor');

      const dCrystal = deriveI90CorridorRoute(
        { id: 'crystal_springs', name: 'Crystal Springs', corridor: 'I-90', lat: 47.3073, lon: -121.3186, baseMin: 57, baseMi: 61.6, corridorFraction: 0.98 },
        gSnoq,
        gCabin,
        'https://www.google.com/maps/dir/?api=1'
      );
      assertEqual(dCrystal.durationMin, 102, 'Crystal Springs matches adjacent Cabin Creek corridor -> 102m');
      assertEqual(dCrystal.coords.length, 4, 'Crystal Springs polyline sliced from Cabin Creek corridor');

      // 7) 15-minute global Cloudflare KV cache deduplicates calls across PoPs and refreshes after expiry
      assertEqual(DRIVE_GOOGLE_TTL_SEC, 900, 'Google Routes KV TTL is 15 minutes (900s)');
      const kvMap = new Map();
      const mockKv = {
        async get(k, type) {
          const raw = kvMap.get(k);
          if (!raw) return null;
          return type === 'json' ? JSON.parse(raw) : raw;
        },
        async put(k, v) {
          kvMap.set(k, v);
        },
      };
      let producerCalls = 0;
      const baseMs = Date.parse('2026-12-24T20:00:00Z');
      const r1 = await getOrFillDriveKvCache(mockKv, 'drive:test', 900, baseMs, async () => {
        producerCalls++;
        return { trafficProvider: 'Google Maps Live Traffic', cacheTtlSeconds: 900, seq: producerCalls };
      });
      assertEqual(r1.hit, false, 'first call misses KV');
      assertEqual(producerCalls, 1, 'producer invoked once on miss');
      const r2 = await getOrFillDriveKvCache(mockKv, 'drive:test', 900, baseMs + 600_000, async () => {
        producerCalls++;
        return { seq: producerCalls };
      });
      assertEqual(r2.hit, true, 'call at +10m hits shared KV cache');
      assertEqual(producerCalls, 1, 'producer NOT re-invoked during 15m TTL');
      assertEqual(r2.remainingSec, 300, 'remaining TTL is 300s at +10m');
      const r3 = await getOrFillDriveKvCache(mockKv, 'drive:test', 900, baseMs + 901_000, async () => {
        producerCalls++;
        return { trafficProvider: 'Google Maps Live Traffic', cacheTtlSeconds: 900, seq: producerCalls };
      });
      assertEqual(r3.hit, false, 'call after 15m refreshes KV cache');
      assertEqual(producerCalls, 2, 'producer re-invoked after 15m expiry');
      assertEqual(parsedG.historicDurationMin, 48, '2880s -> 48m');
      assertEqual(parsedG.trafficDelayMin, 29, '77 - 48 = +29m delay');
      assertEqual(parsedG.provider, 'google');
    },
  },
  {
    // Verify daily resort closing time extraction handles day-only, night-skiing, holiday exceptions, blog overrides, and closed states.
    name: 'resort closing time parsers respect open/closed state, night skiing schedules, and holiday exceptions',
    async fn() {
      assertEqual(formatCloseTimeLabel('16:00'), '4 PM');
      assertEqual(formatCloseTimeLabel('21:30'), '9:30 PM');
      assertEqual(formatCloseTimeLabel('22:00'), '10 PM');
      assertEqual(formatCloseTimeLabel('15:30'), '3:30 PM');
      assertEqual(formatCloseTimeLabel(''), null);

      // Snoqualmie calendar payload: tubingPark (open till 9 PM) must NEVER bleed into alpine ski closing time!
      const snoqHoursPayload = [
        {
          name: 'tubingPark',
          data: [{ date: '2026-12-21T00:00:00', data: { status: 'OPEN', openTime: '09:00', closeTime: '21:00', periodOfDay: 'NIGHT & DAY' } }],
        },
        {
          name: 'summitWest',
          data: [
            { date: '2026-12-21T00:00:00', data: { status: 'ON-HOLD', openTime: '', closeTime: '', periodOfDay: '' } },
            { date: '2026-12-22T00:00:00', data: { status: 'OPEN', openTime: '09:00', closeTime: '16:00', periodOfDay: 'DAY' } },
            { date: '2026-12-26T00:00:00', data: { status: 'OPEN', openTime: '09:00', closeTime: '21:00', periodOfDay: 'NIGHT & DAY' } },
          ],
        },
        {
          name: 'summitCentral',
          data: [
            { date: '2026-12-26T00:00:00', data: { status: 'OPEN', openTime: '09:00', closeTime: '16:00', periodOfDay: 'DAY' } },
            { date: '2026-12-28T00:00:00', data: { status: 'OPEN', openTime: '09:00', closeTime: '21:30', periodOfDay: 'NIGHT & DAY' } },
          ],
        },
      ];
      assertEqual(parseSnoqualmieHoursForDate(snoqHoursPayload, '2026-12-21').closesAt, null, 'on-hold ski area ignores tubing park hours');
      assertEqual(parseSnoqualmieHoursForDate(snoqHoursPayload, '2026-12-22').closesAt, '4 PM', 'day-only date closes at 4 PM');
      assertEqual(parseSnoqualmieHoursForDate(snoqHoursPayload, '2026-12-22').nightOpsToday, false);
      const satSnoq = parseSnoqualmieHoursForDate(snoqHoursPayload, '2026-12-26');
      assertEqual(satSnoq.closesAt, '9 PM', 'takes latest open alpine area closing time');
      assertEqual(satSnoq.nightOpsToday, true);
      assertEqual(parseSnoqualmieHoursForDate(snoqHoursPayload, '2026-12-28').closesAt, '9:30 PM');

      // Stevens Pass official 2026/27 schedule + blog override
      assertEqual(resolveStevensClosingTime('2026-12-21').closesAt, '4 PM', 'Monday has no night skiing -> 4 PM');
      assertEqual(resolveStevensClosingTime('2026-12-22').closesAt, '4 PM', 'Tuesday has no night skiing -> 4 PM');
      assertEqual(resolveStevensClosingTime('2026-12-23').closesAt, '10 PM', 'Wednesday night skiing -> 10 PM');
      assertEqual(resolveStevensClosingTime('2026-12-24').closesAt, '4 PM', 'Christmas Eve Dec 24 no night skiing -> 4 PM');
      assertEqual(resolveStevensClosingTime('2026-12-26').closesAt, '10 PM', 'Saturday night skiing -> 10 PM');
      assertEqual(resolveStevensClosingTime('2027-03-21').closesAt, '4 PM', 'Sunday after Mar 14 night-ops season -> 4 PM');

      // Same-day blog cancellation overrides scheduled night skiing
      const cancelledBlog = [{ dateIso: '2026-12-26T16:00:00Z', title: 'Storm Update', text: 'Due to high winds there will be no night skiing tonight.' }];
      assertEqual(resolveStevensClosingTime('2026-12-26', cancelledBlog).closesAt, '4 PM', 'fresh blog cancellation drops 10 PM -> 4 PM');
      // Old blog post (>36h earlier) must NOT cancel a later night
      const oldBlog = [{ dateIso: '2026-12-20T16:00:00Z', title: 'Old Update', text: 'No night skiing tonight.' }];
      assertEqual(resolveStevensClosingTime('2026-12-26', oldBlog).closesAt, '10 PM', 'stale blog post does not cancel future night');
    },
  },
];

export async function runAllTests() {
  const results = [];
  let passed = 0;
  let failed = 0;
  for (const tc of TEST_CASES) {
    try {
      await tc.fn();
      passed++;
      results.push({ name: tc.name, ok: true });
    } catch (err) {
      failed++;
      results.push({ name: tc.name, ok: false, error: String(err?.stack || err) });
    }
  }
  return { passed, failed, results };
}
