// Deterministic offline ?demo=1 scenarios & crisp synthetic preview cam SVGs.

function svgCamDataUri(title, subtitle, skyTop, skyBot, snowColor, badgeText) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${skyTop}"/>
        <stop offset="100%" stop-color="${skyBot}"/>
      </linearGradient>
    </defs>
    <rect width="640" height="360" fill="url(#sky)"/>
    <path d="M0 245 L110 140 L215 205 L350 98 L475 182 L565 130 L640 198 L640 360 L0 360 Z" fill="#334e68" opacity="0.72"/>
    <path d="M0 280 L165 190 L290 250 L435 162 L570 232 L640 205 L640 360 L0 360 Z" fill="${snowColor}"/>
    <g fill="#ffffff" opacity="0.72">
      <circle cx="90" cy="70" r="3"/><circle cx="170" cy="110" r="2.5"/><circle cx="260" cy="58" r="3"/>
      <circle cx="380" cy="84" r="2.5"/><circle cx="490" cy="64" r="3.5"/><circle cx="560" cy="108" r="2"/>
    </g>
    <rect x="16" y="16" width="150" height="28" rx="8" fill="#0b161f" fill-opacity="0.72"/>
    <text x="28" y="35" fill="#7dd3fc" font-family="system-ui,sans-serif" font-size="13" font-weight="700">${badgeText}</text>
    <rect x="0" y="294" width="640" height="66" fill="#07111a" fill-opacity="0.62"/>
    <text x="20" y="324" fill="#ffffff" font-family="system-ui,sans-serif" font-size="20" font-weight="700">${title}</text>
    <text x="20" y="346" fill="#cbd5e1" font-family="system-ui,sans-serif" font-size="13">${subtitle}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function buildForecastHours(baseDateIso, pattern) {
  const startMs = Date.parse(baseDateIso);
  const hours = [];
  const byDay = new Map();
  for (let i = 0; i < 168; i++) {
    const ms = startMs + i * 3600_000;
    const iso = new Date(ms).toISOString();
    const pParts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hour12: false,
    }).formatToParts(new Date(ms));
    const pm = Object.fromEntries(pParts.map((p) => [p.type, p.value]));
    const dateKey = `${pm.year}-${pm.month}-${pm.day}`;
    const hourOfDay = Number(pm.hour === '24' ? 0 : pm.hour);
    const dayIdx = Math.floor(i / 24);
    const cfg = pattern(dayIdx, hourOfDay, i);

    const hrrr = i < 48 ? {
      snowfallIn: Math.max(0, Math.round((cfg.snow * 1.12) * 10) / 10),
      rainIn: cfg.rain,
      tempF: Math.round((cfg.temp - 0.6) * 10) / 10,
      freezingLevelFt: Math.round(cfg.freeze - 120),
      windMph: Math.round(cfg.wind * 1.05),
      windGustMph: Math.round(cfg.gust * 1.08),
    } : null;
    const ecmwf = {
      snowfallIn: Math.max(0, Math.round((cfg.snow * 0.95) * 10) / 10),
      rainIn: cfg.rain,
      tempF: Math.round((cfg.temp + 0.4) * 10) / 10,
      freezingLevelFt: Math.round(cfg.freeze + 90),
      windMph: Math.round(cfg.wind * 0.96),
      windGustMph: Math.round(cfg.gust * 0.95),
    };
    const gfs = {
      snowfallIn: Math.max(0, Math.round((cfg.snow * 1.04) * 10) / 10),
      rainIn: cfg.rain,
      tempF: Math.round(cfg.temp * 10) / 10,
      freezingLevelFt: Math.round(cfg.freeze),
      windMph: Math.round(cfg.wind),
      windGustMph: Math.round(cfg.gust),
    };
    const hrdps = i < 48 ? {
      snowfallIn: Math.max(0, Math.round((cfg.snow * 0.9) * 10) / 10),
      rainIn: cfg.rain,
      tempF: Math.round((cfg.temp - 0.3) * 10) / 10,
      freezingLevelFt: Math.round(cfg.freeze - 60),
      windMph: Math.round(cfg.wind * 1.02),
      windGustMph: Math.round(cfg.gust * 1.04),
    } : null;

    const models = { ecmwf_ifs: ecmwf, gfs_global: gfs };
    if (hrrr) models.gfs_hrrr = hrrr;
    if (hrdps) models.gem_hrdps_continental = hrdps;

    const row = {
      timeIso: iso,
      dateKey,
      snowfallIn: Math.round(cfg.snow * 10) / 10,
      rainIn: Math.round(cfg.rain * 100) / 100,
      tempF: Math.round(cfg.temp * 10) / 10,
      freezingLevelFt: Math.round(cfg.freeze),
      windMph: Math.round(cfg.wind),
      windGustMph: Math.round(cfg.gust),
      cloudCoverPct: cfg.cloud != null ? Math.round(cfg.cloud) : cfg.snow > 0 || cfg.rain > 0 ? 92 : 28,
      weatherCode: cfg.rain >= 0.05 ? 63 : cfg.snow >= 0.1 ? 73 : (cfg.cloud ?? 28) < 30 ? 0 : (cfg.cloud ?? 28) <= 70 ? 2 : 3,
      models,
    };
    hours.push(row);

    if (!byDay.has(dateKey)) {
      byDay.set(dateKey, { dateKey, snowIn: 0, rainIn: 0, temps: [], freezes: [], winds: [], clouds: [], maxWindGustMph: 0, sawRain: false, hadRainThenFreeze: false });
    }
    const d = byDay.get(dateKey);
    d.snowIn += row.snowfallIn;
    d.rainIn += row.rainIn;
    d.temps.push(row.tempF);
    d.freezes.push(row.freezingLevelFt);
    d.winds.push(row.windMph);
    d.clouds.push(row.cloudCoverPct);
    d.maxWindGustMph = Math.max(d.maxWindGustMph, row.windGustMph);
    if (row.rainIn >= 0.08) d.sawRain = true;
    if (d.sawRain && row.tempF <= 30) d.hadRainThenFreeze = true;
  }

  const daily = [...byDay.values()].map((d) => ({
    dateKey: d.dateKey,
    snowIn: Math.round(d.snowIn * 10) / 10,
    rainIn: Math.round(d.rainIn * 100) / 100,
    tempAvgF: Math.round((d.temps.reduce((a, b) => a + b, 0) / d.temps.length) * 10) / 10,
    tempMinF: Math.min(...d.temps),
    tempMaxF: Math.max(...d.temps),
    avgFreezingFt: Math.round(d.freezes.reduce((a, b) => a + b, 0) / d.freezes.length),
    avgWindMph: Math.round((d.winds.reduce((a, b) => a + b, 0) / d.winds.length) * 10) / 10,
    maxWindGustMph: d.maxWindGustMph,
    avgCloudCoverPct: Math.round(d.clouds.reduce((a, b) => a + b, 0) / d.clouds.length),
    hadRainThenFreeze: d.hadRainThenFreeze,
  }));

  return { hours, daily };
}

function buildPastHistory(nowIso, scenario) {
  const nowMs = Date.parse(nowIso);
  const makeStation = (id, spotId, name, shortName, elevFt, color, baseDepth, tempShift, snowScale) => {
    const points = [];
    let depth = baseDepth;
    let cumPrecip = 20.0;
    for (let h = 168; h >= 0; h--) {
      const ts = nowMs - h * 3600_000;
      const timeIso = new Date(ts).toISOString();
      const isRainScenario = scenario === 'rain_slush_alert';
      const rainPulse = isRainScenario
        ? h <= 30 && h >= 14 ? 0.16 : 0
        : h <= 56 && h >= 46 ? 0.09 : 0;
      const snowPulse = isRainScenario
        ? h > 40 && h < 54 ? 0.25 : 0
        : h <= 24 ? 0.55 * snowScale : h <= 36 ? 0.25 * snowScale : 0.04;
      const tempF = isRainScenario
        ? (h <= 28 ? 35.5 : 30.5) + tempShift + Math.sin(h / 4) * 1.4
        : (h <= 28 ? 26.5 : h <= 56 ? 32.8 : 27.5) + tempShift + Math.sin(h / 4) * 1.8;
      const windMph = (h <= 18 ? 16 : 9) + Math.abs(Math.sin(h / 5) * 8);
      const windGustMph = windMph + (h <= 18 ? 14 : 6);
      depth = Math.max(12, Math.round((depth + snowPulse * 0.5 - rainPulse * 1.2) * 10) / 10);
      const precipDeltaIn = Math.round((rainPulse + snowPulse * 0.1) * 100) / 100;
      cumPrecip = Math.round((cumPrecip + precipDeltaIn) * 100) / 100;
      points.push({
        timeIso,
        ts,
        snowDepthIn: depth,
        snowfallIn: Math.round(snowPulse * 10) / 10,
        rainIn: Math.round(rainPulse * 100) / 100,
        precipIn: precipDeltaIn,
        precipDeltaIn,
        tempF: Math.round(tempF * 10) / 10,
        windMph: Math.round(windMph),
        windGustMph: Math.round(windGustMph),
        sweIn: Math.round(depth * 0.24 * 10) / 10,
        cumPrecipIn: cumPrecip,
      });
    }
    const latest = points[points.length - 1];
    const roll = (hrs) => {
      const slice = points.slice(-hrs);
      let sawRain = false;
      let hadRainThenFreeze = false;
      for (const p of slice) {
        if (p.rainIn >= 0.06) sawRain = true;
        if (sawRain && p.tempF <= 30) hadRainThenFreeze = true;
      }
      return {
        snowIn: Math.round(slice.reduce((a, p) => a + p.snowfallIn, 0) * 10) / 10,
        rainIn: Math.round(slice.reduce((a, p) => a + p.rainIn, 0) * 100) / 100,
        maxWindGustMph: Math.max(...slice.map((p) => p.windGustMph)),
        hadRainThenFreeze,
      };
    };
    return {
      id,
      spotId,
      name,
      shortName,
      elevFt,
      color,
      latest,
      points,
      roll24h: roll(24),
      roll48h: roll(48),
      roll72h: roll(72),
      roll7d: roll(168),
    };
  };

  const sn = makeStation('672:WA:SNTL', 'snoqualmie', 'Olallie Meadows (Snoqualmie)', 'Snoqualmie (Olallie)', 4010, '#7c3aed', 34, 0.2, 1.0);
  const st = makeStation('791:WA:SNTL', 'stevens', 'Stevens Pass SNOTEL', 'Stevens SNOTEL', 3940, '#0284c7', 42, -1.5, 1.35);
  const xc = makeStation('788:WA:SNTL', 'cabin_creek', 'Stampede Pass (Cabin Creek / Crystal)', 'Stampede (XC)', 3850, '#059669', 29, 0.8, 0.8);
  return {
    fetchedAtIso: nowIso,
    snotel: [sn, st, xc],
    weatherHistory: { snoqualmie: sn, stevens: st, cabin_creek: xc },
    errors: [],
  };
}

export const DEMO_SCENARIOS = [
  { id: 'powder_weekend', label: 'Storm Sat (Dec 19)' },
  { id: 'monday_groomed', label: 'Off-Peak Mon (Firm)' },
  { id: 'rain_slush_alert', label: 'Warm Rain / Slush' },
];

export function getDemoBundle(scenario = 'powder_weekend') {
  const nowIso =
    scenario === 'monday_groomed'
      ? '2026-12-21T18:30:00Z' // Mon Dec 21 10:30 AM PST (off-peak weekday!)
      : scenario === 'rain_slush_alert'
        ? '2027-01-18T19:00:00Z' // Mon Jan 18 MLK Day blackout + warm rain/slush!
        : '2026-12-19T19:30:00Z'; // Sat Dec 19 11:30 AM PST (storm weekend!)

  const isStorm = scenario === 'powder_weekend';
  const isMon = scenario === 'monday_groomed';
  const isRain = scenario === 'rain_slush_alert';

  const stevensCams = [
    {
      id: 'stevens-ots-24794',
      spotId: 'stevens',
      title: 'Stevens Pass · Courtyard Base',
      kind: 'image',
      imageUrl: svgCamDataUri(
        'Stevens Pass · Courtyard Base',
        isStorm ? 'Heavy snow · 26°F · 14" overnight' : isMon ? 'Bluebird groomers · 24°F' : 'Soft wet snow · 36°F',
        isMon ? '#0369a1' : '#334155',
        isMon ? '#bae6fd' : '#94a3b8',
        '#f1f5f9',
        'STEVENS LIVE'
      ),
      sourceUrl: 'https://www.stevenspass.com/the-mountain/mountain-conditions/mountain-cams.aspx',
      featuredGroup: 'stevens',
    },
    {
      id: 'stevens-ots-24793',
      spotId: 'stevens',
      title: 'Stevens Pass · Jupiter (Backside)',
      kind: 'image',
      imageUrl: svgCamDataUri(
        'Stevens Pass · Jupiter (Backside)',
        isStorm ? 'Deep powder · Wind hold watch' : 'Backside open · Crisp visibility',
        '#1e3a5f',
        '#7dd3fc',
        '#e2e8f0',
        'BACKSIDE'
      ),
      sourceUrl: 'https://www.stevenspass.com/the-mountain/mountain-conditions/mountain-cams.aspx',
    },
    {
      id: 'stevens-ots-24792',
      spotId: 'stevens',
      title: 'Stevens Pass · Snow Stake',
      kind: 'image',
      imageUrl: svgCamDataUri(
        'Stevens Pass · Snow Stake',
        isStorm ? '16" on the stake since 4 PM' : isMon ? '2" light dusting' : 'Settling snowpack · 35°F',
        '#0f172a',
        '#475569',
        '#ffffff',
        'SNOW STAKE'
      ),
      sourceUrl: 'https://www.stevenspass.com/the-mountain/mountain-conditions/mountain-cams.aspx',
    },
  ];

  const snoqCams = [
    {
      id: 'snoq-demo-west',
      spotId: 'snoqualmie',
      title: 'Snoqualmie · Summit West Base',
      kind: 'image',
      imageUrl: svgCamDataUri(
        'Summit at Snoqualmie · West Base',
        isStorm ? '12" fresh · Opening tomorrow 9 AM' : isMon ? 'Fresh corduroy · All-day Off-Peak' : 'Soft spring slush · 36°F',
        isMon ? '#0284c7' : '#334155',
        isMon ? '#e0f2fe' : '#cbd5e1',
        '#f8fafc',
        'SNOQUALMIE LIVE'
      ),
      sourceUrl: 'https://www.summitatsnoqualmie.com/mountain-report#webcams',
      featuredGroup: 'snoqualmie',
    },
    {
      id: 'snoq-demo-central',
      spotId: 'snoqualmie',
      title: 'Snoqualmie · Summit Central Top',
      kind: 'image',
      imageUrl: svgCamDataUri(
        'Summit Central · Top Terminal',
        isStorm ? 'Snowing steadily · 27°F' : 'Clear ridge · Fast groomers',
        '#1e293b',
        '#64748b',
        '#f1f5f9',
        'CENTRAL TOP'
      ),
      sourceUrl: 'https://www.summitatsnoqualmie.com/mountain-report#webcams',
    },
  ];

  const wsdotCams = [
    {
      id: 'wsdot-us2-lodge',
      spotId: 'stevens',
      corridor: 'US-2',
      title: 'US 2 at MP 64.3: West Stevens Pass - Ski Lodge',
      kind: 'image',
      imageUrl: svgCamDataUri(
        'WSDOT US-2 · Stevens Pass Ski Lodge',
        isStorm ? 'Compact snow & ice · Chains req except AWD' : 'Bare & wet · Clear pass',
        '#334155',
        '#94a3b8',
        '#e2e8f0',
        'WSDOT US-2'
      ),
      sourceUrl: 'https://wsdot.com/travel/real-time/mountainpasses/stevens',
    },
    {
      id: 'wsdot-i90-summit',
      spotId: 'snoqualmie',
      corridor: 'I-90',
      title: 'I-90 at MP 52: Snoqualmie Summit',
      kind: 'image',
      imageUrl: svgCamDataUri(
        'WSDOT I-90 · Snoqualmie Summit',
        isStorm ? 'Bare & wet with slush · Traction advised' : 'Clear highway · No restrictions',
        '#1e3a5f',
        '#94a3b8',
        '#f1f5f9',
        'WSDOT I-90'
      ),
      sourceUrl: 'https://wsdot.com/travel/real-time/mountainpasses/snoqualmie',
    },
    {
      id: 'wsdot-i90-hyak',
      spotId: 'hyak',
      corridor: 'I-90',
      title: 'I-90 at MP 55.1: Hyak',
      kind: 'image',
      imageUrl: svgCamDataUri(
        'WSDOT I-90 · Hyak / Exit 54',
        isStorm ? 'Snow flurries · Roadway slushy' : 'Cold dry pavement · 28°F',
        '#334155',
        '#64748b',
        '#f8fafc',
        'WSDOT HYAK'
      ),
      sourceUrl: 'https://wsdot.com/travel/real-time/mountainpasses/snoqualmie',
    },
    {
      id: 'wsdot-i90-easton',
      spotId: 'cabin_creek',
      corridor: 'I-90',
      title: 'I-90 at MP 70.6: Easton / Near Cabin Creek',
      kind: 'image',
      imageUrl: svgCamDataUri(
        'WSDOT I-90 · Easton / Cabin Creek',
        isStorm ? 'Snowing at Exit 63 · Soft base' : 'Dry road · Crisp 26°F',
        '#1e293b',
        '#94a3b8',
        '#f1f5f9',
        'WSDOT XC'
      ),
      sourceUrl: 'https://wsdot.com/travel/real-time/mountainpasses/snoqualmie',
    },
  ];

  // Snoqualmie trails across West/Central/East/Alpental (explicitly including double-black "expert" to prove exclusion!)
  const snoqTrails = [
    { name: 'Pacific Crest', area: 'Summit West', status: isStorm ? 'Closed' : 'Open', difficulty: 'intermediate', groomed: !isStorm },
    { name: 'Wildside', area: 'Summit West', status: isStorm ? 'Closed' : 'Open', difficulty: 'advanced', groomed: false },
    { name: 'Dodge Ridge', area: 'Summit West', status: isMon ? 'Open' : 'Closed', difficulty: 'novice', groomed: isMon },
    { name: 'Alpine', area: 'Summit Central', status: isMon ? 'Open' : 'Closed', difficulty: 'intermediate', groomed: isMon },
    { name: 'Triple 60', area: 'Summit Central', status: isMon ? 'Open' : 'Closed', difficulty: 'advanced', groomed: false },
    { name: 'Silver Fir Run', area: 'Summit Central', status: isMon ? 'Open' : 'Closed', difficulty: 'intermediate', groomed: isMon },
    { name: 'International', area: 'Alpental', status: isMon ? 'Open' : 'Closed', difficulty: 'advanced', groomed: false },
    { name: 'Adrenaline (Double Black)', area: 'Alpental', status: 'Closed', difficulty: 'expert', groomed: false },
    { name: 'Snake Dance (Double Black)', area: 'Alpental', status: 'Closed', difficulty: 'expert', groomed: false },
  ];
  const snoqLifts = [
    { name: 'Pacific Crest Express', area: 'Summit West', status: isStorm ? 'Closed' : 'Open' },
    { name: 'Wildside', area: 'Summit West', status: isStorm ? 'Closed' : 'Open' },
    { name: 'Central Express', area: 'Summit Central', status: isMon ? 'Open' : 'Closed' },
    { name: 'Silver Fir Express', area: 'Summit Central', status: isMon ? 'Open' : 'Closed' },
    { name: 'Armstrong Express', area: 'Alpental', status: isMon ? 'Open' : 'Closed' },
    { name: 'Edelweiss (Chair 2)', area: 'Alpental', status: isMon ? 'Closed' : 'Closed' },
  ];

  const resortsData = {
    fetchedAtIso: nowIso,
    resorts: {
      stevens: {
        id: 'stevens',
        name: 'Stevens Pass',
        updatedIso: nowIso,
        resortStatus: 'Open',
        closesAt: isStorm ? '10 PM' : '4 PM',
        closeTime24: isStorm ? '22:00' : '16:00',
        nightOpsToday: isStorm,
        snow24In: isStorm ? 16.0 : isMon ? 1.5 : 0.0,
        snow48In: isStorm ? 24.0 : isMon ? 12.0 : 2.0,
        snow72In: isStorm ? 31.0 : isMon ? 22.0 : 5.0,
        baseDepthIn: isStorm ? 58 : 62,
        summitDepthIn: isStorm ? 72 : 76,
        liftsOpen: isStorm ? 6 : isMon ? 12 : 9,
        liftsTotal: 14,
        runsOpen: isStorm ? 27 : isMon ? 50 : 38,
        runsTotal: 57,
        backsideNote: isStorm
          ? 'Backside (Southern Cross / Jupiter) delayed for avalanche control; frontside night ops 3–10 PM.'
          : 'Backside Mill Valley open daytime (9 AM–3:30 PM); Select Pass valid all day off-peak.',
        dailyReport: {
          title: 'Stevens Pass Daily Mountain Report',
          updatedIso: nowIso,
          text: isStorm
            ? '16" of storm snow in 24h! Patrol is actively mitigating upper bowls and backside terrain. Frontside express lifts spinning with deep turns; night ops scheduled 3–10 PM.'
            : isMon
              ? 'Crisp cold air settled over the pass after the weekend storm. Groomers laid down velvety corduroy across Skyline, Hogsback, and Daisy; backside open!'
              : 'Warm pineapple express pushed rain to pass level overnight. Soft spring slush on lower mountain; firmer surfaces above 5,000 ft.',
          url: 'https://www.stevenspass.com/the-mountain/mountain-conditions/weather-report.aspx',
        },
        source: 'Demo · Stevens Pass',
      },
      snoqualmie: {
        id: 'snoqualmie',
        name: 'Summit at Snoqualmie',
        updatedIso: nowIso,
        resortStatus: isStorm ? 'Closed' : 'Open',
        closesAt: isStorm ? null : '4 PM',
        closeTime24: isStorm ? null : '16:00',
        nightOpsToday: false,
        snow24In: isStorm ? 12.0 : isMon ? 1.0 : 0.0,
        snow48In: isStorm ? 16.0 : isMon ? 11.0 : 1.0,
        snow72In: isStorm ? 21.0 : isMon ? 18.0 : 3.0,
        baseDepthIn: isStorm ? 28 : 34,
        summitDepthIn: isStorm ? 72 : 76,
        alpentalSnow24In: isStorm ? 18.0 : isMon ? 2.0 : 0.0,
        liftsOpen: isStorm ? 0 : isMon ? 5 : 2,
        liftsTotal: 6,
        runsOpen: isStorm ? 0 : isMon ? 7 : 2,
        runsTotal: 9,
        lifts: snoqLifts,
        trails: snoqTrails,
        areas: [
          { name: 'Summit West', isAlpineArea: true, liftsOpen: isStorm ? 0 : 2, liftsTotal: 2, eligibleTrailsOpen: isStorm ? 0 : 3, eligibleTrailsTotal: 3 },
          { name: 'Summit Central', isAlpineArea: true, liftsOpen: isMon ? 2 : 0, liftsTotal: 2, eligibleTrailsOpen: isMon ? 3 : 0, eligibleTrailsTotal: 3 },
          { name: 'Alpental', isAlpineArea: true, liftsOpen: isMon ? 1 : 0, liftsTotal: 2, eligibleTrailsOpen: isMon ? 1 : 0, eligibleTrailsTotal: 1 },
          { name: 'Summit East', isAlpineArea: true, liftsOpen: 0, liftsTotal: 3, eligibleTrailsOpen: 0, eligibleTrailsTotal: 24 },
        ],
        dailyReport: {
          title: 'Summit at Snoqualmie Mountain Report',
          updatedIso: nowIso,
          text: isStorm
            ? "We've received 12\" of snow at pass level in the last 12 hours! Season opens TOMORROW at Summit West (Pacific Crest & Little Thunder 9am–4pm, Wildside goal)."
            : isMon
              ? 'Summit West, Central, and Alpental base spinning with crisp groomed corduroy and cold 27°F snow! Off-Peak Pass valid all day today.'
              : 'Mild temperatures and rain showers overnight softened West & Central into wet spring slush; double-check hours before heading up.',
          url: 'https://www.summitatsnoqualmie.com/mountain-report',
        },
        source: 'Demo · Summit ReportPal',
      },
    },
    grooming: {
      updatedLabel: isMon ? 'as of Monday, Dec 21' : isRain ? 'as of Monday, Jan 18' : 'as of Saturday, Dec 19',
      cabinCreekTrails: [
        { name: 'The Road', status: isMon ? 'Groomed Skate + Classic' : '' },
        { name: 'Berg Loop', status: isMon ? 'Groomed Skate + Classic' : '' },
        { name: 'Viking Loop', status: isMon ? 'Groomed Classic' : '' },
        { name: 'Amabilis (to Y)', status: isMon ? 'Rolled & Tracked' : '' },
        { name: 'Amabilis (top)', status: '' },
        { name: 'South Loop', status: isMon ? 'Rolled' : '' },
        { name: 'Ozbaldy', status: '' },
      ],
      erlingStordahlTrails: [
        { name: 'Trollhaugen Trails', status: isMon ? 'Groomed Skate + Classic' : '' },
        { name: 'Challenge Loop', status: isMon ? 'Groomed Classic' : '' },
      ],
      reports: [
        {
          timestampLabel: isMon ? 'Monday, Dec 21, 2026 5:45 am PST' : isRain ? 'Monday, Jan 18, 2027 6:10 am PST' : 'Saturday, Dec 19, 2026 4:36 am PST',
          timestampIso: nowIso,
          text: isMon
            ? 'Cold 25°F temps overnight set up firm corduroy! Freshly groomed skate lane and crisp classic tracks across The Road, Berg Loop, Viking Loop, and Erling Stordahl (Crystal Springs).'
            : isRain
              ? 'Pouring rain overnight washed out lower Cabin Creek trails and left icy glazed ruts on Erling Stordahl. No grooming until temps drop and fresh snow returns.'
              : 'We have received a couple more inches of wet heavy bottomless snow and temperatures have just started to cool down. No grooming this morning. Hope it cools down tonight.',
        },
      ],
      sourceUrl: 'https://www.kongsbergers.org/GroomingReport.html',
    },
    cams: { stevens: stevensCams, snoqualmie: snoqCams },
    nwac: {
      'Stevens Pass': {
        zone: 'Stevens Pass',
        danger: isStorm ? 'high' : 'moderate',
        travelAdvice: isStorm
          ? 'Very dangerous avalanche conditions. Stick to open in-bounds resort terrain.'
          : 'Heightened avalanche conditions on specific terrain features.',
        link: 'https://nwac.us/avalanche-forecast/#/stevens-pass',
      },
      'Snoqualmie Pass': {
        zone: 'Snoqualmie Pass',
        danger: isStorm ? 'high' : 'moderate',
        travelAdvice: isStorm
          ? 'Heavy new storm snow creating natural avalanche hazard on steep slopes.'
          : 'Moderate danger on steep wind-loaded slopes.',
        link: 'https://nwac.us/avalanche-forecast/#/snoqualmie-pass',
      },
    },
    alerts: {
      snoqualmie: isStorm
        ? [{ event: 'Winter Storm Warning', severity: 'Severe', headline: 'Winter Storm Warning for I-90 Snoqualmie Pass — heavy snow bursts & slick roads', sent: new Date(Date.parse(nowIso) - 3 * 3600_000).toISOString(), onset: new Date(Date.parse(nowIso) - 3 * 3600_000).toISOString(), ends: new Date(Date.parse(nowIso) + 28 * 3600_000).toISOString() }]
        : [],
      stevens: isStorm
        ? [{ event: 'Winter Storm Warning', severity: 'Severe', headline: 'Winter Storm Warning until Sun 4:00 PM PST — 12 to 20 inches snow, gusts to 40 mph', sent: new Date(Date.parse(nowIso) - 4 * 3600_000).toISOString(), onset: new Date(Date.parse(nowIso) - 4 * 3600_000).toISOString(), ends: new Date(Date.parse(nowIso) + 28 * 3600_000).toISOString() }]
        : isRain
          ? [{ event: 'Hydrologic Outlook / Snowmelt', severity: 'Moderate', headline: 'Rising snow levels to 5,200 ft with rain on snowpack', sent: new Date(Date.parse(nowIso) - 5 * 3600_000).toISOString(), onset: new Date(Date.parse(nowIso) - 5 * 3600_000).toISOString(), ends: new Date(Date.parse(nowIso) + 18 * 3600_000).toISOString() }]
          : [],
    },
    errors: [],
  };

  const makeSpotFc = (spotId, snowMult, tempOffset, freezeOffset) =>
    buildForecastHours(nowIso, (dayIdx, hr) => {
      const stormDay = isStorm ? (dayIdx === 0 || dayIdx === 2 || dayIdx === 6) : isMon ? (dayIdx === 4) : (dayIdx === 3);
      const warmRain = isRain && dayIdx <= 1;
      const isMixHour = isRain && dayIdx === 1 && hr >= 18;
      const snow = warmRain && !isMixHour ? 0 : isMixHour ? 0.25 * snowMult : stormDay ? (hr >= 6 && hr <= 19 ? 0.55 * snowMult : 0.3 * snowMult) : dayIdx === 1 ? 0.08 * snowMult : 0;
      const rain = warmRain ? (hr >= 14 && hr <= 19 ? 0.22 : 0.12) : isStorm && spotId !== 'stevens' && dayIdx === 0 && hr === 15 ? 0.04 : 0;
      const temp = (warmRain ? 37 : stormDay ? 27 : 26) + tempOffset + (hr >= 12 && hr <= 16 ? 2 : -1.5);
      const freeze = (warmRain ? 5400 : stormDay ? 2700 : 2400) + freezeOffset;
      const wind = stormDay ? 18 : 9;
      const gust = stormDay ? 31 : 15;
      const cloud = warmRain || stormDay ? 94 : dayIdx === 1 ? (hr >= 10 && hr <= 16 ? 48 : 65) : isMon && dayIdx <= 2 ? 15 : 42;
      return { snow, rain, temp, freeze, wind, gust, cloud };
    });

  const forecastAll = {
    fetchedAtIso: nowIso,
    bySpot: {
      stevens: { spotId: 'stevens', baseElevFt: 4061, fetchedAtIso: nowIso, ...makeSpotFc('stevens', 1.3, -2, -200) },
      snoqualmie: { spotId: 'snoqualmie', baseElevFt: 3000, fetchedAtIso: nowIso, ...makeSpotFc('snoqualmie', 1.0, 0, 0) },
      cabin_creek: { spotId: 'cabin_creek', baseElevFt: 2500, fetchedAtIso: nowIso, ...makeSpotFc('cabin_creek', 0.75, 1, 100) },
      crystal_springs: { spotId: 'crystal_springs', baseElevFt: 2420, fetchedAtIso: nowIso, ...makeSpotFc('crystal_springs', 0.72, 1.2, 120) },
      hyak: { spotId: 'hyak', baseElevFt: 2600, fetchedAtIso: nowIso, ...makeSpotFc('hyak', 0.85, 0.5, 50) },
    },
    dailyBySpot: {},
    errors: [],
  };
  for (const [k, v] of Object.entries(forecastAll.bySpot)) {
    forecastAll.dailyBySpot[k] = v.daily;
  }

  const driveData = {
    fetchedAtIso: nowIso,
    origin: { name: 'Kirkland, WA', lat: 47.6754, lon: -122.1963 },
    liveTrafficEnabled: true,
    trafficProvider: 'TomTom + WSDOT I-90 Sensors',
    wsdotTravelTimes: {
      i90PassEb: {
        id: 114,
        route: 'North Bend to Ellensburg (EB)',
        distanceMi: 74.9,
        currentMin: isStorm ? 99 : 73,
        averageMin: 73,
        delayMin: isStorm ? 26 : 0,
        status: 'Open',
        updatedIso: nowIso,
      },
      i90PassWb: {
        id: 115,
        route: 'Ellensburg to North Bend (WB)',
        distanceMi: 78.6,
        currentMin: isStorm ? 95 : 73,
        averageMin: 73,
        delayMin: isStorm ? 22 : 0,
        status: 'Open',
        updatedIso: nowIso,
      },
      i90ApproachEb: {
        id: 5,
        route: 'Bellevue to Issaquah',
        distanceMi: 9.3,
        currentMin: 9,
        averageMin: 9,
        delayMin: 0,
        status: 'Open',
        updatedIso: nowIso,
      },
      updatedIso: nowIso,
      source: 'WSDOT Real-Time Travel Sensors',
    },
    passes: {
      stevens: {
        passName: 'Stevens Pass US 2',
        corridor: 'US-2',
        elevationFt: 4061,
        weather: isStorm ? 'Snowing.' : isMon ? 'Mostly Clear.' : 'Rain / Fog.',
        roadCondition: isStorm ? 'Compact snow and ice.' : isMon ? 'Bare and dry with icy patches.' : 'Bare and wet.',
        eastbound: isStorm
          ? 'Chains required on all vehicles except all wheel drive, Oversize Vehicles Prohibited.'
          : isMon
            ? 'Traction Tires Advised.'
            : 'No restrictions.',
        westbound: isStorm
          ? 'Chains required on all vehicles except all wheel drive, Oversize Vehicles Prohibited.'
          : isMon
            ? 'Traction Tires Advised.'
            : 'No restrictions.',
        sourceUrl: 'https://wsdot.com/travel/real-time/mountainpasses/stevens',
      },
      snoqualmie: {
        passName: 'Snoqualmie Pass I-90',
        corridor: 'I-90',
        elevationFt: 3022,
        weather: isStorm ? 'Snowing' : isMon ? 'Partly Cloudy' : 'Rain',
        roadCondition: isStorm ? 'Bare and wet, with slush in places.' : 'Bare and dry.',
        eastbound: isStorm ? 'Traction Tires Advised, Oversize Vehicles Prohibited.' : 'No restrictions.',
        westbound: isStorm ? 'Traction Tires Advised, Oversize Vehicles Prohibited.' : 'No restrictions.',
        sourceUrl: 'https://wsdot.com/travel/real-time/mountainpasses/snoqualmie',
      },
    },
    roadAlerts: isStorm
      ? [
          {
            id: 1,
            road: 'US 2',
            direction: 'Both Directions',
            category: 'Weather / Slow Traffic',
            priority: 2,
            roadClosedFlag: 0,
            headline: 'Winter driving conditions from Skykomish (MP 49) to Stevens Pass Summit (MP 64); expect 15–25 min delays.',
            updatedIso: new Date(Date.parse(nowIso) - 42 * 60_000).toISOString(),
          },
          {
            id: 2,
            road: 'I-90',
            direction: 'Eastbound',
            category: 'Maintenance',
            priority: 3,
            roadClosedFlag: 0,
            headline: 'Snowplow operations active MP 47 to MP 62 near Snoqualmie Summit and Cabin Creek.',
            updatedIso: new Date(Date.parse(nowIso) - 95 * 60_000).toISOString(),
          },
        ]
      : [],
    cams: wsdotCams,
    weatherStations: [
      { id: 'w1', name: 'Stevens Pass US-2', tempF: isStorm ? 26 : 25, windMph: 14, windDir: 'SW', updatedIso: nowIso },
      { id: 'w2', name: 'Snoqualmie Summit I-90', tempF: isStorm ? 28 : 27, windMph: 10, windDir: 'W', updatedIso: nowIso },
      { id: 'w3', name: 'Stampede Pass', tempF: isStorm ? 27 : 26, windMph: 8, windDir: 'SW', updatedIso: nowIso },
    ],
    routes: {
      stevens: {
        spotId: 'stevens',
        name: 'Stevens Pass',
        corridor: 'US-2',
        durationMin: isStorm ? 104 : 80,
        historicDurationMin: 80,
        trafficDelayMin: isStorm ? 24 : 2,
        distanceMi: 70.8,
        source: 'Demo Live Traffic (TomTom)',
        isLiveTraffic: true,
        coords: [
          [-122.1963, 47.6754], [-122.12, 47.76], [-121.97, 47.85], [-121.81, 47.86],
          [-121.65, 47.82], [-121.48, 47.77], [-121.31, 47.71], [-121.18, 47.73], [-121.089, 47.7448],
        ],
        googleMapsUrl: 'https://www.google.com/maps/dir/?api=1&origin=47.6754,-122.1963&destination=47.7448,-121.089&travelmode=driving',
      },
      snoqualmie: {
        spotId: 'snoqualmie',
        name: 'Summit at Snoqualmie',
        corridor: 'I-90',
        durationMin: isStorm ? 61 : 48,
        historicDurationMin: 48,
        trafficDelayMin: isStorm ? 13 : 0,
        distanceMi: 51.2,
        source: 'Demo Live Traffic (TomTom)',
        isLiveTraffic: true,
        coords: [
          [-122.1963, 47.6754], [-122.17, 47.58], [-122.02, 47.54], [-121.84, 47.50],
          [-121.66, 47.46], [-121.52, 47.41], [-121.4138, 47.4204],
        ],
        googleMapsUrl: 'https://www.google.com/maps/dir/?api=1&origin=47.6754,-122.1963&destination=47.4204,-121.4138&travelmode=driving',
      },
      hyak: {
        spotId: 'hyak',
        name: 'Hyak Sno-Park',
        corridor: 'I-90',
        durationMin: isStorm ? 63 : 50,
        historicDurationMin: 50,
        trafficDelayMin: isStorm ? 13 : 0,
        distanceMi: 53.8,
        source: 'Demo Live Traffic (TomTom)',
        isLiveTraffic: true,
        coords: [
          [-122.1963, 47.6754], [-122.17, 47.58], [-122.02, 47.54], [-121.84, 47.50],
          [-121.66, 47.46], [-121.52, 47.41], [-121.41, 47.42], [-121.391, 47.3924],
        ],
        googleMapsUrl: 'https://www.google.com/maps/dir/?api=1&origin=47.6754,-122.1963&destination=47.3924,-121.391&travelmode=driving',
      },
      crystal_springs: {
        spotId: 'crystal_springs',
        name: 'Crystal Springs / Erling Stordahl',
        corridor: 'I-90',
        durationMin: isStorm ? 70 : 57,
        historicDurationMin: 57,
        trafficDelayMin: isStorm ? 13 : 0,
        distanceMi: 60.4,
        source: 'Demo Live Traffic (TomTom)',
        isLiveTraffic: true,
        coords: [
          [-122.1963, 47.6754], [-122.17, 47.58], [-122.02, 47.54], [-121.84, 47.50],
          [-121.66, 47.46], [-121.52, 47.41], [-121.41, 47.42], [-121.36, 47.35], [-121.318, 47.2952],
        ],
        googleMapsUrl: 'https://www.google.com/maps/dir/?api=1&origin=47.6754,-122.1963&destination=47.2952,-121.318&travelmode=driving',
      },
      cabin_creek: {
        spotId: 'cabin_creek',
        name: 'Cabin Creek Sno-Park',
        corridor: 'I-90',
        durationMin: isStorm ? 70 : 56,
        historicDurationMin: 56,
        trafficDelayMin: isStorm ? 14 : 0,
        distanceMi: 63.1,
        source: 'Demo Live Traffic (TomTom)',
        isLiveTraffic: true,
        coords: [
          [-122.1963, 47.6754], [-122.17, 47.58], [-122.02, 47.54], [-121.84, 47.50],
          [-121.66, 47.46], [-121.52, 47.41], [-121.41, 47.42], [-121.36, 47.35], [-121.31, 47.29], [-121.2275, 47.2572],
        ],
        googleMapsUrl: 'https://www.google.com/maps/dir/?api=1&origin=47.6754,-122.1963&destination=47.2572,-121.2275&travelmode=driving',
      },
    },
    errors: [],
  };

  const llamaDemoBriefing = {
    schemaVersion: 1,
    generatedAt: new Date(Date.parse(nowIso) - 42 * 60_000).toISOString(),
    cachedUntilIso: new Date(Date.parse(nowIso) + 23 * 3600_000).toISOString(),
    triggerType: 'scheduled_daily',
    modelKey: 'llama-3.3-70b',
    model: 'Llama 3.3 70B (Cloudflare Workers AI)',
    headline: isStorm
      ? 'Big storm cycle: Stevens Select Pass night-only (3 PM+) with backside patrol hold; Snoqualmie opens West tomorrow.'
      : isMon
        ? 'Prime Off-Peak Monday: firm groomers at both resorts + freshly set Cabin Creek & Erling Stordahl corduroy.'
        : 'Warm rain event + MLK Day blackout — skip XC (icy/washed out) and check upper-mountain snow levels.',
    tripSanityCheck: isStorm
      ? 'Your Monday off-day looks cleaner & less crowded with full Select/Off-Peak all-day access — only hit tonight (3 PM+) at Stevens if you want deep frontside storm laps and don’t mind slow US-2 traffic.'
      : isMon
        ? 'Both Select and Off-Peak passes scan all day today with zero holiday blackout. Alpine Ski or Skate XC are the standout picks.'
        : 'Heads up: MLK Monday blocks 9 AM–3 PM on both Select & Off-Peak passes, AND heavy rain hit Sno-Park elevations. Shift your weekday off to Friday when colder snow returns.',
    redditIssues: isStorm
      ? [
          {
            spotId: 'stevens',
            severity: 'high',
            title: 'r/stevenspass: Lot A & G filled by 8:40 AM; Hogsback delayed 35m',
            summary: 'Multiple riders report parking turnover starts around 1:30–2:30 PM — ideal timing for 3 PM Select Pass arrival.',
            subreddit: 'r/stevenspass',
            postedAgo: '1h ago',
            url: 'https://www.reddit.com/r/stevenspass/new/',
          },
          {
            spotId: 'snoqualmie',
            severity: 'medium',
            title: 'r/SummitAtSnoqualmie: Crews digging out Summit West chairs for Sun opening',
            summary: 'Confirmed Pacific Crest & Little Thunder targeted for 9 AM Sunday; Central & Alpental still building base.',
            subreddit: 'r/SummitAtSnoqualmie',
            postedAgo: '2h ago',
            url: 'https://www.reddit.com/r/SummitAtSnoqualmie/',
          },
        ]
      : [
          {
            spotId: 'stevens',
            severity: 'low',
            title: 'r/stevenspass: Smooth Monday morning, walk-on Skyline & Brooks',
            summary: 'Riders report zero lift lines and fast chalky groomers across frontside and Mill Valley.',
            subreddit: 'r/stevenspass',
            postedAgo: '45m ago',
            url: 'https://www.reddit.com/r/stevenspass/new/',
          },
        ],
    resortBlogs: [
      {
        spotId: 'stevens',
        headline: 'Stevens Pass Weather & Patrol Report',
        takeaway: isStorm
          ? '16" new snow; frontside spinning, backside on patrol hold pending stability checks.'
          : 'Cold groomed surfaces across 12/14 lifts; check wind forecast before afternoon backside laps.',
        url: 'https://www.stevenspass.com/the-mountain/mountain-conditions/weather-report.aspx',
      },
      {
        spotId: 'snoqualmie',
        headline: 'Summit at Snoqualmie Daily Report',
        takeaway: isStorm
          ? '12" in 12h; opening day tomorrow at Summit West (9 AM–4 PM).'
          : 'West, Central & Alpental open with groomed runs; check area hours before evening sessions.',
        url: 'https://www.summitatsnoqualmie.com/mountain-report',
      },
    ],
    xcVerdicts: [
      {
        area: 'Cabin Creek & Erling Stordahl (Crystal Springs)',
        verdict: isMon ? 'Go · Skate & Classic' : isRain ? 'Skip · Washed Out / Icy' : 'Caution · No Grooming',
        summary: isMon
          ? 'Freshly groomed skate corduroy & classic tracks on lower trails + Trollhaugen.'
          : isRain
            ? 'Rain washed out lower tracks and refroze ruts — wait for next refresh.'
            : 'Wet heavy snow paused morning grooming — skip skate, classic only if touring.',
        url: 'https://www.kongsbergers.org/GroomingReport.html',
      },
    ],
    sourcesChecked: ['r/stevenspass', 'r/SummitAtSnoqualmie', 'blog.stevenspass.com', 'summitatsnoqualmie.com', 'kongsbergers.org', 'wsdot.com', 'nwac.us'],
    metrics: { bytesProcessed: 38400, postsScanned: 24, durationSec: 9.4, promptTokens: 4820, outputTokens: 610 },
  };

  const heliumDemoBriefing = {
    ...llamaDemoBriefing,
    generatedAt: new Date(Date.parse(nowIso) - 18 * 60_000).toISOString(),
    triggerType: 'on_demand',
    modelKey: 'gemini-helium',
    model: 'Gemini Helium (Antigravity)',
    headline: isStorm
      ? 'Hold off for Monday full-day access or aim for 3 PM Stevens night laps after lot turnover; skip XC until groomers run.'
      : llamaDemoBriefing.headline,
    metrics: { bytesProcessed: 38400, postsScanned: 24, durationSec: 6.2, promptTokens: 4910, outputTokens: 540 },
  };

  const intelData = {
    kvConfigured: true,
    triggerEnabled: true,
    defaultModel: 'gpt-oss-120b',
    displayDefaultModel: 'gemini-helium',
    models: [
      { key: 'gemini-neon', label: 'Gemini Neon (XHigh)', shortLabel: 'Neon XHigh', provider: 'antigravity', canTrigger: false, canSchedule: false, isPriorityTier: true, isDefault: false, isActiveDisplayDefault: false, hasCached: false, generatedAt: null, cooldownRemainingSec: 0, canTriggerNow: false, note: 'Antigravity top-tier · Fri–Mon auto-priority default when cached (<24h)' },
      { key: 'gemini-helium', label: 'Gemini Helium (XHigh)', shortLabel: 'Helium XHigh', provider: 'antigravity', canTrigger: true, canSchedule: false, isPriorityTier: true, isDefault: false, isActiveDisplayDefault: true, hasCached: true, isPending: false, generatedAt: heliumDemoBriefing.generatedAt, cooldownSeconds: 3600, cooldownRemainingSec: 0, canTriggerNow: true, note: 'Antigravity reasoning · On-demand button (1h limit, laptop runner) · auto-priority when <24h' },
      { key: 'gpt-oss-120b', label: 'GPT-OSS 120B', shortLabel: 'GPT-OSS 120B', provider: 'workers_ai', canTrigger: true, canSchedule: true, isPriorityTier: false, isDefault: true, isActiveDisplayDefault: false, hasCached: true, generatedAt: llamaDemoBriefing.generatedAt, cooldownRemainingSec: 0, canTriggerNow: true, note: 'OpenAI 120B open reasoning · Recommended Free Serverless Default (Workers AI)' },
      { key: 'qwen3.8-27b', label: 'Qwen 3.8 27B', shortLabel: 'Qwen 3.8 27B', provider: 'workers_ai', canTrigger: true, canSchedule: true, isPriorityTier: false, isDefault: false, isActiveDisplayDefault: false, hasCached: false, generatedAt: null, cooldownRemainingSec: 0, canTriggerNow: true, note: 'Alibaba 27B reasoning · Cloudflare Workers AI (Free)' },
      { key: 'gemma-4-26b', label: 'Gemma 4 26B', shortLabel: 'Gemma 4 26B', provider: 'workers_ai', canTrigger: true, canSchedule: true, isPriorityTier: false, isDefault: false, isActiveDisplayDefault: false, hasCached: false, generatedAt: null, cooldownRemainingSec: 0, canTriggerNow: true, note: 'Google Gemini-derived open reasoning · Cloudflare Workers AI (Free)' },
      { key: 'llama-3.3-70b', label: 'Llama 3.3 70B', shortLabel: 'Llama 3.3', provider: 'workers_ai', canTrigger: true, canSchedule: true, isPriorityTier: false, isDefault: false, isActiveDisplayDefault: false, hasCached: false, generatedAt: null, cooldownRemainingSec: 0, canTriggerNow: true, note: 'Meta 70B fast instruct · Cloudflare Workers AI (Free)' },
    ],
    briefingsByModel: {
      'gpt-oss-120b': { ...llamaDemoBriefing, modelKey: 'gpt-oss-120b', model: 'GPT-OSS 120B (Cloudflare Workers AI)' },
      'gemini-helium': heliumDemoBriefing,
    },
    briefing: heliumDemoBriefing,
    stats: {
      today: nowIso.slice(0, 10),
      runsToday: 2,
      onDemandToday: 1,
      dailyOnDemandCap: 12,
      dailyTotalCap: 13,
      runsLast7d: 8,
      rateLimitedCount: 0,
      totalBytes7d: 294100,
      totalTokens7d: 44800,
      cooldownSeconds: 7200,
      cooldownRemainingSec: 0,
      nextTriggerAtIso: null,
      canTriggerNow: true,
      dailyCapReached: false,
      pendingRequest: null,
      recentRuns: [],
    },
  };

  return {
    nowIso,
    resorts: resortsData,
    forecastAll,
    history: buildPastHistory(nowIso, scenario),
    drive: driveData,
    intel: intelData,
  };
}
