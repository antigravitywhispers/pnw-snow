// Pure domain logic for PNW Snow Hub (zero DOM dependencies, unit-tested).

export const ORIGIN_KIRKLAND = {
  name: 'Kirkland, WA',
  lat: 47.6769,
  lon: -122.2087,
};

export const VEHICLE_PROFILE = {
  name: 'Mazda CX-50',
  drivetrain: 'AWD',
  tires: 'Snow tires',
  carriesChains: true,
};

export const SPOTS = [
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
    baselineDriveMin: 100,
    baselineDistMi: 71,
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
    baselineDriveMin: 56,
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
    baselineDriveMin: 68,
    baselineDistMi: 63,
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
    baselineDriveMin: 66,
    baselineDistMi: 60,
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
    baselineDriveMin: 59,
    baselineDistMi: 54,
    links: {
      parks: 'https://parks.wa.gov/find-sno-parks/hyak-sno-park',
      grooming: 'https://www.kongsbergers.org/GroomingReport.html',
      wsdot: 'https://wsdot.com/travel/real-time/mountainpasses/snoqualmie',
    },
  },
];

export const SPOT_MAP = Object.fromEntries(SPOTS.map((s) => [s.id, s]));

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
 */
export function evaluatePassAccess(spotId, dateInput) {
  const spot = SPOT_MAP[spotId] || SPOTS[0];
  const p = getPacificParts(dateInput);
  const { dateKey, dow, hour } = p;
  const holiday = HOLIDAY_NAMES[dateKey] || null;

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
    // Mon/Tue usually day-only (except holiday week Dec 26-31).
    const isHolidayWeek = dateKey >= '2026-12-26' && dateKey <= '2027-01-01';
    const likelyNightOps = dow === 0 || dow >= 3 || isHolidayWeek;

    if (!isPeak) {
      return {
        spotId,
        passName: spot.passName,
        status: 'all-day',
        severity: 'ok',
        badge: 'Valid All Day',
        windowText: likelyNightOps ? '9:00 AM – 10:00 PM (day + night)' : '9:00 AM – 4:00 PM (daytime)',
        dayAllowed: true,
        nightAllowed: likelyNightOps,
        isPeakRestricted: false,
        holiday,
        reminder: likelyNightOps
          ? 'Off-peak day — Select Pass works all day including backside + night ops.'
          : 'Off-peak weekday — Select Pass works all day (9 AM–4 PM). Note: Mon/Tue typically have no night ops.',
      };
    }

    if (!likelyNightOps) {
      return {
        spotId,
        passName: spot.passName,
        status: 'blackout-no-night',
        severity: 'danger',
        badge: 'Day Blackout · Verify Night Ops',
        windowText: 'Restricted 9:00 AM – 3:00 PM · Holiday Mon rarely runs night ops',
        dayAllowed: false,
        nightAllowed: false,
        isPeakRestricted: true,
        holiday,
        reminder: `${holiday || 'Peak Monday'} blackout (9 AM–3 PM), and Mondays typically don't run night skiing — consider Friday or XC instead.`,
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
  const likelyNightOps = dow === 0 || dow >= 3 || isHolidayWeek; // West/Central Wed-Sun typically

  if (!isPeak) {
    return {
      spotId,
      passName: spot.passName,
      status: 'all-day',
      severity: 'ok',
      badge: 'Valid All Day',
      windowText: 'All areas (West, Central, East, Alpental) — check area hours',
      dayAllowed: true,
      nightAllowed: likelyNightOps,
      isPeakRestricted: false,
      holiday,
      reminder:
        dow === 1 || dow === 2
          ? 'Off-Peak Pass valid all day! Double-check Summit West / Central / Alpental Mon–Tue open schedule before heading up.'
          : 'Off-Peak Pass valid all day across all base areas (West, Central, East, Alpental).',
    };
  }

  const beforeCutoff = hour < 15;
  return {
    spotId,
    passName: spot.passName,
    status: likelyNightOps ? 'night-only' : 'blackout-no-night',
    severity: likelyNightOps ? 'warn' : 'danger',
    badge: likelyNightOps ? 'After 3 PM Only' : 'Day Blackout (Check Night Hours)',
    windowText: 'Restricted 9:00 AM – 3:00 PM · Valid 3:00 PM+ (West/Central/Alpental night ops)',
    dayAllowed: false,
    nightAllowed: likelyNightOps,
    isPeakRestricted: true,
    holiday,
    reminder: !likelyNightOps
      ? `${holiday || 'Peak Monday'} restricted 9 AM–3 PM — verify if Summit West/Central runs holiday night skiing after 3 PM.`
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
      chipLabel: `Red Alert · ${openPct}% Open`,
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
      chipLabel: `Limited · ${openPct}% Open`,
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
      chipLabel: `Partial Closures · ${openPct}%`,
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
    chipLabel: '100% ≤1♦ Open',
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
      secondary: tempF >= 34 && rain24 < 0.3 ? 'Snowskate' : null,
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
    return {
      primary: 'Snowskate',
      secondary: 'Snowboard',
      verdict: 'Light Powder',
      tier: 'great',
      score: 84,
      reason: `${snow24.toFixed(1)}" light powder — forgiving cushion for Snowskating or playful Boarding.`,
    };
  }

  if (tempF >= 34 && rain24 < 0.1) {
    return {
      primary: 'Snowskate',
      secondary: 'Snowboard',
      verdict: 'Soft / Slush',
      tier: 'good',
      score: 76,
      reason: `Soft ${Math.round(tempF)}°F spring slush — forgiving falls for Snowskating.`,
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
        discipline: pick.primary,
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
export const CLIENT_CACHE_VERSION = 1;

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
