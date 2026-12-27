// Pure domain logic for PNW Snow Hub (zero DOM dependencies, unit-tested).

export const ORIGIN_KIRKLAND = {
  name: 'Kirkland, WA',
  lat: 47.6754,
  lon: -122.1963,
};

export const SPOTS = [
  {
    id: 'snoqualmie',
    name: 'Summit at Snoqualmie',
    shortName: 'Snoqualmie',
    type: 'resort',
    corridor: 'I-90',
    lat: 47.4204,
    lon: -121.4138,
    baseElevFt: 3000,
    summitElevFt: 5420, // Alpental summit (Summit West/Central top ~3865 ft)
    forecastElevM: 945, // ~3100 ft base
    snotelId: '672:WA:SNTL',
    nwacZone: 'Snoqualmie Pass',
    passName: 'Snoqualmie Off-Peak Pass',
    baselineDriveMin: 48,
    baselineDistMi: 51,
    links: {
      report: 'https://www.summitatsnoqualmie.com/mountain-report#webcams',
      hours: 'https://www.summitatsnoqualmie.com/hours?location=summitWest',
      wsdot: 'https://wsdot.com/travel/real-time/mountainpasses/snoqualmie',
      reddit: 'https://www.reddit.com/r/SummitAtSnoqualmie/',
      googleWeather: 'https://www.google.com/search?q=snoqualmie+pass+weather',
    },
  },
  {
    id: 'stevens',
    name: 'Stevens Pass',
    shortName: 'Stevens',
    type: 'resort',
    corridor: 'US-2',
    lat: 47.7448,
    lon: -121.089,
    baseElevFt: 4061,
    summitElevFt: 5845,
    forecastElevM: 1238, // ~4061 ft base
    snotelId: '791:WA:SNTL',
    nwacZone: 'Stevens Pass',
    passName: 'Stevens Pass Select Pass',
    baselineDriveMin: 80,
    baselineDistMi: 70,
    links: {
      weather: 'https://www.stevenspass.com/the-mountain/mountain-conditions/weather-report.aspx',
      lifts: 'https://www.stevenspass.com/the-mountain/mountain-conditions/lift-and-terrain-status.aspx',
      cams: 'https://www.stevenspass.com/the-mountain/mountain-conditions/mountain-cams.aspx',
      wsdot: 'https://wsdot.com/travel/real-time/mountainpasses/stevens',
      reddit: 'https://www.reddit.com/r/stevenspass/new/',
      googleWeather: 'https://www.google.com/search?q=stevens+pass+weather',
    },
  },
  {
    id: 'cabin_creek',
    name: 'Cabin Creek Sno-Park',
    shortName: 'Cabin Creek',
    type: 'xc',
    corridor: 'I-90',
    lat: 47.2965,
    lon: -121.2886,
    baseElevFt: 2500,
    summitElevFt: 3400,
    forecastElevM: 780,
    snotelId: '788:WA:SNTL',
    nwacZone: 'Snoqualmie Pass',
    passName: 'WA Sno-Park + Groomed Trails',
    baselineDriveMin: 56,
    baselineDistMi: 62,
    links: {
      grooming: 'https://www.kongsbergers.org/GroomingReport.html',
      wsdot: 'https://wsdot.com/travel/real-time/mountainpasses/snoqualmie',
      maps: 'https://www.kongsbergers.org/maps/CabinCreek-LowerTrailsMap.pdf',
    },
  },
  {
    id: 'crystal_springs',
    name: 'Crystal Springs / Erling Stordahl',
    shortName: 'Crystal Springs',
    type: 'xc',
    corridor: 'I-90',
    lat: 47.3073,
    lon: -121.3186,
    baseElevFt: 2420,
    summitElevFt: 2900,
    forecastElevM: 760,
    snotelId: '788:WA:SNTL',
    nwacZone: 'Snoqualmie Pass',
    passName: 'WA Sno-Park + Groomed Trails',
    baselineDriveMin: 57,
    baselineDistMi: 62,
    links: {
      grooming: 'https://www.kongsbergers.org/GroomingReport.html',
      parks: 'https://parks.wa.gov/find-sno-parks/crystal-springs-sno-park',
      wsdot: 'https://wsdot.com/travel/real-time/mountainpasses/snoqualmie',
    },
  },
  {
    id: 'hyak',
    name: 'Hyak Sno-Park',
    shortName: 'Hyak',
    type: 'xc',
    corridor: 'I-90',
    lat: 47.3924,
    lon: -121.391,
    baseElevFt: 2600,
    summitElevFt: 2950,
    forecastElevM: 810,
    snotelId: '672:WA:SNTL',
    nwacZone: 'Snoqualmie Pass',
    passName: 'WA Sno-Park + Groomed Trails',
    baselineDriveMin: 50,
    baselineDistMi: 53,
    links: {
      parks: 'https://parks.wa.gov/find-sno-parks/hyak-sno-park',
      grooming: 'https://www.kongsbergers.org/GroomingReport.html',
      wsdot: 'https://wsdot.com/travel/real-time/mountainpasses/snoqualmie',
    },
  },
];

export const SPOT_MAP = Object.fromEntries(SPOTS.map((s) => [s.id, s]));

// User's original go-to reference links grouped by corridor/area for the Quick Links card on Now.
export const QUICK_LINK_GROUPS = [
  {
    id: 'snoqualmie',
    title: 'Summit at Snoqualmie & I-90',
    links: [
      {
        label: 'Summit Mountain Report & Webcams',
        info: 'Daily snow report, lift/trail status & live webcams',
        url: 'https://www.summitatsnoqualmie.com/mountain-report#webcams',
      },
      {
        label: 'Summit Operating Hours',
        info: 'Daily & night skiing hours by base area',
        url: 'https://www.summitatsnoqualmie.com/hours?location=summitWest',
      },
      {
        label: 'WSDOT Snoqualmie Pass (I-90)',
        info: 'Roadway conditions, chain rules & highway pass cams',
        url: 'https://wsdot.com/travel/real-time/mountainpasses/snoqualmie',
      },
      {
        label: 'Google Weather — Snoqualmie Pass',
        info: 'Hourly & 10-day weather forecast summary',
        url: 'https://www.google.com/search?q=snoqualmie+pass+weather',
      },
      {
        label: 'r/SummitAtSnoqualmie',
        info: 'Recent rider reports, lift holds & power/pass updates',
        url: 'https://www.reddit.com/r/SummitAtSnoqualmie/',
      },
    ],
  },
  {
    id: 'stevens',
    title: 'Stevens Pass & US-2',
    links: [
      {
        label: 'Stevens Weather Report',
        info: 'Official snowfall totals, base depth & snow report',
        url: 'https://www.stevenspass.com/the-mountain/mountain-conditions/weather-report.aspx',
      },
      {
        label: 'Stevens Lift & Terrain Status',
        info: 'Live open/closed lifts & trails (frontside & backside)',
        url: 'https://www.stevenspass.com/the-mountain/mountain-conditions/lift-and-terrain-status.aspx',
      },
      {
        label: 'Stevens Mountain Cams',
        info: 'Live mountain webcams & base/summit views',
        url: 'https://www.stevenspass.com/the-mountain/mountain-conditions/mountain-cams.aspx',
      },
      {
        label: 'WSDOT Stevens Pass (US-2)',
        info: 'Roadway conditions, chain rules & highway pass cams',
        url: 'https://wsdot.com/travel/real-time/mountainpasses/stevens',
      },
      {
        label: 'Google Weather — Stevens Pass',
        info: 'Hourly & 10-day weather forecast summary',
        url: 'https://www.google.com/search?q=stevens+pass+weather',
      },
      {
        label: 'r/stevenspass (New)',
        info: 'Recent rider reports, parking & outage chatter',
        url: 'https://www.reddit.com/r/stevenspass/new/',
      },
    ],
  },
  {
    id: 'xc',
    title: 'Cross-Country & Sno-Parks',
    links: [
      {
        label: 'Kongsbergers Grooming Report',
        info: 'XC grooming & parking updates (Cabin Creek & Erling Stordahl / Crystal Springs)',
        url: 'https://www.kongsbergers.org/GroomingReport.html',
      },
      {
        label: 'Crystal Springs Sno-Park (WA Parks)',
        info: 'Sno-Park access, trail map & permit details',
        url: 'https://parks.wa.gov/find-sno-parks/crystal-springs-sno-park',
      },
    ],
  },
];

export const FORECAST_MODELS = [
  { id: 'gfs_hrrr', label: 'HRRR', color: '#0284c7', shortRangeHours: 48 },
  { id: 'ecmwf_ifs', label: 'ECMWF', color: '#7c3aed', shortRangeHours: 168 },
  { id: 'gfs_global', label: 'GFS', color: '#059669', shortRangeHours: 168 },
  { id: 'gem_hrdps_continental', label: 'HRDPS', color: '#d97706', shortRangeHours: 48 },
];

// 2026-27 Season Pass Peak / Blackout Dates (restricted 9:00 AM - 3:00 PM; valid 3:00 PM+ night ops)
export const STEVENS_SELECT_PEAK_DATES = new Set([
  // Thanksgiving
  '2026-11-27', '2026-11-28', '2026-11-29',
  // December weekends
  '2026-12-05', '2026-12-06', '2026-12-12', '2026-12-13', '2026-12-19', '2026-12-20',
  // Christmas - New Year holiday peak
  '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31',
  '2027-01-01', '2027-01-02', '2027-01-03',
  // January weekends + MLK Monday
  '2027-01-09', '2027-01-10', '2027-01-16', '2027-01-17', '2027-01-18',
  '2027-01-23', '2027-01-24', '2027-01-30', '2027-01-31',
  // February weekends + Presidents' Day Monday
  '2027-02-06', '2027-02-07', '2027-02-13', '2027-02-14', '2027-02-15',
  '2027-02-20', '2027-02-21', '2027-02-27', '2027-02-28',
]);

export const SNOQUALMIE_OFFPEAK_DATES = new Set([
  // Christmas - New Year holiday block
  '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01',
  // January weekends + MLK Monday
  '2027-01-02', '2027-01-03', '2027-01-09', '2027-01-10', '2027-01-16', '2027-01-17', '2027-01-18',
  '2027-01-23', '2027-01-24', '2027-01-30', '2027-01-31',
  // February weekends + Presidents' Day Monday
  '2027-02-06', '2027-02-07', '2027-02-13', '2027-02-14', '2027-02-15',
  '2027-02-20', '2027-02-21', '2027-02-27', '2027-02-28',
]);

export const HOLIDAY_NAMES = {
  '2026-11-27': 'Thanksgiving Fri',
  '2026-11-28': 'Thanksgiving Sat',
  '2026-11-29': 'Thanksgiving Sun',
  '2026-12-26': 'Holiday Week',
  '2026-12-27': 'Holiday Week',
  '2026-12-28': 'Holiday Week',
  '2026-12-29': 'Holiday Week',
  '2026-12-30': 'Holiday Week',
  '2026-12-31': "New Year's Eve",
  '2027-01-01': "New Year's Day",
  '2027-01-18': 'MLK Day (Mon)',
  '2027-02-15': "Presidents' Day (Mon)",
};

export function toPacificDateKey(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '2026-12-19';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${m.year}-${m.month}-${m.day}`;
}

export function getPacificParts(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = m.hour === '24' ? 0 : Number(m.hour);
  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    dateKey: `${m.year}-${m.month}-${m.day}`,
    year: Number(m.year),
    month: Number(m.month),
    day: Number(m.day),
    weekday: m.weekday,
    dow: weekdayMap[m.weekday] ?? 0,
    hour,
    minute: Number(m.minute),
  };
}

/**
 * Evaluate exact pass rules, hour restrictions, and blackout reminders for a spot & date.
 * Optional `liveHours` ({ nightOpsToday, closesAt }) lets live resort schedules override
 * day-of-week night-ops heuristics for today's view.
 */
export function evaluatePassAccess(spotId, dateInput, liveHours = null) {
  const spot = SPOT_MAP[spotId] || SPOTS[0];
  const p = getPacificParts(dateInput);
  const { dateKey, dow, hour } = p;
  const isChristmasEve = p.month === 12 && p.day === 24;
  const holiday = HOLIDAY_NAMES[dateKey] || (isChristmasEve ? 'Christmas Eve' : null);
  const hasLiveNight = typeof liveHours?.nightOpsToday === 'boolean';

  if (spot.type === 'xc') {
    const inSeason = p.month >= 12 || p.month <= 3;
    return {
      spotId,
      passName: spot.passName,
      status: 'all-day',
      severity: 'ok',
      badge: 'Sno-Park Valid',
      windowText: 'All day (display permit + groomed trails sticker)',
      dayAllowed: true,
      nightAllowed: true,
      isPeakRestricted: false,
      holiday,
      reminder: inSeason
        ? 'Display WA Sno-Park permit + Special Groomed Trails sticker on dash.'
        : 'Outside Dec 1–Mar 31 Sno-Park permit season; check snow coverage.',
    };
  }

  if (spotId === 'stevens') {
    const isPeak = STEVENS_SELECT_PEAK_DATES.has(dateKey);
    // Stevens Pass normally runs night skiing Wed-Sun (3 PM - 10 PM) during core season;
    // Mon/Tue and Christmas Eve (Dec 24) are day-only (closes 4 PM), while holiday week Dec 26-Jan 1 adds night ops.
    const isHolidayWeek = dateKey >= '2026-12-26' && dateKey <= '2027-01-01';
    const scheduledNightOps = !isChristmasEve && (dow === 0 || dow >= 3 || isHolidayWeek);
    const likelyNightOps = hasLiveNight ? liveHours.nightOpsToday : scheduledNightOps;
    const closeLabel = liveHours?.closesAt || (likelyNightOps ? '10:00 PM' : '4:00 PM');

    if (!isPeak) {
      let windowText;
      let reminder;
      if (isChristmasEve && !likelyNightOps) {
        windowText = '9:00 AM – 4:00 PM (Christmas Eve · no night ops)';
        reminder = 'Christmas Eve — Select Pass works all day (9 AM–4 PM). No night skiing tonight.';
      } else if (!likelyNightOps && hasLiveNight && scheduledNightOps) {
        windowText = `9:00 AM – ${closeLabel} (daytime only · no night ops today)`;
        reminder = `Off-peak day — Select Pass works all day (closes ${closeLabel}; no night skiing today).`;
      } else if (likelyNightOps) {
        windowText = '9:00 AM – 10:00 PM (day + night)';
        reminder = 'Off-peak day — Select Pass works all day including backside + night ops.';
      } else {
        windowText = '9:00 AM – 4:00 PM (daytime)';
        reminder = 'Off-peak weekday — Select Pass works all day (9 AM–4 PM). Note: Mon/Tue typically have no night ops.';
      }
      return {
        spotId,
        passName: spot.passName,
        status: 'all-day',
        severity: 'ok',
        badge: 'Valid All Day',
        windowText,
        dayAllowed: true,
        nightAllowed: likelyNightOps,
        isPeakRestricted: false,
        holiday,
        reminder,
      };
    }

    if (!likelyNightOps) {
      const liveCancelled = hasLiveNight && scheduledNightOps;
      return {
        spotId,
        passName: spot.passName,
        status: 'blackout-no-night',
        severity: 'danger',
        badge: liveCancelled ? 'Day Blackout · No Night Ops' : 'Day Blackout · Verify Night Ops',
        windowText: liveCancelled
          ? `Restricted 9:00 AM – 3:00 PM · Closes ${closeLabel} (no night ops today)`
          : 'Restricted 9:00 AM – 3:00 PM · Holiday Mon rarely runs night ops',
        dayAllowed: false,
        nightAllowed: false,
        isPeakRestricted: true,
        holiday,
        reminder: liveCancelled
          ? `${holiday || 'Peak date'} restricted 9 AM–3 PM, and night skiing is not running today (closes ${closeLabel}).`
          : `${holiday || 'Peak Monday'} blackout (9 AM–3 PM), and Mondays typically don't run night skiing — consider Friday or XC instead.`,
      };
    }

    const beforeCutoff = hour < 15;
    return {
      spotId,
      passName: spot.passName,
      status: 'night-only',
      severity: 'warn',
      badge: 'Night Only (3 PM+)',
      windowText: 'Restricted 9:00 AM – 3:00 PM · Valid 3:00 PM – 10:00 PM',
      dayAllowed: false,
      nightAllowed: true,
      isPeakRestricted: true,
      holiday,
      reminder: beforeCutoff
        ? `${holiday || 'Peak date'}: Select Pass scans starting at 3:00 PM (frontside night ops only — backside closes at dusk).`
        : `${holiday || 'Peak date'}: Past 3:00 PM — Select Pass is active for night skiing!`,
    };
  }

  // Summit at Snoqualmie Off-Peak Pass (all base areas: West, Central, East, Alpental)
  const isPeak = SNOQUALMIE_OFFPEAK_DATES.has(dateKey);
  const isHolidayWeek = dateKey >= '2026-12-26' && dateKey <= '2027-01-01';
  const scheduledNightOps = !isChristmasEve && (dow === 0 || dow >= 3 || isHolidayWeek); // West/Central Wed-Sun typically; no night ops Christmas Eve
  const likelyNightOps = hasLiveNight ? liveHours.nightOpsToday : scheduledNightOps;
  const closeLabel = liveHours?.closesAt || (likelyNightOps ? '9:00 PM' : '4:00 PM');

  if (!isPeak) {
    let windowText = 'All areas (West, Central, East, Alpental) — check area hours';
    let reminder =
      dow === 1 || dow === 2
        ? 'Off-Peak Pass valid all day! Double-check Summit West / Central / Alpental Mon–Tue open schedule before heading up.'
        : 'Off-Peak Pass valid all day across all base areas (West, Central, East, Alpental).';
    if (isChristmasEve && !likelyNightOps) {
      windowText = 'Daytime only (Christmas Eve · closes 4:00 PM, no night ops)';
      reminder = 'Christmas Eve — Off-Peak Pass valid all day across open base areas (closes 4:00 PM; no night skiing tonight).';
    } else if (!likelyNightOps && hasLiveNight && scheduledNightOps) {
      windowText = `Daytime only (closes ${closeLabel} · no night ops today)`;
      reminder = `Off-Peak Pass valid all day across open base areas (closes ${closeLabel}; no night skiing today).`;
    }
    return {
      spotId,
      passName: spot.passName,
      status: 'all-day',
      severity: 'ok',
      badge: 'Valid All Day',
      windowText,
      dayAllowed: true,
      nightAllowed: likelyNightOps,
      isPeakRestricted: false,
      holiday,
      reminder,
    };
  }

  const beforeCutoff = hour < 15;
  const liveCancelled = !likelyNightOps && hasLiveNight && scheduledNightOps;
  return {
    spotId,
    passName: spot.passName,
    status: likelyNightOps ? 'night-only' : 'blackout-no-night',
    severity: likelyNightOps ? 'warn' : 'danger',
    badge: likelyNightOps
      ? 'After 3 PM Only'
      : liveCancelled
        ? 'Day Blackout · No Night Ops'
        : 'Day Blackout (Check Night Hours)',
    windowText: liveCancelled
      ? `Restricted 9:00 AM – 3:00 PM · Closes ${closeLabel} (no night ops today)`
      : 'Restricted 9:00 AM – 3:00 PM · Valid 3:00 PM+ (West/Central/Alpental night ops)',
    dayAllowed: false,
    nightAllowed: likelyNightOps,
    isPeakRestricted: true,
    holiday,
    reminder: !likelyNightOps
      ? liveCancelled
        ? `${holiday || 'Peak date'} restricted 9 AM–3 PM, and no night skiing is scheduled today (closes ${closeLabel}).`
        : `${holiday || 'Peak Monday'} restricted 9 AM–3 PM — verify if Summit West/Central runs holiday night skiing after 3 PM.`
      : beforeCutoff
        ? `${holiday || 'Peak date'}: Off-Peak Pass blocked 9 AM–3 PM. Plan arrival for 3:00 PM+ (verify active night areas on Hours link).`
        : `${holiday || 'Peak date'}: Past 3:00 PM — Off-Peak Pass is active!`,
  };
}

export function getNextBlackoutDate(spotId, fromDateInput) {
  const set =
    spotId === 'stevens'
      ? STEVENS_SELECT_PEAK_DATES
      : spotId === 'snoqualmie'
        ? SNOQUALMIE_OFFPEAK_DATES
        : null;
  if (!set) return null;
  const todayKey = toPacificDateKey(fromDateInput);
  const sorted = [...set].sort();
  return sorted.find((d) => d >= todayKey) || null;
}

/**
 * Evaluate visual terrain & lift closure alerts.
 * Strictly ignores double-black ("expert") runs per user preference:
 * - Closed resort -> red
 * - < 50% eligible runs/lifts open -> red
 * - < 75% eligible runs/lifts open -> orange
 * - Any closed eligible lift or single-black-or-easier run -> yellow
 * - 100% open -> green
 */
export function evaluateClosureAlert(resort) {
  if (!resort) {
    return {
      level: 'unknown',
      chipLabel: 'Status unavailable',
      openPct: null,
      liftsOpen: null,
      liftsTotal: null,
      runsOpen: null,
      runsTotal: null,
      closedLiftsCount: 0,
      closedEligibleRunsCount: 0,
      summary: 'Waiting for live lift & terrain status.',
    };
  }

  // If detailed trail list exists (Snoqualmie), filter out double-black ("expert") trails
  let runsOpen = resort.runsOpen ?? null;
  let runsTotal = resort.runsTotal ?? null;
  let closedEligibleRuns = [];

  if (Array.isArray(resort.trails) && resort.trails.length > 0) {
    const eligible = resort.trails.filter((t) => {
      const diff = String(t.difficulty || '').toLowerCase();
      return diff !== 'expert' && diff !== 'double-black' && diff !== 'double_black';
    });
    if (eligible.length > 0) {
      runsTotal = eligible.length;
      const openList = eligible.filter((t) => String(t.status || '').toLowerCase() === 'open');
      runsOpen = openList.length;
      closedEligibleRuns = eligible.filter((t) => String(t.status || '').toLowerCase() !== 'open');
    }
  }

  let liftsOpen = resort.liftsOpen ?? null;
  let liftsTotal = resort.liftsTotal ?? null;
  let closedLifts = [];
  if (Array.isArray(resort.lifts) && resort.lifts.length > 0) {
    liftsTotal = resort.lifts.length;
    const openL = resort.lifts.filter((l) => String(l.status || '').toLowerCase() === 'open');
    liftsOpen = openL.length;
    closedLifts = resort.lifts.filter((l) => String(l.status || '').toLowerCase() !== 'open');
  }

  const runPct = runsTotal > 0 && runsOpen != null ? Math.round((runsOpen / runsTotal) * 100) : null;
  const liftPct = liftsTotal > 0 && liftsOpen != null ? Math.round((liftsOpen / liftsTotal) * 100) : null;
  const openPct =
    runPct != null && liftPct != null
      ? Math.min(runPct, liftPct)
      : runPct != null
        ? runPct
        : liftPct;

  const statusText = String(resort.resortStatus || '').toLowerCase();
  const isClosed =
    statusText === 'closed' ||
    (liftsTotal > 0 && liftsOpen === 0 && (runsTotal === 0 || runsOpen === 0));

  const closedLiftsCount =
    closedLifts.length || (liftsTotal != null && liftsOpen != null ? Math.max(0, liftsTotal - liftsOpen) : 0);
  const closedEligibleRunsCount =
    closedEligibleRuns.length || (runsTotal != null && runsOpen != null ? Math.max(0, runsTotal - runsOpen) : 0);

  if (isClosed) {
    return {
      level: 'red',
      chipLabel: 'Resort Closed',
      openPct: 0,
      liftsOpen: 0,
      liftsTotal,
      runsOpen: 0,
      runsTotal,
      closedLiftsCount,
      closedEligibleRunsCount,
      summary: 'Currently closed — check opening announcement & hours.',
    };
  }

  if (openPct == null) {
    return {
      level: 'unknown',
      chipLabel: 'Terrain N/A',
      openPct: null,
      liftsOpen,
      liftsTotal,
      runsOpen,
      runsTotal,
      closedLiftsCount,
      closedEligibleRunsCount,
      summary: 'Terrain percentages unavailable from feed.',
    };
  }

  if (openPct < 50) {
    return {
      level: 'red',
      chipLabel: `${openPct}% Open`,
      openPct,
      liftsOpen,
      liftsTotal,
      runsOpen,
      runsTotal,
      closedLiftsCount,
      closedEligibleRunsCount,
      summary: `Under 50% open (${liftsOpen}/${liftsTotal} lifts · ${runsOpen}/${runsTotal} ≤1♦ runs).`,
    };
  }

  if (openPct < 75) {
    return {
      level: 'orange',
      chipLabel: `${openPct}% Open`,
      openPct,
      liftsOpen,
      liftsTotal,
      runsOpen,
      runsTotal,
      closedLiftsCount,
      closedEligibleRunsCount,
      summary: `Under 75% open (${liftsOpen}/${liftsTotal} lifts · ${runsOpen}/${runsTotal} ≤1♦ runs).`,
    };
  }

  if (closedLiftsCount > 0 || closedEligibleRunsCount > 0) {
    return {
      level: 'yellow',
      chipLabel: `${openPct}% Open`,
      openPct,
      liftsOpen,
      liftsTotal,
      runsOpen,
      runsTotal,
      closedLiftsCount,
      closedEligibleRunsCount,
      summary: `${closedLiftsCount} lift${closedLiftsCount === 1 ? '' : 's'} / ${closedEligibleRunsCount} ≤1♦ run${closedEligibleRunsCount === 1 ? '' : 's'} closed (ignoring 2♦).`,
    };
  }

  return {
    level: 'green',
    chipLabel: '100% Open',
    openPct: 100,
    liftsOpen,
    liftsTotal,
    runsOpen,
    runsTotal,
    closedLiftsCount: 0,
    closedEligibleRunsCount: 0,
    summary: `All ${liftsTotal} lifts and ${runsTotal} single-black-or-easier runs open.`,
  };
}

/**
 * Classify an hour of precipitation into snow / mix / rain / dry.
 */
export function classifyPrecipHour({ snowfallIn = 0, rainIn = 0, precipIn = 0, tempF = null }) {
  const snow = Number(snowfallIn) || 0;
  const rain = Number(rainIn) || 0;
  const total = Math.max(Number(precipIn) || 0, rain + snow / 10);

  if (snow < 0.05 && rain < 0.02 && total < 0.02) return 'dry';
  if (rain >= 0.03 && snow >= 0.15) return 'mix';
  if (rain >= 0.03 && snow < 0.15) return 'rain';
  if (snow >= 0.05) {
    if (tempF != null && tempF >= 35.5) return 'mix';
    return 'snow';
  }
  if (tempF != null) {
    if (tempF <= 31.5) return 'snow';
    if (tempF <= 34.5) return 'mix';
    return 'rain';
  }
  return 'mix';
}

/**
 * Evaluate XC grooming report text & trail statuses (Cabin Creek / Crystal Springs / Hyak).
 */
export function evaluateXcGrooming(reportText = '', trails = [], weather = {}, opts = {}) {
  const txt = String(reportText || '').toLowerCase();
  const groomedCount = (trails || []).filter((t) => t.status && t.status.trim().length > 0).length;
  const hasReport = opts.hasReport !== undefined ? Boolean(opts.hasReport) : Boolean(txt.trim() || groomedCount > 0);
  const snow24 = Number(weather.snow24In) || 0;
  const rain24 = Number(weather.rain24In) || 0;
  const tempF = weather.tempF != null ? Number(weather.tempF) : null;

  if (!hasReport) {
    return {
      verdict: 'Check Kongsbergers',
      tier: 'unknown',
      discipline: null,
      summary: 'Live grooming report temporarily unavailable — tap Kongsbergers link before departing.',
      groomedCount: 0,
    };
  }

  const hasIce = /\b(ice|icy|glazed|frozen solid|sheet of ice|refreeze|boiler\s*plate)\b/.test(txt);
  const hasWashedOut = /\b(washed out|pouring rain|heavy rain|standing water|bare spots|flooded|mud)\b/.test(txt);
  const noGrooming = /\b(no grooming|unable to groom|not groomed|did not groom|too wet to groom|bottomless)\b/.test(txt);
  const hasFreshGroom = /\b(groomed|corduroy|freshly set|tracks set|skate lane|rolled|packed)\b/.test(txt);
  const hasWetHeavy = /\b(wet heavy|heavy wet|slush|mashed potatoes|wet inches)\b/.test(txt);

  if (hasIce || (rain24 >= 0.35 && tempF != null && tempF <= 28 && snow24 < 1)) {
    return {
      verdict: 'Skip · Icy',
      tier: 'avoid',
      discipline: null,
      summary: 'Icy / refrozen conditions detected — XC is generally a no-go.',
      groomedCount,
    };
  }

  if (hasWashedOut || rain24 >= 0.5) {
    return {
      verdict: 'Skip · Washed Out',
      tier: 'avoid',
      discipline: null,
      summary: 'Rain / washed-out trail conditions — skip XC until it cools and refreshes.',
      groomedCount,
    };
  }

  if (noGrooming || hasWetHeavy) {
    if (snow24 >= 4 || txt.includes('bottomless')) {
      return {
        verdict: 'Caution · Classic Only',
        tier: 'caution',
        discipline: 'Classic XC',
        summary: 'No fresh grooming / heavy wet snow — skip skate; classic only if breaking trail.',
        groomedCount,
      };
    }
    return {
      verdict: 'Hold · No Grooming',
      tier: 'caution',
      discipline: 'Classic XC',
      summary: 'Groomer paused waiting for cooler/firmer snow.',
      groomedCount,
    };
  }

  if (snow24 >= 5) {
    return {
      verdict: 'Go · Classic XC',
      tier: 'great',
      discipline: 'Classic XC',
      summary: `${snow24.toFixed(1)}" fresh powder — deep/soft for classic XC (skate lane likely soft).`,
      groomedCount,
    };
  }

  if (hasFreshGroom || groomedCount > 0) {
    return {
      verdict: 'Go · Skate & Classic',
      tier: 'great',
      discipline: snow24 >= 2 ? 'Classic XC' : 'Skate XC',
      summary:
        snow24 >= 2
          ? `Freshly groomed with ${snow24.toFixed(1)}" soft top — great classic & decent skate.`
          : 'Firm, freshly groomed corduroy — prime Skate XC (and Classic).',
      groomedCount,
    };
  }

  if (tempF != null && tempF <= 33 && rain24 < 0.1) {
    return {
      verdict: 'Good · Firm Snow',
      tier: 'good',
      discipline: snow24 >= 3 ? 'Classic XC' : 'Skate XC',
      summary: 'Cold/dry snowpack without recent rain — check latest Kongsbergers note before leaving.',
      groomedCount,
    };
  }

  return {
    verdict: 'Check Report',
    tier: 'caution',
    discipline: 'Classic XC',
    summary: 'Limited grooming status — verify Kongsbergers / WA State Parks update.',
    groomedCount,
  };
}

/**
 * Score the user's 5 disciplines for a given spot and weather snapshot.
 * User preferences:
 * - Snowboard & Classic XC: prefer powder
 * - Alpine Ski & Skate XC: prefer firmer / groomed snow
 * - Snowskate: light powder (1-4") or soft slush (>=34°F) so falls don't hurt
 */
export function recommendDiscipline(cond = {}, spotType = 'resort') {
  const snow24 = Number(cond.snow24In) || 0;
  const rain24 = Number(cond.rain24In) || 0;
  const tempF = cond.tempF != null ? Number(cond.tempF) : 28;
  const windGust = Number(cond.windGustMph) || 0;
  const freezingFt = cond.freezingLevelFt != null ? Number(cond.freezingLevelFt) : null;
  const baseElevFt = Number(cond.baseElevFt) || 3000;
  const hadRainThenFreeze = Boolean(cond.hadRainThenFreeze);

  const rainAtBase =
    rain24 >= 0.25 || (freezingFt != null && freezingFt > baseElevFt + 900 && (rain24 >= 0.05 || tempF >= 37));
  const highWind = windGust >= 38;

  if (spotType === 'xc') {
    if (cond.xcGrooming && cond.xcGrooming.tier === 'avoid') {
      return {
        primary: 'Skip XC',
        secondary: null,
        verdict: cond.xcGrooming.verdict,
        tier: 'avoid',
        score: 18,
        reason: cond.xcGrooming.summary,
      };
    }
    if (rainAtBase || rain24 >= 0.35) {
      return {
        primary: 'Skip XC',
        secondary: null,
        verdict: 'Wet / Rain',
        tier: 'avoid',
        score: 22,
        reason: 'Rain at sno-park elevation — washed-out / wet tracks.',
      };
    }
    if (hadRainThenFreeze && snow24 < 1.5) {
      return {
        primary: 'Skip XC',
        secondary: null,
        verdict: 'Icy Refreeze',
        tier: 'avoid',
        score: 24,
        reason: 'Recent rain followed by sub-freezing temps — icy surface.',
      };
    }
    if (snow24 >= 5) {
      return {
        primary: 'Classic XC',
        secondary: null,
        verdict: 'Powder Classic',
        tier: 'epic',
        score: 88,
        reason: `${snow24.toFixed(1)}" fresh powder — break out classic skis (too soft for skate).`,
      };
    }
    if (snow24 >= 2) {
      return {
        primary: 'Classic XC',
        secondary: 'Skate XC',
        verdict: 'Fresh / Soft',
        tier: 'good',
        score: 80,
        reason: `${snow24.toFixed(1)}" fresh snow — great Classic XC, softer Skate lane.`,
      };
    }
    return {
      primary: 'Skate XC',
      secondary: 'Classic XC',
      verdict: 'Firm Groomed',
      tier: 'great',
      score: 84,
      reason: 'Cold, firm snowpack — fast corduroy for Skate XC (and Classic).',
    };
  }

  // Resort scoring (Snowboard / Alpine Ski / Snowskate)
  if (rainAtBase) {
    return {
      primary: 'Hold / Wait',
      secondary: tempF >= 34 && rain24 < 0.3 ? 'Snowskate / Alpine Ski' : null,
      verdict: 'Rain Line High',
      tier: 'avoid',
      score: 22,
      reason: `Freezing level ${freezingFt ? `${freezingFt.toLocaleString()} ft` : 'above base'} — wet rain at base.`,
    };
  }

  if (highWind && snow24 < 6) {
    return {
      primary: 'Alpine Ski',
      secondary: 'Snowboard',
      verdict: 'Wind Hold Risk',
      tier: 'caution',
      score: 48,
      reason: `Gusts to ${Math.round(windGust)} mph — watch for upper lift wind holds.`,
    };
  }

  if (snow24 >= 5) {
    return {
      primary: 'Snowboard',
      secondary: 'Alpine Ski',
      verdict: snow24 >= 10 ? 'Deep Powder' : 'Powder Day',
      tier: 'epic',
      score: highWind ? 82 : 95,
      reason: `${snow24.toFixed(1)}" fresh snow — prime Snowboard powder conditions${highWind ? ' (watch ridge wind)' : ''}.`,
    };
  }

  if (snow24 >= 1.5 && snow24 < 5) {
    const pairedBoardOrSki = snow24 >= 2.5 ? 'Snowboard' : 'Alpine Ski';
    return {
      primary: 'Snowskate',
      secondary: pairedBoardOrSki,
      verdict: 'Light Powder',
      tier: 'great',
      score: 84,
      reason:
        pairedBoardOrSki === 'Snowboard'
          ? `${snow24.toFixed(1)}" light powder — forgiving cushion for Snowskate, or Snowboard for soft turns.`
          : `${snow24.toFixed(1)}" light refresh over a firmer base — playful for Snowskate, or Alpine Ski for crisp carving.`,
    };
  }

  if (tempF >= 34 && rain24 < 0.1) {
    const pairedBoardOrSki = snow24 >= 2 ? 'Snowboard' : 'Alpine Ski';
    return {
      primary: 'Snowskate',
      secondary: pairedBoardOrSki,
      verdict: 'Soft / Slush',
      tier: 'good',
      score: 76,
      reason: `Soft ${Math.round(tempF)}°F spring slush — forgiving falls for Snowskate, or ${pairedBoardOrSki} for spring turns.`,
    };
  }

  if (hadRainThenFreeze) {
    return {
      primary: 'Alpine Ski',
      secondary: null,
      verdict: 'Firm / Icy Edges',
      tier: 'caution',
      score: 56,
      reason: 'Refrozen after rain — sharp edges on Alpine Skis (skip Snowskate).',
    };
  }

  return {
    primary: 'Alpine Ski',
    secondary: 'Snowboard',
    verdict: 'Firm Groomed',
    tier: 'good',
    score: 74,
    reason: 'Cold, dry groomed corduroy — crisp carving for Alpine Skiing.',
  };
}

/**
 * Evaluate WSDOT road and chain restriction status cleanly without vehicle-specific callouts.
 */
export function evaluateDriveStatus(passReport = {}, roadAlerts = [], weatherAlerts = []) {
  const messages = [
    passReport.eastbound || '',
    passReport.westbound || '',
    passReport.roadCondition || '',
  ]
    .join(' ')
    .toLowerCase();

  const hasClosure =
    /\b(pass closed|road closed|closed to all traffic|avalanche control closure)\b/.test(messages) ||
    (roadAlerts || []).some((a) => {
      const h = String(a.headline || '');
      const isRampOnly = /\b(off-?ramp|on-?ramp|turn lane|shoulder)\b/i.test(h);
      if (isRampOnly && a.roadClosedFlag !== 1) return false;
      return (
        a.roadClosedFlag === 1 ||
        /\b(pass closed|all lanes closed|both directions closed|roadway closed|highway closed)\b/i.test(h)
      );
    });

  const chainsAllIncludingAwd =
    /chains required on all vehicles/.test(messages) && !/except all[- ]?wheel drive|except awd|except 4wd/.test(messages);
  const chainsExceptAwd = /chains required.*except.*(all[- ]?wheel|awd|4wd)/.test(messages);
  const tractionRequired = /traction tires required/.test(messages);
  const tractionAdvised = /traction tires advised/.test(messages);
  const compactSnow = /compact snow|ice|slush|snowing/.test(messages);
  const hasStormWarning = (weatherAlerts || []).some((a) =>
    /winter storm|blizzard|avalanche|ice storm|high wind/i.test(a.event || '')
  );

  if (hasClosure) {
    return {
      level: 'red',
      badge: 'Pass / Road Closed',
      restrictionNote: 'Active roadway closure on corridor.',
      hasRestriction: true,
      carryChains: true,
      hasStormWarning,
    };
  }

  if (chainsAllIncludingAwd) {
    return {
      level: 'orange',
      badge: 'Chains Required (All Vehicles)',
      restrictionNote: 'Chains required on all vehicles including AWD.',
      hasRestriction: true,
      carryChains: true,
      hasStormWarning,
    };
  }

  if (chainsExceptAwd) {
    return {
      level: 'yellow',
      badge: 'Chains Required (Except AWD)',
      restrictionNote: 'Chains required on all vehicles except AWD (carry chains).',
      hasRestriction: true,
      carryChains: true,
      hasStormWarning,
    };
  }

  if (tractionRequired) {
    return {
      level: 'yellow',
      badge: 'Traction Tires Required',
      restrictionNote: 'Traction tires required; oversize vehicles prohibited.',
      hasRestriction: true,
      carryChains: true,
      hasStormWarning,
    };
  }

  if (tractionAdvised || compactSnow) {
    return {
      level: tractionAdvised || hasStormWarning ? 'yellow' : 'green',
      badge: tractionAdvised ? 'Traction Tires Advised' : 'Winter Driving Conditions',
      restrictionNote: tractionAdvised ? 'Traction tires advised; compact snow/ice possible.' : 'Snow, slush, or icy spots reported.',
      hasRestriction: tractionAdvised,
      carryChains: true,
      hasStormWarning,
    };
  }

  return {
    level: hasStormWarning ? 'yellow' : 'green',
    badge: 'No Restrictions',
    restrictionNote: null,
    hasRestriction: false,
    carryChains: false,
    hasStormWarning,
  };
}

/**
 * Evaluate outbound & return travel storm risk for user's typical session windows:
 * - Weekdays: depart 10 AM - 12 PM, return 1 PM - 5 PM
 * - Weekends / Nights: depart 2 PM - 7 PM, return 5 PM - 11 PM
 */
export function evaluateTravelWindowHazards(hourly = [], dateKey, isWeekendOrNight = false) {
  const outHours = isWeekendOrNight ? [14, 15, 16, 17, 18] : [10, 11, 12];
  const retHours = isWeekendOrNight ? [17, 18, 19, 20, 21, 22] : [13, 14, 15, 16];

  const summarize = (hoursSet) => {
    const slice = hourly.filter((h) => {
      const p = getPacificParts(h.timeIso);
      return p.dateKey === dateKey && hoursSet.includes(p.hour);
    });
    if (!slice.length) return { risk: 'unknown', label: 'No hourly data', maxSnowRate: 0, maxWind: 0, minTemp: null };
    const maxSnowRate = Math.max(...slice.map((h) => Number(h.snowfallIn) || 0));
    const maxRainRate = Math.max(...slice.map((h) => Number(h.rainIn) || 0));
    const maxWind = Math.max(...slice.map((h) => Number(h.windGustMph) || 0));
    const minTemp = Math.min(...slice.map((h) => (h.tempF != null ? Number(h.tempF) : 32)));

    if (maxSnowRate >= 0.7 || (maxRainRate >= 0.1 && minTemp <= 32.5) || maxWind >= 42) {
      return {
        risk: 'high',
        label: maxSnowRate >= 0.7 ? `Heavy snow (${maxSnowRate.toFixed(1)}"/hr)` : maxWind >= 42 ? `High wind (${Math.round(maxWind)} mph)` : 'Freezing rain/mix',
        maxSnowRate,
        maxWind,
        minTemp,
      };
    }
    if (maxSnowRate >= 0.25 || maxWind >= 28 || minTemp <= 24) {
      return {
        risk: 'moderate',
        label: maxSnowRate >= 0.25 ? `Steady snow (${maxSnowRate.toFixed(1)}"/hr)` : `Breezy / cold (${Math.round(minTemp)}°F)`,
        maxSnowRate,
        maxWind,
        minTemp,
      };
    }
    return {
      risk: 'low',
      label: maxRainRate >= 0.1 ? 'Wet rain on approach' : 'Calm winter travel',
      maxSnowRate,
      maxWind,
      minTemp,
    };
  };

  return {
    windowLabel: isWeekendOrNight ? 'Out 2–7 PM · Back 5–11 PM' : 'Out 10 AM–12 PM · Back 1–5 PM',
    outbound: summarize(outHours),
    returnTrip: summarize(retHours),
  };
}

/**
 * Build the 7-day Weekly Trip Recommender:
 * - Strongly prefers Monday (default off day) or Friday (shiftable off day) for resorts if conditions are good.
 * - Flags Weekend Nights (Sat/Sun 3 PM+) when that's when storms / better conditions hit.
 * - Recommends Weekend Days for Cross-Country (Cabin Creek, Crystal Springs, Hyak).
 */
export function buildWeeklyPlan(dailyBySpot = {}, todayInput = new Date()) {
  const candidates = [];

  for (const spot of SPOTS) {
    const days = dailyBySpot[spot.id] || [];
    for (const day of days) {
      const p = getPacificParts(`${day.dateKey}T12:00:00-08:00`);
      const dow = p.dow; // 0=Sun, 1=Mon, ..., 5=Fri, 6=Sat
      const isWeekend = dow === 0 || dow === 6;
      const isMon = dow === 1;
      const isFri = dow === 5;
      const pass = evaluatePassAccess(spot.id, `${day.dateKey}T11:00:00-08:00`);

      // Decide which schedule slot this spot+day matches
      let slot = null;
      let slotBonus = 0;
      if (spot.type === 'resort') {
        if (isMon && pass.dayAllowed) {
          slot = 'Monday Weekday (Default Off)';
          slotBonus = 14;
        } else if (isFri && pass.dayAllowed) {
          slot = 'Friday Weekday (Shift Off)';
          slotBonus = 11;
        } else if (isWeekend && pass.nightAllowed) {
          slot = pass.dayAllowed ? 'Weekend Day / Night' : 'Weekend Night (3 PM+)';
          slotBonus = 3;
        } else if (isMon && !pass.dayAllowed) {
          // Holiday Monday blackout — still surface as a warning if user checks Monday
          continue;
        } else {
          continue;
        }
      } else {
        // XC sno-parks: user typically goes on weekend days (also allow Mon/Fri if stellar)
        if (isWeekend) {
          slot = 'Weekend Day XC';
          slotBonus = 10;
        } else if (isMon || isFri) {
          slot = isMon ? 'Monday XC Option' : 'Friday XC Option';
          slotBonus = 4;
        } else {
          continue;
        }
      }

      const pick = recommendDiscipline(
        {
          snow24In: day.snowIn,
          rain24In: day.rainIn,
          tempF: day.tempAvgF,
          windGustMph: day.maxWindGustMph,
          freezingLevelFt: day.avgFreezingFt,
          baseElevFt: spot.baseElevFt,
          hadRainThenFreeze: day.hadRainThenFreeze,
        },
        spot.type
      );

      if (pick.tier === 'avoid') continue;

      const totalScore = Math.min(100, Math.round(pick.score + slotBonus - (day.maxWindGustMph >= 35 ? 10 : 0)));
      candidates.push({
        spotId: spot.id,
        spotName: spot.shortName,
        spotType: spot.type,
        dateKey: day.dateKey,
        dayLabel: `${p.weekday} ${p.month}/${p.day}`,
        slot,
        isWeekdayResort: spot.type === 'resort' && (isMon || isFri),
        isWeekendNightResort: spot.type === 'resort' && isWeekend,
        discipline: formatDisciplineLabel(pick),
        verdict: pick.verdict,
        tier: pick.tier,
        score: totalScore,
        snowIn: Number(day.snowIn || 0),
        rainIn: Number(day.rainIn || 0),
        tempF: day.tempAvgF,
        freezingFt: day.avgFreezingFt,
        passBadge: pass.badge,
        passSeverity: pass.severity,
        reason: pick.reason,
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score || b.snowIn - a.snowIn);

  const bestWeekdayResort = candidates.find((c) => c.isWeekdayResort) || null;
  const bestWeekendNightResort = candidates.find((c) => c.isWeekendNightResort) || null;
  const bestWeekendXc = candidates.find((c) => c.spotType === 'xc' && c.slot.startsWith('Weekend')) || null;

  let headline = 'Check midweek updates — no standout window yet.';
  if (bestWeekdayResort && (!bestWeekendNightResort || bestWeekdayResort.score >= bestWeekendNightResort.score - 4)) {
    headline = `Prefer ${bestWeekdayResort.dayLabel} at ${bestWeekdayResort.spotName} (${bestWeekdayResort.discipline} · ${bestWeekdayResort.verdict})`;
  } else if (bestWeekendNightResort) {
    headline = `Weekend Night beats Mon/Fri: hit ${bestWeekendNightResort.spotName} ${bestWeekendNightResort.dayLabel} (${bestWeekendNightResort.passBadge})`;
  } else if (bestWeekendXc) {
    headline = `Best bet is XC at ${bestWeekendXc.spotName} on ${bestWeekendXc.dayLabel} (${bestWeekendXc.discipline})`;
  }

  return {
    headline,
    bestWeekdayResort,
    bestWeekendNightResort,
    bestWeekendXc,
    ranked: candidates.slice(0, 6),
  };
}

/**
 * Find storm / powder windows (S1, S2, ...) across consensus forecast hours.
 */
export function findForecastWindows(hours = [], baseElevFt = 3000) {
  const windows = [];
  let current = null;

  for (let i = 0; i < hours.length; i++) {
    const h = hours[i];
    const snow = Number(h.snowfallIn) || 0;
    const rain = Number(h.rainIn) || 0;
    const freezingOk = h.freezingLevelFt == null || h.freezingLevelFt <= baseElevFt + 650;
    const qualifies = snow >= 0.2 && rain < 0.08 && freezingOk;

    if (qualifies) {
      if (!current) {
        current = {
          startIndex: i,
          endIndex: i,
          peakIndex: i,
          peakSnowIn: snow,
          totalSnowIn: snow,
          minTempF: h.tempF,
          windSumMph: Number(h.windMph) || 0,
          windCount: h.windMph != null ? 1 : 0,
          maxWindMph: h.windGustMph || 0,
        };
      } else {
        current.endIndex = i;
        current.totalSnowIn += snow;
        if (snow > current.peakSnowIn) {
          current.peakSnowIn = snow;
          current.peakIndex = i;
        }
        if (h.tempF != null && (current.minTempF == null || h.tempF < current.minTempF)) {
          current.minTempF = h.tempF;
        }
        if (h.windMph != null) {
          current.windSumMph += Number(h.windMph) || 0;
          current.windCount += 1;
        }
        if ((h.windGustMph || 0) > current.maxWindMph) {
          current.maxWindMph = h.windGustMph || 0;
        }
      }
    } else if (current) {
      if (current.totalSnowIn >= 1.0 || current.endIndex - current.startIndex >= 2) {
        windows.push(current);
      }
      current = null;
    }
  }
  if (current && (current.totalSnowIn >= 1.0 || current.endIndex - current.startIndex >= 2)) {
    windows.push(current);
  }

  return windows.slice(0, 4).map((w, idx) => ({
    id: `S${idx + 1}`,
    ...w,
    avgWindMph: w.windCount ? Math.round((w.windSumMph / w.windCount) * 10) / 10 : null,
    totalSnowIn: Math.round(w.totalSnowIn * 10) / 10,
    startIso: hours[w.startIndex].timeIso,
    endIso: hours[w.endIndex].timeIso,
    peakIso: hours[w.peakIndex].timeIso,
    tier: w.totalSnowIn >= 8 ? 'epic' : w.totalSnowIn >= 4 ? 'great' : 'good',
  }));
}

/**
 * Find closest timestamped observation within maxGapMs (for synchronized multi-station history scrubbing).
 */
export function findClosestHistoryPoint(points = [], targetMs, maxGapMs = 65 * 60 * 1000) {
  let best = null;
  let bestDiff = Infinity;
  for (const pt of points) {
    const ms = typeof pt.ts === 'number' ? pt.ts : Date.parse(pt.timeIso);
    if (Number.isNaN(ms)) continue;
    const diff = Math.abs(ms - targetMs);
    if (diff < bestDiff && diff <= maxGapMs) {
      bestDiff = diff;
      best = pt;
    }
  }
  return best;
}

/**
 * Format observation freshness & validity bar.
 */
export function formatFreshness(obsIso, validWindowMin = 60, nowMs = Date.now()) {
  if (!obsIso) {
    return { ageText: 'No timestamp', validityText: 'Check source', isStale: true, ageMin: null };
  }
  const ts = Date.parse(obsIso);
  if (Number.isNaN(ts)) {
    return { ageText: 'Unknown time', validityText: 'Check source', isStale: true, ageMin: null };
  }
  const ageMin = Math.max(0, Math.round((nowMs - ts) / 60000));
  const ageText =
    ageMin < 2
      ? 'Just now'
      : ageMin < 60
        ? `${ageMin}m ago`
        : ageMin < 1440
          ? `${Math.floor(ageMin / 60)}h ${ageMin % 60}m ago`
          : `${Math.floor(ageMin / 1440)}d ago`;
  const remaining = validWindowMin - ageMin;
  if (remaining > 0) {
    return {
      ageText,
      validityText: `Valid ~${remaining < 60 ? `${remaining}m` : `${Math.round(remaining / 60)}h`} more`,
      isStale: false,
      ageMin,
    };
  }
  return {
    ageText,
    validityText: `Stale (${ageText})`,
    isStale: true,
    ageMin,
  };
}

export function cacheBustUrl(url, stamp) {
  if (!url || typeof url !== 'string') return '';
  if (url.startsWith('data:')) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_t=${stamp}`;
}

export function fmtSnow(inches, unitSystem = 'imperial') {
  if (inches == null || Number.isNaN(Number(inches))) return '—';
  const v = Number(inches);
  if (unitSystem === 'metric') return `${Math.round(v * 2.54 * 10) / 10} cm`;
  return `${Math.round(v * 10) / 10}"`;
}

export function fmtDepth(inches, unitSystem = 'imperial') {
  if (inches == null || Number.isNaN(Number(inches))) return '—';
  const v = Number(inches);
  if (unitSystem === 'metric') return `${Math.round(v * 2.54)} cm`;
  return `${Math.round(v)}"`;
}

export function fmtTemp(f, unitSystem = 'imperial') {
  if (f == null || Number.isNaN(Number(f))) return '—';
  const v = Number(f);
  if (unitSystem === 'metric') return `${Math.round(((v - 32) * 5) / 9)}°C`;
  return `${Math.round(v)}°F`;
}

export function fmtElev(ft, unitSystem = 'imperial') {
  if (ft == null || Number.isNaN(Number(ft))) return '—';
  const v = Number(ft);
  if (unitSystem === 'metric') return `${Math.round(v * 0.3048).toLocaleString()} m`;
  return `${Math.round(v).toLocaleString()} ft`;
}

export const CLIENT_CACHE_TTL_MS = 30 * 60 * 1000; // Strictly 30-minute SWR client cache ceiling
export const ALERTS_CACHE_TTL_MS = 4 * 60 * 60 * 1000; // 4-hour client cache TTL for NWS weather alerts
export const CLIENT_CACHE_VERSION = 1;

/**
 * Validate a persisted 4-hour weather alerts cache payload.
 */
export function readValidAlertsCache(raw, nowMs = Date.now()) {
  if (!raw) return { valid: false, expired: false, data: null };
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || parsed.version !== CLIENT_CACHE_VERSION || typeof parsed.savedAtMs !== 'number' || !parsed.data?.alerts) {
      return { valid: false, expired: true, data: null };
    }
    const ageMs = nowMs - parsed.savedAtMs;
    if (ageMs < 0 || ageMs > ALERTS_CACHE_TTL_MS) {
      return { valid: false, expired: true, data: null, ageMs };
    }
    return { valid: true, expired: false, data: parsed.data, savedAtMs: parsed.savedAtMs, ageMs };
  } catch {
    return { valid: false, expired: true, data: null };
  }
}

/**
 * Validate a persisted client localStorage cache payload.
 * Returns valid cached data only when age <= 30m; strictly flags expired entries for purge.
 */
export function readValidClientCache(raw, nowMs = Date.now()) {
  if (!raw) return { valid: false, expired: false, data: null };
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || parsed.version !== CLIENT_CACHE_VERSION || typeof parsed.savedAtMs !== 'number' || !parsed.data) {
      return { valid: false, expired: true, data: null };
    }
    const ageMs = nowMs - parsed.savedAtMs;
    if (ageMs < 0 || ageMs > CLIENT_CACHE_TTL_MS) {
      return { valid: false, expired: true, data: null, ageMs };
    }
    return {
      valid: true,
      expired: false,
      data: parsed.data,
      savedAtMs: parsed.savedAtMs,
      ageMs,
      ageMin: Math.max(0, Math.round(ageMs / 60000)),
    };
  } catch {
    return { valid: false, expired: true, data: null };
  }
}

export function fmtWind(mph, unitSystem = 'imperial') {
  if (mph == null || Number.isNaN(Number(mph))) return '—';
  const v = Number(mph);
  if (unitSystem === 'metric') return `${Math.round(v * 1.60934)} km/h`;
  return `${Math.round(v)} mph`;
}

/**
 * Compute per-day multi-model snowfall spread (median, min, max, confidence)
 * from hourly forecast rows across currently enabled models.
 */
export function computeDailyModelSpread(hours = [], visibleModels = null) {
  const activeIds = visibleModels
    ? [...visibleModels]
    : FORECAST_MODELS.map((m) => m.id);
  const byDay = new Map();

  for (const h of hours || []) {
    if (!h?.dateKey) continue;
    if (!byDay.has(h.dateKey)) {
      byDay.set(h.dateKey, {
        dateKey: h.dateKey,
        hoursCount: 0,
        consensusTotal: 0,
        modelSums: {},
        modelHours: {},
      });
    }
    const bucket = byDay.get(h.dateKey);
    bucket.hoursCount += 1;
    bucket.consensusTotal += Number(h.snowfallIn) || 0;
    for (const mid of activeIds) {
      const mv = h.models?.[mid];
      if (mv && mv.snowfallIn != null) {
        bucket.modelSums[mid] = (bucket.modelSums[mid] || 0) + Number(mv.snowfallIn);
        bucket.modelHours[mid] = (bucket.modelHours[mid] || 0) + 1;
      }
    }
  }

  const out = {};
  for (const [dateKey, b] of byDay.entries()) {
    const minRequiredHrs = Math.max(1, Math.min(12, Math.floor(b.hoursCount * 0.6)));
    const totals = Object.entries(b.modelSums)
      .filter(([mid]) => (b.modelHours[mid] || 0) >= minRequiredHrs)
      .map(([, sum]) => Math.round(sum * 10) / 10)
      .sort((a, bVal) => a - bVal);

    const fallback = Math.round(b.consensusTotal * 10) / 10;
    if (!totals.length) {
      out[dateKey] = {
        dateKey,
        medianSnowIn: fallback,
        minSnowIn: fallback,
        maxSnowIn: fallback,
        modelCount: 0,
        confidence: 'Med',
      };
      continue;
    }

    const midIdx = Math.floor(totals.length / 2);
    const median =
      totals.length % 2 === 1
        ? totals[midIdx]
        : Math.round(((totals[midIdx - 1] + totals[midIdx]) / 2) * 10) / 10;
    const minSnowIn = totals[0];
    const maxSnowIn = totals[totals.length - 1];
    const spread = maxSnowIn - minSnowIn;
    const relSpread = median >= 1 ? spread / median : spread;
    const confidence =
      totals.length >= 2 && (spread >= 4.5 || (median >= 3 && relSpread >= 0.65))
        ? 'Wide Spread'
        : spread <= 2.2 || relSpread <= 0.35
          ? 'High'
          : 'Med';

    out[dateKey] = {
      dateKey,
      medianSnowIn: median,
      minSnowIn,
      maxSnowIn,
      modelCount: totals.length,
      confidence,
    };
  }
  return out;
}

/**
 * Analyze historical hourly telemetry for Rain -> Freeze crust cycles,
 * explicitly distinguishing exposed crust vs crust buried under fresh post-freeze snow.
 */
export function analyzeRainFreezeCycle(points = [], nowMs = Date.now(), lookbackHours = 48) {
  const cutoff = nowMs - lookbackHours * 3600_000;
  const slice = (points || [])
    .filter((p) => p && Number.isFinite(p.ts) && p.ts >= cutoff && p.ts <= nowMs + 3600_000)
    .sort((a, b) => a.ts - b.ts);

  const totalSnowIn = Math.round(slice.reduce((a, p) => a + (Number(p.snowfallIn) || 0), 0) * 10) / 10;
  const totalRainIn = Math.round(slice.reduce((a, p) => a + (Number(p.rainIn) || 0), 0) * 100) / 100;
  const maxGustMph = slice.length
    ? Math.round(Math.max(...slice.map((p) => Number(p.windGustMph ?? p.windMph) || 0)))
    : 0;

  const depthPts = slice.filter((p) => p.snowDepthIn != null);
  const firstDepthIn = depthPts.length ? depthPts[0].snowDepthIn : null;
  const latestDepthIn = depthPts.length ? depthPts[depthPts.length - 1].snowDepthIn : null;
  const deltaDepthIn =
    firstDepthIn != null && latestDepthIn != null
      ? Math.round((latestDepthIn - firstDepthIn) * 10) / 10
      : null;
  const latestTempF = [...slice].reverse().find((p) => p.tempF != null)?.tempF ?? null;

  let rainStartTs = null;
  let rainEndTs = null;
  let rainHours = 0;
  let maxRainTempF = null;
  for (const p of slice) {
    const isWetRain =
      (Number(p.rainIn) || 0) >= 0.04 ||
      ((Number(p.precipDeltaIn) || 0) >= 0.05 && p.tempF != null && p.tempF >= 33.5);
    if (isWetRain) {
      if (rainStartTs == null) rainStartTs = p.ts;
      rainEndTs = p.ts;
      rainHours += 1;
      if (p.tempF != null) maxRainTempF = maxRainTempF == null ? p.tempF : Math.max(maxRainTempF, p.tempF);
    }
  }

  const fmtTimeShort = (ts) => {
    if (!ts) return '';
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      weekday: 'short',
      hour: 'numeric',
    }).format(new Date(ts));
  };

  if (rainStartTs == null || (totalRainIn < 0.08 && rainHours < 2)) {
    const cleanVerdict = totalSnowIn >= 6 ? `✓ Powder Build (+${totalSnowIn}")` : totalSnowIn >= 1.5 ? `✓ Clean Snow (+${totalSnowIn}")` : '✓ Clean Snowpack';
    const shortVerdict = totalSnowIn >= 1.5 ? `✓ +${totalSnowIn}" clean` : '✓ Clean snow';
    return {
      state: 'clean',
      buried: true,
      hasRain: false,
      rainSpan: null,
      crustSpan: null,
      freezeUpTs: null,
      totalSnowIn,
      totalRainIn,
      postFreezeSnowIn: totalSnowIn,
      maxGustMph,
      latestDepthIn,
      deltaDepthIn,
      latestTempF,
      verdict: cleanVerdict,
      shortVerdict,
      verdictCls: 'green',
      diagnosis:
        totalSnowIn >= 1
          ? `Clean snow accumulation over the past ${lookbackHours >= 168 ? '7d' : `${lookbackHours}h`} (+${totalSnowIn}" snow, ${totalRainIn.toFixed(2)}" rain, peak ${maxGustMph} mph gusts) — no rain-then-freeze crust detected.`
          : `Dry, stable window over the past ${lookbackHours >= 168 ? '7d' : `${lookbackHours}h`} (${totalRainIn.toFixed(2)}" rain, peak ${maxGustMph} mph gusts) — no rain-then-freeze crust cycle detected.`,
    };
  }

  // Look for sub-freezing drop after wet rain starts (requiring rain to end or drop below 32°F after rainStartTs)
  let freezeUpTs = null;
  let minPostFreezeTempF = null;
  let postFreezeSnowIn = 0;
  let buriedAtTs = null;
  const lastTs = slice[slice.length - 1]?.ts || nowMs;

  for (const p of slice) {
    if (p.ts <= rainStartTs) continue;
    const stillHeavyRain = (Number(p.rainIn) || 0) >= 0.04 && p.tempF != null && p.tempF > 31.5;
    if (freezeUpTs == null && !stillHeavyRain && p.tempF != null && p.tempF <= 32) {
      freezeUpTs = p.ts;
    }
    if (freezeUpTs != null && p.ts >= freezeUpTs) {
      if (p.tempF != null) {
        minPostFreezeTempF = minPostFreezeTempF == null ? p.tempF : Math.min(minPostFreezeTempF, p.tempF);
      }
      postFreezeSnowIn += Number(p.snowfallIn) || 0;
      if (buriedAtTs == null && postFreezeSnowIn >= 3.0) {
        buriedAtTs = p.ts;
      }
    }
  }
  postFreezeSnowIn = Math.round(postFreezeSnowIn * 10) / 10;

  if (freezeUpTs == null) {
    return {
      state: 'wet-rain',
      buried: false,
      hasRain: true,
      rainSpan: [rainStartTs, Math.max(rainEndTs, rainStartTs + 3600_000)],
      crustSpan: null,
      freezeUpTs: null,
      totalSnowIn,
      totalRainIn,
      postFreezeSnowIn: 0,
      maxGustMph,
      latestDepthIn,
      deltaDepthIn,
      latestTempF,
      verdict: `⚠ Wet Rain (${totalRainIn.toFixed(2)}")`,
      shortVerdict: `⚠ ${totalRainIn.toFixed(1)}" rain`,
      verdictCls: 'orange',
      diagnosis: `Wet rain pulse (${totalRainIn.toFixed(2)}" from ${fmtTimeShort(rainStartTs)}–${fmtTimeShort(rainEndTs)}, up to ${maxRainTempF != null ? Math.round(maxRainTempF) : '—'}°F) — temperatures stayed above freezing so snow is wet/slushy (watch for refreeze overnight).`,
    };
  }

  const rainSpan = [rainStartTs, Math.max(rainEndTs, freezeUpTs)];

  if (postFreezeSnowIn >= 3.0) {
    const crustEnd = Math.max(freezeUpTs + 3600_000, buriedAtTs || lastTs);
    return {
      state: 'buried',
      buried: true,
      hasRain: true,
      rainSpan,
      crustSpan: [freezeUpTs, crustEnd],
      freezeUpTs,
      totalSnowIn,
      totalRainIn,
      postFreezeSnowIn,
      maxGustMph,
      latestDepthIn,
      deltaDepthIn,
      latestTempF,
      verdict: `✓ Crust Buried (+${postFreezeSnowIn}")`,
      shortVerdict: `✓ +${postFreezeSnowIn}" over crust`,
      verdictCls: 'green',
      diagnosis: `Crust Buried: ${totalRainIn.toFixed(2)}" rain (${fmtTimeShort(rainStartTs)}–${fmtTimeShort(rainEndTs)}) froze around ${fmtTimeShort(freezeUpTs)} (${minPostFreezeTempF != null ? Math.round(minPostFreezeTempF) : '—'}°F), then +${postFreezeSnowIn}" of fresh snow fell on top to cover the icy crust.`,
    };
  }

  if (postFreezeSnowIn >= 1.5) {
    return {
      state: 'thin-cover',
      buried: false,
      hasRain: true,
      rainSpan,
      crustSpan: [freezeUpTs, lastTs],
      freezeUpTs,
      totalSnowIn,
      totalRainIn,
      postFreezeSnowIn,
      maxGustMph,
      latestDepthIn,
      deltaDepthIn,
      latestTempF,
      verdict: `! Thin Cover (+${postFreezeSnowIn}")`,
      shortVerdict: `! +${postFreezeSnowIn}" thin cover`,
      verdictCls: 'yellow',
      diagnosis: `Rain→Freeze with Thin Cover: ${totalRainIn.toFixed(2)}" rain froze at ${fmtTimeShort(freezeUpTs)} (${minPostFreezeTempF != null ? Math.round(minPostFreezeTempF) : '—'}°F) followed by only +${postFreezeSnowIn}" fresh snow — skiable cushion with a firm crust underneath.`,
    };
  }

  return {
    state: 'exposed',
    buried: false,
    hasRain: true,
    rainSpan,
    crustSpan: [freezeUpTs, lastTs],
    freezeUpTs,
    totalSnowIn,
    totalRainIn,
    postFreezeSnowIn,
    maxGustMph,
    latestDepthIn,
    deltaDepthIn,
    latestTempF,
    verdict: '⚠ Exposed Refreeze Crust',
    shortVerdict: '⚠ Ice crust',
    verdictCls: 'red',
    diagnosis: `Exposed Rain→Freeze Crust: ${totalRainIn.toFixed(2)}" rain fell ${fmtTimeShort(rainStartTs)}–${fmtTimeShort(rainEndTs)}, froze hard at ${fmtTimeShort(freezeUpTs)} (${minPostFreezeTempF != null ? Math.round(minPostFreezeTempF) : '—'}°F), and only +${postFreezeSnowIn}" snow fell after — icy surface likely.`,
  };
}

/**
 * Evaluate freezing level relative to resort/trailhead base elevation for Option B gauges.
 */
export function describeFreezeVsTerrain(freezingLevelFt, baseElevFt, unitSystem = 'imperial') {
  if (freezingLevelFt == null || Number.isNaN(Number(freezingLevelFt))) {
    return {
      color: 'var(--muted)',
      tier: 'unknown',
      title: '32°F Freeze —',
      note: 'Forecast pending',
    };
  }
  const frz = Math.round(Number(freezingLevelFt));
  const deltaFt = frz - Math.round(Number(baseElevFt) || 3000);
  const fmtSigned = (dFt) => {
    const sign = dFt >= 0 ? '+' : '-';
    const absVal = Math.abs(dFt);
    if (unitSystem === 'metric') return `${sign}${Math.round(absVal * 0.3048).toLocaleString()} m`;
    return `${sign}${absVal.toLocaleString()} ft`;
  };
  const frzShort =
    unitSystem === 'metric'
      ? `0°C @ ${Math.round(frz * 0.3048).toLocaleString()} m`
      : `32°F @ ${(frz / 1000).toFixed(1)}k ft`;

  if (deltaFt <= -300) {
    return {
      color: 'var(--green)',
      tier: 'cold',
      title: frzShort,
      note: `All Snow (${fmtSigned(deltaFt)})`,
    };
  }
  if (deltaFt <= 350) {
    return {
      color: 'var(--yellow)',
      tier: 'mix',
      title: frzShort,
      note: `Mix near Base (${fmtSigned(deltaFt)})`,
    };
  }
  return {
    color: 'var(--red)',
    tier: 'rain',
    title: frzShort,
    note: `Above Base (${fmtSigned(deltaFt)})`,
  };
}

/**
 * Classify a route's drive time estimate into 4 traffic color tiers:
 * - 'normal'      (green):  live traffic, <= 6m delay and <= +12% over baseline
 * - 'slower'      (yellow): live traffic, 7-18m delay or +13%-30% slower than typical
 * - 'much_slower' (red):    live traffic, > 18m delay or > +30% slower than typical
 * - 'nodata'      (gray):   no live traffic data (OSRM / baseline estimate only)
 */
export function classifyDriveEta(route, baselineMin = 60) {
  const base = Math.max(
    15,
    Number(route?.historicDurationMin ?? route?.freeFlowDurationMin ?? baselineMin) || 60
  );
  const mins = Number(route?.durationMin);
  const hasLive = Boolean(route && route.isLiveTraffic && Number.isFinite(mins));

  if (!hasLive) {
    return {
      tier: 'nodata',
      badgeCls: 'neutral',
      etaCls: 'eta-nodata',
      color: 'var(--muted)',
      label: 'No traffic data',
      delayMin: null,
      deltaBaselineMin: null,
      title: 'Baseline estimate (no live traffic data)',
    };
  }

  const trafficDelay = Math.max(0, Number(route.trafficDelayMin) || 0);
  const deltaBaseline = Math.max(0, Math.round(mins - base));
  const effectiveDelay = Math.max(trafficDelay, deltaBaseline);
  const overPct = deltaBaseline / base;

  if (effectiveDelay > 18 || overPct > 0.3) {
    return {
      tier: 'much_slower',
      badgeCls: 'red',
      etaCls: 'eta-much-slower',
      color: 'var(--red)',
      label: 'Much slower than usual',
      delayMin: trafficDelay,
      deltaBaselineMin: deltaBaseline,
      title: `${mins} min live (${trafficDelay > 0 ? `+${trafficDelay}m traffic delay` : `+${deltaBaseline}m vs ~${base}m typical`})`,
    };
  }
  if (effectiveDelay > 6 || overPct > 0.12) {
    return {
      tier: 'slower',
      badgeCls: 'yellow',
      etaCls: 'eta-slower',
      color: 'var(--yellow)',
      label: 'Slower than usual',
      delayMin: trafficDelay,
      deltaBaselineMin: deltaBaseline,
      title: `${mins} min live (${trafficDelay > 0 ? `+${trafficDelay}m traffic delay` : `+${deltaBaseline}m vs ~${base}m typical`})`,
    };
  }
  return {
    tier: 'normal',
    badgeCls: 'green',
    etaCls: 'eta-normal',
    color: 'var(--green)',
    label: 'Normal drive time',
    delayMin: trafficDelay,
    deltaBaselineMin: deltaBaseline,
    title: `${mins} min live (normal traffic vs ~${base}m typical)`,
  };
}

const MONTH_MAP = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
  may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7,
  sep: 8, sept: 8, september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
};

function parseEmbeddedReportDateMs(text = '') {
  const m = String(text || '').match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2}),?\s+(20\d{2})\b/i
  );
  if (!m) return null;
  const mon = MONTH_MAP[m[1].toLowerCase()];
  const day = Number(m[2]);
  const yr = Number(m[3]);
  if (mon == null || !Number.isFinite(day) || !Number.isFinite(yr)) return null;
  // Noon Pacific (~20:00 UTC in winter) as a clean same-day anchor
  return Date.UTC(yr, mon, day, 20, 0, 0);
}

function getLatestReportSection(text = '') {
  const raw = String(text || '').replace(/\r\n?/g, '\n').trim();
  if (!raw) return '';
  // Stop before a second dated daily entry (e.g. Snoqualmie concatenates prior days below today's update)
  const dayHeadingRe =
    /\n\s*(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+20\d{2}/gi;
  let cutIdx = -1;
  let m;
  while ((m = dayHeadingRe.exec(raw)) !== null) {
    if (m.index > 30) {
      cutIdx = m.index;
      break;
    }
  }
  return (cutIdx > 0 ? raw.slice(0, cutIdx) : raw).slice(0, 1400);
}

function classifyOpsTopic(txt = '') {
  const hasPower = /\b(?:power\s+outage|outage|no\s+power|lost\s+power|power\s*lines?|diesel\s+backup|backup\s+power)\b/i.test(txt);
  const hasEarlyClose = /\b(?:will\s+(?:remain\s+)?close(?:d)?(?:\s+(?:early|today|at\s+\d))?|closing\s+(?:early\s+)?at\s+\d|close\s+at\s+\d{1,2}\s*(?::\d{2})?\s*[ap]\.?m\.?|early\s+clos(?:e|ure)|no\s+night\s+(?:skiing|ops))\b/i.test(txt);
  const hasClosedArea = /\b(?:remain\s+closed|closed\s+today\s+due\s+to|resort\s+(?:is\s+)?closed|operations?\s+(?:suspended|halted))\b/i.test(txt);
  const hasParking = /\b(?:parking\s+(?:passes?\s+)?(?:are\s+|is\s+)?sold\s+out|parking\s+(?:is\s+)?full|lots?\s+(?:are\s+)?(?:full|unplowed)|blocking\s+the\s+plow)\b/i.test(txt);
  const hasAvyHold = /\b(?:avalanche\s+(?:control|mitigation).{0,40}(?:halt|cancel|delay|close)|patrol\s+hold)\b/i.test(txt);
  const hasLiftHold = /\b(?:lift\s+(?:hold|outage|evacuation|broken|stuck)|wind\s+hold)\b/i.test(txt);

  if (hasPower && (hasEarlyClose || hasClosedArea)) return { topic: 'power', label: 'Power Outage & Early Close', severity: 'critical' };
  if (hasPower && hasParking) return { topic: 'power', label: 'Power Lines & Lot Blocked', severity: 'critical' };
  if (hasPower) return { topic: 'power', label: 'Power Outage', severity: 'critical' };
  if (hasEarlyClose) return { topic: 'closure', label: 'Early Close', severity: 'critical' };
  if (hasClosedArea) return { topic: 'closure', label: 'Area Closure', severity: 'critical' };
  if (hasAvyHold) return { topic: 'avalanche', label: 'Avalanche Control Hold', severity: 'warn' };
  if (hasParking) return { topic: 'parking', label: 'Parking / Lot Alert', severity: 'warn' };
  if (hasLiftHold) return { topic: 'ops', label: 'Lift / Wind Hold', severity: 'warn' };
  return null;
}

function isResolvedOpsSentence(txt = '') {
  return /\b(?:power\s+(?:is|has\s+been)\s+restored|fully\s+restored|back\s+open|reopened|normal\s+operations?\s+(?:tomorrow|resumed))\b/i.test(txt);
}

function firstSentenceCompact(text = '', maxLen = 168) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= maxLen) return clean;
  const sent = clean.match(/^.{24,}?[.!?](?=\s|$)/);
  if (sent && sent[0].length <= maxLen) return sent[0];
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

/**
 * Extract high-signal, non-stale critical operational alerts (power outages, early closures,
 * highway pass closures, blocked parking lots, avalanche-control halts, sold-out parking)
 * from official resort reports, XC grooming updates, WSDOT passes, and the active AI/Reddit briefing.
 * Strictly filters out stale multi-day-old posts, resolved notices ("power is restored"),
 * and duplicate plain NWS weather warnings already shown in the Weather Alerts strip.
 */
export function extractCriticalOpsAlerts({
  resorts = null,
  grooming = null,
  drive = null,
  intelBriefing = null,
  nowMs = Date.now(),
} = {}) {
  const alerts = [];
  const seen = new Set();
  const addUnique = (item) => {
    const key = `${item.spotId}|${item.topic}`;
    if (seen.has(key)) return;
    seen.add(key);
    alerts.push(item);
  };

  // 1) Active WSDOT highway pass closures (closed roads only — regular chain rules live on Drive)
  const passEntries = [
    { spotId: 'snoqualmie', tag: 'I-90 Snoqualmie Pass', p: drive?.passes?.snoqualmie },
    { spotId: 'stevens', tag: 'US-2 Stevens Pass', p: drive?.passes?.stevens },
  ];
  for (const { spotId, tag, p } of passEntries) {
    if (!p) continue;
    const combined = [p.roadCondition, p.eastbound, p.westbound].filter(Boolean).join(' · ');
    if (/\bclosed\b/i.test(combined) && !/\bopen\b/i.test(p.roadCondition || '')) {
      addUnique({
        spotId,
        topic: 'pass_closed',
        severity: 'critical',
        label: 'Highway Pass Closed',
        tag,
        source: 'WSDOT Live',
        text: firstSentenceCompact(combined, 165),
        priority: 1,
      });
    }
  }

  // 2) Official resort reports (only same-day / fresh <= 30h updates; ignore resolved notices)
  const resortList = [
    { spotId: 'snoqualmie', tag: 'Snoqualmie', r: resorts?.snoqualmie },
    { spotId: 'stevens', tag: 'Stevens Pass', r: resorts?.stevens },
  ];
  for (const { spotId, tag, r } of resortList) {
    const rep = r?.dailyReport;
    if (!rep?.text) continue;
    const latestSection = getLatestReportSection(rep.text);
    const embeddedMs =
      parseEmbeddedReportDateMs(rep.title) ?? parseEmbeddedReportDateMs(latestSection.slice(0, 140));
    const parsedDateIso = rep.dateIso ? Date.parse(rep.dateIso) : NaN;
    const fallbackUpdated = rep.updatedIso ? Date.parse(rep.updatedIso) : NaN;
    const reportMs = Number.isFinite(parsedDateIso)
      ? parsedDateIso
      : embeddedMs ?? (Number.isFinite(fallbackUpdated) ? fallbackUpdated : null);
    if (reportMs != null && nowMs - reportMs > 30 * 3600_000) continue;

    // Split into clean sentences and collect only active disruption lines
    const stripped = latestSection
      .replace(/^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),[^\n]*\n?/i, '')
      .replace(/^\s*(?:Morning|Noon|Afternoon|Midday|Evening|Operations)\s+Update\s*\n?/i, '');
    const sentences = stripped
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter((s) => s.length >= 12);

    const matched = [];
    for (const s of sentences) {
      if (isResolvedOpsSentence(s)) continue;
      if (classifyOpsTopic(s)) matched.push(s);
      if (matched.length >= 2) break;
    }
    if (matched.length) {
      const joined = matched.join(' ');
      const meta = classifyOpsTopic(joined) || { topic: 'ops', label: 'Operations Alert', severity: 'critical' };
      addUnique({
        spotId,
        topic: meta.topic,
        severity: meta.severity,
        label: meta.label,
        tag,
        source: 'Official Report',
        text: firstSentenceCompact(joined, 175),
        priority: 2,
      });
    }
  }

  // 3) Official XC grooming access/power-line disruptions (fresh <= 30h)
  const latestGroom = grooming?.reports?.[0];
  if (latestGroom?.text) {
    const gMs = latestGroom.timestampIso ? Date.parse(latestGroom.timestampIso) : NaN;
    if (!Number.isFinite(gMs) || nowMs - gMs <= 30 * 3600_000) {
      const gText = String(latestGroom.text).replace(/^UPDATE:\s*/i, '').trim();
      if (!isResolvedOpsSentence(gText)) {
        const meta = classifyOpsTopic(gText);
        if (meta && (meta.topic === 'power' || meta.topic === 'parking' || meta.topic === 'closure')) {
          addUnique({
            spotId: 'xc',
            topic: meta.topic,
            severity: meta.severity,
            label: meta.label,
            tag: 'Cabin / Crystal XC',
            source: 'Kongsbergers',
            text: firstSentenceCompact(gText, 170),
            priority: 3,
          });
        }
      }
    }
  }

  // 4) Active AI & Reddit briefing operational issues (only if briefing < 24h old; skip plain weather dupes)
  const genMs = intelBriefing?.generatedAt ? Date.parse(intelBriefing.generatedAt) : NaN;
  const briefingFresh = !Number.isFinite(genMs) || nowMs - genMs <= 24 * 3600_000;
  if (briefingFresh && Array.isArray(intelBriefing?.redditIssues)) {
    const spotLabelMap = { snoqualmie: 'Snoqualmie', stevens: 'Stevens Pass', xc: 'Cabin / Crystal XC' };
    for (const iss of intelBriefing.redditIssues) {
      const sev = String(iss.severity || '').toLowerCase();
      if (sev !== 'high' && sev !== 'medium') continue;
      const combined = `${iss.title || ''} ${iss.summary || ''}`;
      if (isResolvedOpsSentence(combined)) continue;
      const meta = classifyOpsTopic(combined);
      if (!meta) continue;
      // Skip items that are purely NWS weather warnings without a concrete ops topic (already in Weather Alerts)
      const spotId = iss.spotId === 'stevens' || iss.spotId === 'snoqualmie' || iss.spotId === 'xc' ? iss.spotId : 'snoqualmie';
      const sourceBits = [iss.subreddit || 'Reddit', iss.postedAgo].filter(Boolean).join(' · ');
      addUnique({
        spotId,
        topic: meta.topic,
        severity: sev === 'high' && meta.severity === 'critical' ? 'critical' : 'warn',
        label: meta.label,
        tag: spotLabelMap[spotId] || 'Resort',
        source: sourceBits || 'AI & Reddit',
        text: firstSentenceCompact(iss.summary || iss.title, 165),
        url: iss.url || null,
        priority: sev === 'high' ? 4 : 5,
      });
    }
  }

  return alerts.sort((a, b) => a.priority - b.priority).slice(0, 4);
}

/**
 * Always surface the paired Ski vs Snowboard recommendation alongside Snowskate.
 */
export function formatDisciplineLabel(pick) {
  if (!pick) return 'Hold / Wait';
  if (/^Snowskate$/i.test(String(pick.primary || '').trim())) {
    const pair = pick.secondary || 'Alpine Ski';
    return `Snowskate / ${pair}`;
  }
  return pick.primary || 'Hold / Wait';
}

/**
 * Classify sky cover into sunny / partly-cloudy / cloudy from Open-Meteo cloudCoverPct & weatherCode.
 */
export function classifySkyCondition({
  cloudCoverPct = null,
  weatherCode = null,
  snowfallIn = 0,
  rainIn = 0,
} = {}) {
  const snow = Number(snowfallIn) || 0;
  const rain = Number(rainIn) || 0;
  const cc = cloudCoverPct != null && Number.isFinite(Number(cloudCoverPct)) ? Number(cloudCoverPct) : null;
  const wc = weatherCode != null && Number.isFinite(Number(weatherCode)) ? Number(weatherCode) : null;

  if (snow >= 0.05 || rain >= 0.02 || (wc != null && wc >= 51)) {
    if (cc != null && cc < 55) return { state: 'partly-cloudy', label: 'Partly Cloudy' };
    return { state: 'cloudy', label: 'Cloudy' };
  }
  if (cc != null) {
    if (cc < 30) return { state: 'sunny', label: 'Sunny' };
    if (cc <= 70) return { state: 'partly-cloudy', label: 'Partly Cloudy' };
    return { state: 'cloudy', label: 'Cloudy' };
  }
  if (wc != null) {
    if (wc <= 1) return { state: 'sunny', label: 'Sunny' };
    if (wc === 2) return { state: 'partly-cloudy', label: 'Partly Cloudy' };
    return { state: 'cloudy', label: 'Cloudy' };
  }
  return { state: 'partly-cloudy', label: 'Partly Cloudy' };
}

function fmtShortPacificHour(iso) {
  if (!iso) return '';
  const p = getPacificParts(iso);
  const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  const ampm = p.hour < 12 ? 'AM' : 'PM';
  return `${h12} ${ampm}`;
}

/**
 * Summarize whether rain (and how heavy) is expected over the next 24h for Conditions At a Glance.
 * Intensity follows NWS hourly rainfall tiers:
 * - light:    peak < 0.10"/hr (total >= 0.02")
 * - moderate: peak 0.10"-0.29"/hr or total >= 0.30"
 * - heavy:    peak >= 0.30"/hr or total >= 0.75"
 */
export function summarizeUpcomingRain(hours = [], nowMs = Date.now(), windowHours = 24) {
  const list = Array.isArray(hours) ? hours : [];
  if (!list.length) {
    return {
      willRain: false,
      intensity: 'none',
      severity: 'ok',
      label: 'No rain (24h)',
      totalRainIn: 0,
      peakRainInHr: 0,
      rainHours: 0,
      mixHours: 0,
      rainingNow: false,
      firstRainIso: null,
      timingText: '',
    };
  }

  let slice = list.filter((h) => {
    const ts = Date.parse(h.timeIso || '');
    return Number.isFinite(ts) && ts >= nowMs - 3600_000 && ts <= nowMs + windowHours * 3600_000;
  });
  if (!slice.length) slice = list.slice(0, windowHours);

  let totalRainIn = 0;
  let peakRainInHr = 0;
  let rainHours = 0;
  let mixHours = 0;
  let firstRainIso = null;
  let rainingNow = false;

  slice.forEach((h, idx) => {
    const r = Math.max(0, Number(h.rainIn) || 0);
    const s = Math.max(0, Number(h.snowfallIn) || 0);
    const kind = classifyPrecipHour({ snowfallIn: s, rainIn: r, tempF: h.tempF });
    totalRainIn += r;
    if (r > peakRainInHr) peakRainInHr = r;
    const isWetRain = kind === 'rain' || r >= 0.02;
    const isMix = kind === 'mix';
    if (kind === 'rain' || (r >= 0.02 && !isMix)) rainHours++;
    if (isMix) mixHours++;
    if (isWetRain || isMix) {
      if (!firstRainIso) firstRainIso = h.timeIso || null;
      const ts = Date.parse(h.timeIso || '');
      if (idx === 0 || (Number.isFinite(ts) && Math.abs(ts - nowMs) <= 4500_000)) {
        rainingNow = true;
      }
    }
  });

  totalRainIn = Math.round(totalRainIn * 100) / 100;
  peakRainInHr = Math.round(peakRainInHr * 100) / 100;

  if (totalRainIn < 0.02 && rainHours === 0 && mixHours === 0) {
    return {
      willRain: false,
      intensity: 'none',
      severity: 'ok',
      label: 'No rain (24h)',
      totalRainIn: 0,
      peakRainInHr: 0,
      rainHours: 0,
      mixHours: 0,
      rainingNow: false,
      firstRainIso: null,
      timingText: '',
    };
  }

  const mixOnly = mixHours > 0 && rainHours === 0;
  let intensity = 'light';
  let severity = 'yellow';
  let label = mixOnly ? 'Light rain/snow mix' : 'Light rain';

  if (peakRainInHr >= 0.3 || totalRainIn >= 0.75) {
    intensity = 'heavy';
    severity = 'red';
    label = mixOnly ? 'Heavy rain/snow mix' : 'Heavy rain';
  } else if (peakRainInHr >= 0.1 || totalRainIn >= 0.3) {
    intensity = 'moderate';
    severity = 'orange';
    label = mixOnly ? 'Moderate rain/snow mix' : 'Moderate rain';
  }

  const timingText = rainingNow ? 'now' : firstRainIso ? `starts ${fmtShortPacificHour(firstRainIso)}` : 'next 24h';

  return {
    willRain: true,
    intensity,
    severity,
    label,
    totalRainIn,
    peakRainInHr,
    rainHours,
    mixHours,
    rainingNow,
    firstRainIso,
    timingText,
  };
}

/**
 * Build the next-24h hourly snow / rain / mix + sky-condition breakdown for the top of the Forecast tab.
 */
export function buildNext24hBreakdown(hours = [], nowMs = Date.now()) {
  const list = Array.isArray(hours) ? hours : [];
  let slice = list.filter((h) => {
    const ts = Date.parse(h.timeIso || '');
    return Number.isFinite(ts) && ts >= nowMs - 3600_000;
  }).slice(0, 24);
  if (!slice.length) slice = list.slice(0, 24);

  let totalSnowIn = 0;
  let totalRainIn = 0;
  let snowHours = 0;
  let mixHours = 0;
  let rainHours = 0;
  let maxSnowHr = 0;
  let maxRainHr = 0;
  const temps = [];

  const items = slice.map((h) => {
    const snow = Math.max(0, Number(h.snowfallIn) || 0);
    const rain = Math.max(0, Number(h.rainIn) || 0);
    const precipType = classifyPrecipHour({ snowfallIn: snow, rainIn: rain, tempF: h.tempF });
    const sky = classifySkyCondition({
      cloudCoverPct: h.cloudCoverPct,
      weatherCode: h.weatherCode,
      snowfallIn: snow,
      rainIn: rain,
    });
    totalSnowIn += snow;
    totalRainIn += rain;
    if (snow > maxSnowHr) maxSnowHr = snow;
    if (rain > maxRainHr) maxRainHr = rain;
    if (precipType === 'snow') snowHours++;
    else if (precipType === 'mix') mixHours++;
    else if (precipType === 'rain') rainHours++;
    const tempVal = h.tempF != null && Number.isFinite(Number(h.tempF)) ? Number(h.tempF) : null;
    if (tempVal != null) temps.push(tempVal);

    return {
      timeIso: h.timeIso,
      dateKey: h.dateKey,
      snowfallIn: Math.round(snow * 10) / 10,
      rainIn: Math.round(rain * 100) / 100,
      tempF: tempVal,
      freezingLevelFt: h.freezingLevelFt != null ? Number(h.freezingLevelFt) : null,
      cloudCoverPct: h.cloudCoverPct != null ? Number(h.cloudCoverPct) : null,
      precipType,
      sky,
    };
  });

  totalSnowIn = Math.round(totalSnowIn * 10) / 10;
  totalRainIn = Math.round(totalRainIn * 100) / 100;
  const avgTempF = temps.length ? Math.round((temps.reduce((a, b) => a + b, 0) / temps.length) * 10) / 10 : null;
  const minTempF = temps.length ? Math.round(Math.min(...temps) * 10) / 10 : null;
  const maxTempF = temps.length ? Math.round(Math.max(...temps) * 10) / 10 : null;

  let mixSummary = 'Dry';
  if (rainHours > 0 && snowHours > 0) mixSummary = 'Snow & Rain Mix';
  else if (mixHours > 0 && snowHours > 0) mixSummary = 'Snow + Mix';
  else if (mixHours > 0 && rainHours > 0) mixSummary = 'Rain + Mix';
  else if (rainHours > 0) mixSummary = 'Rain';
  else if (mixHours > 0) mixSummary = 'Wintry Mix';
  else if (snowHours > 0) mixSummary = 'All Snow';

  return {
    items,
    totalSnowIn,
    totalRainIn,
    snowHours,
    mixHours,
    rainHours,
    maxSnowHr,
    maxRainHr,
    avgTempF,
    minTempF,
    maxTempF,
    mixSummary,
    rainSummary: summarizeUpcomingRain(slice, nowMs, 24),
  };
}
