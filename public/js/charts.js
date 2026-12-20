// Pure-SVG charts & corridor maps for PNW Snow Hub (zero external libraries).
import {
  FORECAST_MODELS,
  SPOTS,
  ORIGIN_KIRKLAND,
  classifyPrecipHour,
  fmtSnow,
  fmtDepth,
  fmtTemp,
  fmtWind,
  fmtElev,
} from './snow-engine.js';

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtShortTime(iso) {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    weekday: 'short',
    hour: 'numeric',
  }).format(d);
}

function fmtDayTick(iso) {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    weekday: 'short',
    month: 'numeric',
    day: 'numeric',
  }).format(d);
}

/**
 * Shared theme-aware Cascades topographic backdrop (Puget Sound, Lake Washington,
 * foothill/alpine/crest elevation bands, contours, river ribbons, and stylized peaks).
 */
function renderCascadesBackdrop(W, H, proj, idPrefix) {
  const poly = (coords) => coords.map(([lo, la]) => proj(lo, la).map((v) => v.toFixed(1)).join(',')).join(' ');

  // Puget Sound & Lake Washington water shapes on west edge
  const pugetSound = poly([
    [-122.45, 47.98], [-122.29, 47.92], [-122.34, 47.79], [-122.39, 47.66],
    [-122.35, 47.55], [-122.38, 47.40], [-122.42, 47.12], [-122.55, 47.12], [-122.55, 47.98],
  ]);
  const lakeWa = poly([
    [-122.27, 47.76], [-122.21, 47.74], [-122.21, 47.66], [-122.23, 47.58],
    [-122.21, 47.51], [-122.25, 47.50], [-122.27, 47.61], [-122.28, 47.70],
  ]);
  const lakeSammamish = poly([
    [-122.10, 47.66], [-122.07, 47.64], [-122.06, 47.56], [-122.09, 47.55], [-122.11, 47.62],
  ]);

  // Elevation terrain bands: Foothills -> Alpine -> High Cascade Crest
  const foothills = poly([
    [-121.95, 47.98], [-121.86, 47.80], [-121.82, 47.63], [-121.75, 47.46],
    [-121.70, 47.28], [-121.65, 47.10], [-120.80, 47.10], [-120.80, 47.98],
  ]);
  const alpine = poly([
    [-121.66, 47.98], [-121.58, 47.82], [-121.54, 47.66], [-121.48, 47.50],
    [-121.44, 47.34], [-121.38, 47.10], [-120.80, 47.10], [-120.80, 47.98],
  ]);
  const highCrest = poly([
    [-121.34, 47.98], [-121.24, 47.82], [-121.28, 47.65], [-121.35, 47.48],
    [-121.26, 47.30], [-121.18, 47.10], [-120.92, 47.10], [-120.98, 47.42],
    [-120.94, 47.72], [-120.98, 47.98],
  ]);

  // Stylized Skykomish & Snoqualmie river ribbons
  const skyRiver = poly([
    [-122.15, 47.86], [-121.95, 47.85], [-121.78, 47.86], [-121.55, 47.80], [-121.35, 47.71],
  ]);
  const snoqRiver = poly([
    [-121.94, 47.74], [-121.91, 47.62], [-121.82, 47.53], [-121.62, 47.45], [-121.46, 47.42],
  ]);

  // Stylized mountain peak markers (positioned cleanly away from highway lines & spot pills)
  const peaks = [
    { lon: -121.58, lat: 47.77, label: 'Mt Index' },
    { lon: -121.75, lat: 47.58, label: 'Mt Si' },
    { lon: -121.17, lat: 47.57, label: 'Mt Daniel' },
    { lon: -121.14, lat: 47.84, label: '' },
    { lon: -121.20, lat: 47.23, label: '' },
  ];
  const peakSvg = peaks
    .map((pk) => {
      const [px, py] = proj(pk.lon, pk.lat);
      return `<g opacity="0.7">
        <polygon points="${px.toFixed(1)},${(py - 7).toFixed(1)} ${(px - 7).toFixed(1)},${(py + 5).toFixed(1)} ${(px + 7).toFixed(1)},${(py + 5).toFixed(1)}" fill="var(--map-peak)"/>
        <polygon points="${px.toFixed(1)},${(py - 7).toFixed(1)} ${(px - 2.6).toFixed(1)},${(py - 2.4).toFixed(1)} ${(px + 2.6).toFixed(1)},${(py - 2.4).toFixed(1)}" fill="var(--surface)" opacity="0.8"/>
        ${pk.label ? `<text x="${px.toFixed(1)}" y="${(py + 14).toFixed(1)}" text-anchor="middle" fill="var(--muted)" font-size="8.5" font-weight="600" opacity="0.85">${pk.label}</text>` : ''}
      </g>`;
    })
    .join('');

  // Subtle lat/lon topo grid lines
  const gridLines = [-122.0, -121.5, -121.0]
    .map((lo) => {
      const [gx] = proj(lo, 47.5);
      return `<line x1="${gx.toFixed(1)}" y1="0" x2="${gx.toFixed(1)}" y2="${H}" stroke="var(--map-contour)" stroke-width="0.7" stroke-dasharray="2 5"/>`;
    })
    .join('');

  const [crestX, crestY] = proj(-121.24, 47.65);
  const [soundX, soundY] = proj(-122.33, 47.36);

  return `
    <defs>
      <clipPath id="${idPrefix}-clip"><rect width="${W}" height="${H}" rx="12"/></clipPath>
    </defs>
    <g clip-path="url(#${idPrefix}-clip)">
      <rect width="${W}" height="${H}" fill="var(--map-land)"/>
      <polygon points="${foothills}" fill="var(--map-foothill)"/>
      <polygon points="${alpine}" fill="var(--map-alpine)"/>
      <polygon points="${highCrest}" fill="var(--map-crest-snow)"/>
      <polyline points="${foothills}" fill="none" stroke="var(--map-contour)" stroke-width="1"/>
      <polyline points="${alpine}" fill="none" stroke="var(--map-contour)" stroke-width="1"/>
      <polyline points="${highCrest}" fill="none" stroke="var(--map-contour)" stroke-width="1" stroke-dasharray="4 3"/>
      <polygon points="${pugetSound}" fill="var(--map-water)"/>
      <polygon points="${lakeWa}" fill="var(--map-water)"/>
      <polygon points="${lakeSammamish}" fill="var(--map-water)"/>
      <polyline points="${skyRiver}" fill="none" stroke="var(--map-river)" stroke-width="1.6" stroke-linecap="round"/>
      <polyline points="${snoqRiver}" fill="none" stroke="var(--map-river)" stroke-width="1.6" stroke-linecap="round"/>
      ${gridLines}
      ${peakSvg}
      <text x="${Math.max(10, soundX).toFixed(1)}" y="${soundY.toFixed(1)}" fill="var(--muted)" font-size="8.5" font-weight="700" opacity="0.65" transform="rotate(-82 ${Math.max(10, soundX).toFixed(1)} ${soundY.toFixed(1)})">PUGET SOUND</text>
      <text x="${Math.min(W - 88, crestX).toFixed(1)}" y="${Math.max(16, crestY).toFixed(1)}" fill="var(--muted)" font-size="9" font-weight="800" letter-spacing="0.06em" opacity="0.72">CASCADE CREST</text>
    </g>
    <rect width="${W}" height="${H}" rx="12" fill="none" stroke="var(--border)" stroke-width="1"/>
  `;
}

/**
 * Pure-SVG Geographic Cascades & I-90/US-2 Spot Overview Map with iterative collision-push.
 */
export function renderCascadesMap(spotSummaries = [], selectedSpotId = 'stevens') {
  const W = 640;
  const H = 260;
  const minLon = -122.35;
  const maxLon = -120.92;
  const minLat = 47.18;
  const maxLat = 47.88;

  const proj = (lon, lat) => [
    36 + ((lon - minLon) / (maxLon - minLon)) * (W - 72),
    24 + ((maxLat - lat) / (maxLat - minLat)) * (H - 48),
  ];

  const [kx, ky] = proj(ORIGIN_KIRKLAND.lon, ORIGIN_KIRKLAND.lat);

  // Stylized US-2 & I-90 corridor polylines
  const us2Pts = [
    [-122.2087, 47.6769], [-122.0, 47.84], [-121.65, 47.82], [-121.35, 47.72], [-121.089, 47.7448],
  ].map(([lo, la]) => proj(lo, la).join(',')).join(' ');
  const i90Pts = [
    [-122.2087, 47.6769], [-122.12, 47.56], [-121.82, 47.49], [-121.4138, 47.4204], [-121.391, 47.3924], [-121.3186, 47.3073], [-121.2886, 47.2965],
  ].map(([lo, la]) => proj(lo, la).join(',')).join(' ');

  // Build label pill positions with iterative collision push so pills never overlap
  const nodes = spotSummaries.map((s) => {
    const [x, y] = proj(s.lon, s.lat);
    return {
      ...s,
      x,
      y,
      lx: x,
      ly: y - 22,
      w: Math.max(96, s.shortName.length * 7 + 44),
      h: 24,
    };
  });

  for (let iter = 0; iter < 18; iter++) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = a.lx - b.lx;
        const dy = a.ly - b.ly;
        const minDx = (a.w + b.w) / 2 + 6;
        const minDy = (a.h + b.h) / 2 + 6;
        if (Math.abs(dx) < minDx && Math.abs(dy) < minDy) {
          const pushY = (minDy - Math.abs(dy)) / 2 + 1;
          if (dy <= 0) {
            a.ly -= pushY;
            b.ly += pushY;
          } else {
            a.ly += pushY;
            b.ly -= pushY;
          }
          const pushX = (minDx - Math.abs(dx)) * 0.12;
          if (dx <= 0) {
            a.lx -= pushX;
            b.lx += pushX;
          } else {
            a.lx += pushX;
            b.lx -= pushX;
          }
        }
      }
    }
    for (const n of nodes) {
      n.lx = Math.max(n.w / 2 + 8, Math.min(W - n.w / 2 - 8, n.lx));
      n.ly = Math.max(18, Math.min(H - 18, n.ly));
    }
  }

  const tierFill = (tier) => {
    if (tier === 'epic') return '#0284c7';
    if (tier === 'great' || tier === 'good') return '#059669';
    if (tier === 'caution') return '#d97706';
    if (tier === 'avoid') return '#dc2626';
    return '#475569';
  };

  const [u2x, u2y] = proj(-121.82, 47.83);
  const [i90x, i90y] = proj(-121.86, 47.49);

  return `<svg class="svg-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="PNW Snow Corridor Map">
    ${renderCascadesBackdrop(W, H, proj, 'cascades-map')}

    <!-- Highway corridors -->
    <polyline points="${us2Pts}" fill="none" stroke="var(--surface)" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.65"/>
    <polyline points="${us2Pts}" fill="none" stroke="#0284c7" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>
    <polyline points="${i90Pts}" fill="none" stroke="var(--surface)" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.65"/>
    <polyline points="${i90Pts}" fill="none" stroke="#6366f1" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>
    <g>
      <rect x="${(u2x - 19).toFixed(1)}" y="${(u2y - 17).toFixed(1)}" width="38" height="16" rx="5" fill="var(--surface)" stroke="#0284c7" stroke-width="1.2"/>
      <text x="${u2x.toFixed(1)}" y="${(u2y - 5.5).toFixed(1)}" text-anchor="middle" fill="#0284c7" font-size="9.5" font-weight="800">US-2</text>
      <rect x="${(i90x - 17).toFixed(1)}" y="${(i90y + 6).toFixed(1)}" width="34" height="16" rx="5" fill="var(--surface)" stroke="#6366f1" stroke-width="1.2"/>
      <text x="${i90x.toFixed(1)}" y="${(i90y + 17.5).toFixed(1)}" text-anchor="middle" fill="#6366f1" font-size="9.5" font-weight="800">I-90</text>
    </g>

    <!-- Kirkland origin -->
    <circle cx="${kx}" cy="${ky}" r="6" fill="#0f172a" stroke="#38bdf8" stroke-width="2.5"/>
    <rect x="${kx - 28}" y="${ky + 10}" width="66" height="19" rx="6" fill="var(--surface)" stroke="var(--border)"/>
    <text x="${kx + 5}" y="${ky + 23}" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">Kirkland</text>

    <!-- Spot connector lines + dots -->
    ${nodes
      .map(
        (n) => `<line x1="${n.x}" y1="${n.y}" x2="${n.lx}" y2="${n.ly}" stroke="var(--border)" stroke-width="1.2"/>
        <circle cx="${n.x}" cy="${n.y}" r="${n.id === selectedSpotId ? 6.5 : 4.5}" fill="${tierFill(n.tier)}" stroke="var(--surface)" stroke-width="2"/>`
      )
      .join('')}

    <!-- Interactive Spot Pills -->
    ${nodes
      .map((n) => {
        const active = n.id === selectedSpotId;
        const badge = n.snowBadge || '';
        return `<g class="map-spot-pill ${active ? 'active' : ''}" data-map-spot="${esc(n.id)}" tabindex="0" role="button" aria-label="Select ${esc(n.name)}">
          <rect x="${n.lx - n.w / 2}" y="${n.ly - n.h / 2}" width="${n.w}" height="${n.h}" rx="12"
            fill="${active ? 'var(--accent)' : 'var(--surface)'}"
            stroke="${active ? 'var(--accent)' : tierFill(n.tier)}" stroke-width="${active ? 2 : 1.5}"/>
          <text x="${n.lx}" y="${n.ly + 4}" text-anchor="middle"
            fill="${active ? 'var(--accent-ink)' : 'var(--text)'}" font-size="10.5" font-weight="700">
            ${esc(n.shortName)}${badge ? ` · ${esc(badge)}` : ''}
          </text>
        </g>`;
      })
      .join('')}
  </svg>`;
}

/**
 * Multi-Model 7-Day Forecast SVG Chart (Hourly snowfall + dotted freezing-level curve + linkified S1↓/S2↓ chips).
 */
export function renderForecastChart(hours = [], opts = {}) {
  if (!hours.length) {
    return '<div class="empty-note">Forecast data unavailable.</div>';
  }
  const {
    visibleModels = new Set(FORECAST_MODELS.map((m) => m.id)),
    selectedIndex = null,
    windows = [],
    baseElevFt = 3000,
    unitSystem = 'imperial',
  } = opts;

  const W = 740;
  const H = 265;
  const padL = 44;
  const padR = 74; // right gutter for rating band labels
  const padT = 30;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  // Determine Y max for hourly snow rate (at least 1.2 in/hr)
  let maxSnow = 1.2;
  for (const h of hours) {
    maxSnow = Math.max(maxSnow, Number(h.snowfallIn) || 0);
    for (const m of FORECAST_MODELS) {
      if (!visibleModels.has(m.id)) continue;
      const mv = h.models?.[m.id];
      if (mv?.snowfallIn != null) maxSnow = Math.max(maxSnow, Number(mv.snowfallIn));
    }
  }
  maxSnow = Math.ceil(maxSnow * 4) / 4;

  const xOf = (idx) => padL + (idx / Math.max(1, hours.length - 1)) * plotW;
  const ySnow = (v) => padT + plotH - (Math.min(maxSnow, Math.max(0, v)) / maxSnow) * plotH;
  const yFreeze = (ft) => {
    const minFt = 1000;
    const maxFt = 7000;
    const clamped = Math.min(maxFt, Math.max(minFt, ft));
    return padT + plotH - ((clamped - minFt) / (maxFt - minFt)) * plotH;
  };

  // Shaded horizontal snowfall intensity bands + right gutter labels
  const bands = [
    { from: 0, to: Math.min(0.2, maxSnow), fill: 'rgba(148,163,184,0.06)', label: 'Light' },
    { from: 0.2, to: Math.min(0.5, maxSnow), fill: 'rgba(56,189,248,0.09)', label: 'Steady' },
    { from: 0.5, to: maxSnow, fill: 'rgba(14,116,144,0.14)', label: 'Heavy' },
  ].filter((b) => b.to > b.from);

  // Build day ticks & gridlines (skip overlapping ticks < 62px apart)
  const dayTicks = [];
  let lastDay = null;
  let lastTickX = -999;
  hours.forEach((h, i) => {
    if (h.dateKey !== lastDay) {
      const tx = xOf(i);
      if (tx - lastTickX >= 62) {
        dayTicks.push({ idx: i, label: fmtDayTick(h.timeIso) });
        lastTickX = tx;
      }
      lastDay = h.dateKey;
    }
  });

  // Model curves
  const modelPaths = FORECAST_MODELS.filter((m) => visibleModels.has(m.id))
    .map((m) => {
      const segs = [];
      let cur = [];
      hours.forEach((h, i) => {
        const mv = h.models?.[m.id];
        if (mv && mv.snowfallIn != null) {
          cur.push(`${cur.length === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${ySnow(mv.snowfallIn).toFixed(1)}`);
        } else if (cur.length) {
          segs.push(cur.join(' '));
          cur = [];
        }
      });
      if (cur.length) segs.push(cur.join(' '));
      return segs
        .map(
          (d) =>
            `<path d="${d}" fill="none" stroke="${m.color}" stroke-width="2" stroke-linejoin="round" opacity="0.88"/>`
        )
        .join('');
    })
    .join('');

  // Dotted consensus freezing-level curve (secondary overlay)
  const freezePath = hours
    .map((h, i) =>
      h.freezingLevelFt != null
        ? `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yFreeze(h.freezingLevelFt).toFixed(1)}`
        : ''
    )
    .filter(Boolean)
    .join(' ');

  // Base elevation dashed reference line for freezing level
  const baseLineY = yFreeze(baseElevFt);

  // Rain bars (if any hour has rain >= 0.04)
  const rainBars = hours
    .map((h, i) => {
      if ((h.rainIn || 0) < 0.04) return '';
      const bh = Math.min(plotH * 0.45, (h.rainIn / 0.35) * plotH * 0.35);
      return `<rect x="${(xOf(i) - 2).toFixed(1)}" y="${(padT + plotH - bh).toFixed(1)}" width="4" height="${bh.toFixed(1)}" fill="#f97316" opacity="0.55"/>`;
    })
    .join('');

  // Shaded storm windows
  const windowRects = windows
    .map((w) => {
      const x1 = xOf(w.startIndex);
      const x2 = Math.max(x1 + 8, xOf(w.endIndex));
      return `<rect x="${x1.toFixed(1)}" y="${padT}" width="${(x2 - x1).toFixed(1)}" height="${plotH}" fill="rgba(56,189,248,0.14)" stroke="rgba(2,132,199,0.35)" stroke-dasharray="3 3"/>`;
    })
    .join('');

  // Clickable hit columns (stride by 2h for crisp hit targets without huge DOM)
  const step = Math.max(1, Math.floor(hours.length / 84));
  const hitRects = [];
  for (let i = 0; i < hours.length; i += step) {
    const x1 = xOf(i);
    const x2 = i + step < hours.length ? xOf(i + step) : padL + plotW;
    hitRects.push(
      `<rect class="chart-hit" data-fc-idx="${i}" x="${x1.toFixed(1)}" y="${padT}" width="${Math.max(4, x2 - x1).toFixed(1)}" height="${plotH}" fill="transparent"/>`
    );
  }

  // Cursor & aligned marker dots when an hour is inspected
  let cursorMarkup = '';
  if (selectedIndex != null && hours[selectedIndex]) {
    const h = hours[selectedIndex];
    const cx = xOf(selectedIndex);
    const dots = FORECAST_MODELS.filter((m) => visibleModels.has(m.id))
      .map((m) => {
        const mv = h.models?.[m.id];
        if (!mv || mv.snowfallIn == null) return '';
        return `<circle cx="${cx.toFixed(1)}" cy="${ySnow(mv.snowfallIn).toFixed(1)}" r="4.2" fill="${m.color}" stroke="var(--surface)" stroke-width="1.5"/>`;
      })
      .join('');
    const freezeDot =
      h.freezingLevelFt != null
        ? `<circle cx="${cx.toFixed(1)}" cy="${yFreeze(h.freezingLevelFt).toFixed(1)}" r="4" fill="var(--surface)" stroke="#ec4899" stroke-width="2"/>`
        : '';
    cursorMarkup = `<line x1="${cx.toFixed(1)}" y1="${padT}" x2="${cx.toFixed(1)}" y2="${padT + plotH}" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="3 2"/>${dots}${freezeDot}`;
  }

  // Linkified storm window chips rendered AFTER .chart-hit so clicks are never intercepted
  const windowChips = windows
    .map((w, idx) => {
      const cx = (xOf(w.startIndex) + xOf(w.endIndex)) / 2;
      const chipX = Math.max(padL + 22, Math.min(padL + plotW - 22, cx));
      return `<a href="#window-card-${idx + 1}" class="chart-window-chip" data-window-link="${idx + 1}" data-window-peak="${w.peakIndex}" tabindex="0">
        <rect x="${(chipX - 22).toFixed(1)}" y="5" width="44" height="20" rx="10" fill="var(--accent)"/>
        <text x="${chipX.toFixed(1)}" y="18.5" text-anchor="middle" fill="var(--accent-ink)" font-size="10.5" font-weight="800">${esc(w.id)}↓</text>
      </a>`;
    })
    .join('');

  const yTicks = [0, maxSnow / 2, maxSnow];

  return `<svg class="svg-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="7-Day Multi-Model Snow & Freezing Level Chart">
    ${bands
      .map((b) => {
        const yTop = ySnow(b.to);
        const yBot = ySnow(b.from);
        return `<rect x="${padL}" y="${yTop.toFixed(1)}" width="${plotW}" height="${(yBot - yTop).toFixed(1)}" fill="${b.fill}"/>
        <text x="${W - padR + 6}" y="${((yTop + yBot) / 2 + 3).toFixed(1)}" fill="var(--muted)" font-size="10" font-weight="600">${b.label}</text>`;
      })
      .join('')}

    ${windowRects}

    ${yTicks
      .map((t) => {
        const y = ySnow(t);
        return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1"/>
        <text x="${padL - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="var(--muted)" font-size="10">${esc(fmtSnow(t, unitSystem))}</text>`;
      })
      .join('')}

    ${dayTicks
      .map(
        (dt) => `<line x1="${xOf(dt.idx).toFixed(1)}" y1="${padT}" x2="${xOf(dt.idx).toFixed(1)}" y2="${padT + plotH}" stroke="var(--border)" stroke-width="1" opacity="0.65"/>
        <text x="${(xOf(dt.idx) + 3).toFixed(1)}" y="${H - 12}" fill="var(--muted)" font-size="10" font-weight="600">${esc(dt.label)}</text>`
      )
      .join('')}

    <!-- Base elevation freezing reference -->
    <line x1="${padL}" y1="${baseLineY.toFixed(1)}" x2="${padL + plotW}" y2="${baseLineY.toFixed(1)}" stroke="#ec4899" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.65"/>
    <rect x="${padL + plotW - 118}" y="${(baseLineY - 14).toFixed(1)}" width="114" height="14" rx="4" fill="var(--surface)" opacity="0.88"/>
    <text x="${padL + plotW - 6}" y="${(baseLineY - 4).toFixed(1)}" text-anchor="end" fill="#ec4899" font-size="9.5" font-weight="700">Base ${esc(fmtElev(baseElevFt, unitSystem))}</text>

    ${rainBars}
    ${freezePath ? `<path d="${freezePath}" fill="none" stroke="#ec4899" stroke-width="1.7" stroke-dasharray="3 3" opacity="0.85"/>` : ''}
    ${modelPaths}
    ${cursorMarkup}
    ${hitRects.join('')}
    ${windowChips}
  </svg>`;
}

/**
 * Synchronized Multi-Station History Charts aligned on real UTC ISO time:
 * 1) Snow Depth + Hourly Rain/Snow Precip Type Bars
 * 2) Air Temperature + 32°F Freezing Reference Line
 * 3) Wind & Gusts + 35 mph Lift Hold Caution Line
 */
export function renderHistoryCharts(seriesList = [], opts = {}) {
  const {
    lookbackHours = 48,
    selectedTs = null,
    unitSystem = 'imperial',
    nowMs = Date.now(),
  } = opts;

  const maxTs = nowMs;
  const minTs = nowMs - lookbackHours * 3600_000;
  const W = 740;
  const padL = 46;
  const padR = 24;
  const padT = 22;
  const padB = 28;
  const plotW = W - padL - padR;

  const xOf = (ts) => padL + ((Math.max(minTs, Math.min(maxTs, ts)) - minTs) / Math.max(1, maxTs - minTs)) * plotW;

  // Build shared X ticks (5 evenly spaced timestamps; anchor edges cleanly inside viewBox)
  const xTicks = [];
  for (let i = 0; i <= 4; i++) {
    const ts = minTs + ((maxTs - minTs) * i) / 4;
    const anchor = i === 0 ? 'start' : i === 4 ? 'end' : 'middle';
    xTicks.push({
      ts,
      x: xOf(ts),
      anchor,
      label: lookbackHours >= 72 ? fmtDayTick(new Date(ts).toISOString()) : fmtShortTime(new Date(ts).toISOString()),
    });
  }

  const slicePoints = (pts) => (pts || []).filter((p) => p.ts >= minTs && p.ts <= maxTs);

  const buildHitStrip = (H, plotH) => {
    const slices = 48;
    const out = [];
    for (let i = 0; i < slices; i++) {
      const ts = minTs + ((maxTs - minTs) * (i + 0.5)) / slices;
      const x1 = padL + (plotW * i) / slices;
      out.push(
        `<rect class="chart-hit" data-hist-ts="${Math.round(ts)}" x="${x1.toFixed(1)}" y="${padT}" width="${(plotW / slices + 0.5).toFixed(1)}" height="${plotH}" fill="transparent"/>`
      );
    }
    return out.join('');
  };

  // --- CHART 1: Snow Depth & Hourly Rain/Snow Precip Type ---
  const H1 = 210;
  const pH1 = H1 - padT - padB;
  const allDepths = seriesList.flatMap((s) => slicePoints(s.points).map((p) => p.snowDepthIn).filter((v) => v != null));
  const minD = allDepths.length ? Math.max(0, Math.floor((Math.min(...allDepths) - 4) / 5) * 5) : 0;
  const maxD = allDepths.length ? Math.ceil((Math.max(...allDepths) + 4) / 5) * 5 : 60;
  const yD = (v) => padT + pH1 - ((v - minD) / Math.max(1, maxD - minD)) * pH1;

  // Precip bars from primary enabled weather series
  const primaryWx = seriesList[0];
  const precipBars = primaryWx
    ? slicePoints(primaryWx.points)
        .map((p) => {
          const kind = classifyPrecipHour({
            snowfallIn: p.snowfallIn,
            rainIn: p.rainIn,
            precipIn: p.precipIn ?? p.precipDeltaIn,
            tempF: p.tempF,
          });
          if (kind === 'dry') return '';
          const mag = kind === 'rain' ? Math.min(1, (p.rainIn || 0.1) / 0.25) : Math.min(1, ((p.snowfallIn || 0.2) / 1.2));
          const bh = Math.max(4, mag * pH1 * 0.42);
          const color = kind === 'rain' ? '#f97316' : kind === 'mix' ? '#a855f7' : '#38bdf8';
          return `<rect x="${(xOf(p.ts) - 2.2).toFixed(1)}" y="${(padT + pH1 - bh).toFixed(1)}" width="4.4" height="${bh.toFixed(1)}" fill="${color}" opacity="0.55"/>`;
        })
        .join('')
    : '';

  const depthPaths = seriesList
    .map((s) => {
      const pts = slicePoints(s.points).filter((p) => p.snowDepthIn != null);
      if (pts.length < 2) return '';
      const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.ts).toFixed(1)},${yD(p.snowDepthIn).toFixed(1)}`).join(' ');
      return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round"/>`;
    })
    .join('');

  const cursor1 =
    selectedTs != null
      ? `<line x1="${xOf(selectedTs).toFixed(1)}" y1="${padT}" x2="${xOf(selectedTs).toFixed(1)}" y2="${padT + pH1}" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="3 2"/>`
      : '';

  const precipSvg = `<svg class="svg-chart" viewBox="0 0 ${W} ${H1}" role="img" aria-label="Historical Snow Depth and Rain/Snow Precip Type">
    ${[minD, Math.round((minD + maxD) / 2), maxD]
      .map((t) => `<line x1="${padL}" y1="${yD(t).toFixed(1)}" x2="${padL + plotW}" y2="${yD(t).toFixed(1)}" stroke="var(--border)" stroke-width="1"/>
        <text x="${padL - 6}" y="${(yD(t) + 3.5).toFixed(1)}" text-anchor="end" fill="var(--muted)" font-size="10">${esc(fmtDepth(t, unitSystem))}</text>`)
      .join('')}
    ${xTicks.map((t) => `<text x="${t.x.toFixed(1)}" y="${H1 - 8}" text-anchor="${t.anchor}" fill="var(--muted)" font-size="10">${esc(t.label)}</text>`).join('')}
    ${precipBars}
    ${depthPaths}
    ${cursor1}
    ${buildHitStrip(H1, pH1)}
  </svg>`;

  // --- CHART 2: Temperature + 32°F Freezing Reference Line ---
  const H2 = 195;
  const pH2 = H2 - padT - padB;
  const allTemps = seriesList.flatMap((s) => slicePoints(s.points).map((p) => p.tempF).filter((v) => v != null));
  const minT = allTemps.length ? Math.min(18, Math.floor((Math.min(...allTemps) - 3) / 5) * 5) : 15;
  const maxT = allTemps.length ? Math.max(40, Math.ceil((Math.max(...allTemps) + 3) / 5) * 5) : 45;
  const yT = (v) => padT + pH2 - ((v - minT) / Math.max(1, maxT - minT)) * pH2;
  const freezeY = yT(32);

  const tempPaths = seriesList
    .map((s) => {
      const pts = slicePoints(s.points).filter((p) => p.tempF != null);
      if (pts.length < 2) return '';
      const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.ts).toFixed(1)},${yT(p.tempF).toFixed(1)}`).join(' ');
      return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round"/>`;
    })
    .join('');

  const tempSvg = `<svg class="svg-chart" viewBox="0 0 ${W} ${H2}" role="img" aria-label="Historical Air Temperature with Freezing Line">
    ${[minT, 32, maxT]
      .map((t) => `<line x1="${padL}" y1="${yT(t).toFixed(1)}" x2="${padL + plotW}" y2="${yT(t).toFixed(1)}" stroke="${t === 32 ? '#0284c7' : 'var(--border)'}" stroke-width="${t === 32 ? 1.5 : 1}" ${t === 32 ? 'stroke-dasharray="5 4"' : ''}/>
        <text x="${padL - 6}" y="${(yT(t) + 3.5).toFixed(1)}" text-anchor="end" fill="${t === 32 ? '#0284c7' : 'var(--muted)'}" font-size="10" font-weight="${t === 32 ? 700 : 400}">${esc(fmtTemp(t, unitSystem))}</text>`)
      .join('')}
    ${xTicks.map((t) => `<text x="${t.x.toFixed(1)}" y="${H2 - 8}" text-anchor="${t.anchor}" fill="var(--muted)" font-size="10">${esc(t.label)}</text>`).join('')}
    <rect x="${padL + plotW - 102}" y="${(freezeY - 15).toFixed(1)}" width="98" height="15" rx="4" fill="var(--surface)" opacity="0.88"/>
    <text x="${padL + plotW - 6}" y="${(freezeY - 4).toFixed(1)}" text-anchor="end" fill="#0284c7" font-size="10" font-weight="700">Freezing ${esc(fmtTemp(32, unitSystem))}</text>
    ${tempPaths}
    ${selectedTs != null ? `<line x1="${xOf(selectedTs).toFixed(1)}" y1="${padT}" x2="${xOf(selectedTs).toFixed(1)}" y2="${padT + pH2}" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="3 2"/>` : ''}
    ${buildHitStrip(H2, pH2)}
  </svg>`;

  // --- CHART 3: Wind & Gusts ---
  const H3 = 185;
  const pH3 = H3 - padT - padB;
  const allWinds = seriesList.flatMap((s) =>
    slicePoints(s.points).flatMap((p) => [p.windMph, p.windGustMph]).filter((v) => v != null)
  );
  const maxW = Math.max(40, allWinds.length ? Math.ceil(Math.max(...allWinds) / 10) * 10 : 45);
  const yW = (v) => padT + pH3 - (Math.max(0, v) / maxW) * pH3;
  const holdY = yW(35);

  const windPaths = seriesList
    .map((s) => {
      const pts = slicePoints(s.points).filter((p) => p.windMph != null);
      if (pts.length < 2) return '';
      const avgD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.ts).toFixed(1)},${yW(p.windMph).toFixed(1)}`).join(' ');
      const gustPts = pts.filter((p) => p.windGustMph != null);
      const gustD = gustPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.ts).toFixed(1)},${yW(p.windGustMph).toFixed(1)}`).join(' ');
      return `<path d="${avgD}" fill="none" stroke="${s.color}" stroke-width="2"/>` +
        (gustD ? `<path d="${gustD}" fill="none" stroke="${s.color}" stroke-width="1.4" stroke-dasharray="3 3" opacity="0.72"/>` : '');
    })
    .join('');

  const windSvg = `<svg class="svg-chart" viewBox="0 0 ${W} ${H3}" role="img" aria-label="Historical Wind Speed and Gusts">
    ${[0, Math.round(maxW / 2), maxW]
      .map((t) => `<line x1="${padL}" y1="${yW(t).toFixed(1)}" x2="${padL + plotW}" y2="${yW(t).toFixed(1)}" stroke="var(--border)" stroke-width="1"/>
        <text x="${padL - 6}" y="${(yW(t) + 3.5).toFixed(1)}" text-anchor="end" fill="var(--muted)" font-size="10">${esc(fmtWind(t, unitSystem))}</text>`)
      .join('')}
    ${xTicks.map((t) => `<text x="${t.x.toFixed(1)}" y="${H3 - 8}" text-anchor="${t.anchor}" fill="var(--muted)" font-size="10">${esc(t.label)}</text>`).join('')}
    <line x1="${padL}" y1="${holdY.toFixed(1)}" x2="${padL + plotW}" y2="${holdY.toFixed(1)}" stroke="#f97316" stroke-width="1.3" stroke-dasharray="4 4" opacity="0.8"/>
    <rect x="${padL + plotW - 118}" y="${(holdY - 15).toFixed(1)}" width="114" height="15" rx="4" fill="var(--surface)" opacity="0.88"/>
    <text x="${padL + plotW - 6}" y="${(holdY - 4).toFixed(1)}" text-anchor="end" fill="#f97316" font-size="9.5" font-weight="700">Wind Hold ${esc(fmtWind(35, unitSystem))}</text>
    ${windPaths}
    ${selectedTs != null ? `<line x1="${xOf(selectedTs).toFixed(1)}" y1="${padT}" x2="${xOf(selectedTs).toFixed(1)}" y2="${padT + pH3}" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="3 2"/>` : ''}
    ${buildHitStrip(H3, pH3)}
  </svg>`;

  return { precipSvg, tempSvg, windSvg };
}

/**
 * Interactive Kirkland -> US-2 / I-90 Driving Corridor Route Map SVG.
 */
export function renderDriveRouteMap(routes = {}, selectedDestId = 'stevens') {
  const W = 640;
  const H = 272;
  const minLon = -122.32;
  const maxLon = -120.96;
  const minLat = 47.18;
  const maxLat = 47.92;
  const proj = (lon, lat) => [
    36 + ((lon - minLon) / (maxLon - minLon)) * (W - 72),
    22 + ((maxLat - lat) / (maxLat - minLat)) * (H - 52),
  ];

  const [kx, ky] = proj(ORIGIN_KIRKLAND.lon, ORIGIN_KIRKLAND.lat);

  const routeLines = Object.values(routes)
    .map((r) => {
      const active = r.spotId === selectedDestId;
      const pts = (r.coords || []).map(([lo, la]) => proj(lo, la).join(',')).join(' ');
      if (!pts) return '';
      const color = r.corridor === 'US-2' ? '#0284c7' : '#6366f1';
      return `<polyline points="${pts}" fill="none" stroke="${active ? 'var(--accent)' : color}"
        stroke-width="${active ? 4.5 : 2.5}" stroke-linecap="round" stroke-linejoin="round"
        opacity="${active ? 1 : 0.45}"/>`;
    })
    .join('');

  // Compute pill positions with iterative collision-push so closely spaced I-90 sno-parks never overlap
  const pinNodes = SPOTS.map((s) => {
    const [x, y] = proj(s.lon, s.lat);
    const r = routes[s.id];
    const eta = r ? `${r.durationMin}m` : `${s.baselineDriveMin}m`;
    const label = `${s.shortName} · ${eta}`;
    const w = Math.max(96, label.length * 6.4 + 20);
    const initOffsetY = s.id === 'snoqualmie' ? -24 : s.id === 'hyak' ? 24 : s.id === 'crystal_springs' ? -18 : s.id === 'cabin_creek' ? 24 : -22;
    const initOffsetX = s.id === 'stevens' ? -44 : s.id === 'hyak' ? -52 : s.id === 'crystal_springs' ? 42 : 0;
    return {
      s,
      x,
      y,
      lx: x + initOffsetX,
      ly: y + initOffsetY,
      w,
      h: 22,
      label,
    };
  });

  for (let iter = 0; iter < 24; iter++) {
    for (let i = 0; i < pinNodes.length; i++) {
      for (let j = i + 1; j < pinNodes.length; j++) {
        const a = pinNodes[i];
        const b = pinNodes[j];
        const dx = a.lx - b.lx;
        const dy = a.ly - b.ly;
        const minDx = (a.w + b.w) / 2 + 8;
        const minDy = (a.h + b.h) / 2 + 8;
        if (Math.abs(dx) < minDx && Math.abs(dy) < minDy) {
          const pushY = (minDy - Math.abs(dy)) / 2 + 1;
          if (dy <= 0) {
            a.ly -= pushY;
            b.ly += pushY;
          } else {
            a.ly += pushY;
            b.ly -= pushY;
          }
          const pushX = (minDx - Math.abs(dx)) * 0.2;
          if (dx <= 0) {
            a.lx -= pushX;
            b.lx += pushX;
          } else {
            a.lx += pushX;
            b.lx -= pushX;
          }
        }
      }
    }
    for (const n of pinNodes) {
      n.lx = Math.max(n.w / 2 + 8, Math.min(W - n.w / 2 - 8, n.lx));
      n.ly = Math.max(18, Math.min(H - 20, n.ly));
    }
  }

  const pins = pinNodes.map((n) => {
    const active = n.s.id === selectedDestId;
    return `<g class="drive-pin" data-drive-dest="${esc(n.s.id)}" tabindex="0" role="button">
      <line x1="${n.x.toFixed(1)}" y1="${n.y.toFixed(1)}" x2="${n.lx.toFixed(1)}" y2="${n.ly.toFixed(1)}" stroke="var(--border)" stroke-width="1.3"/>
      <circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${active ? 6 : 4.2}" fill="${active ? 'var(--accent)' : '#0f172a'}" stroke="var(--surface)" stroke-width="2"/>
      <rect x="${(n.lx - n.w / 2).toFixed(1)}" y="${(n.ly - n.h / 2).toFixed(1)}" width="${n.w.toFixed(1)}" height="${n.h}" rx="11"
        fill="${active ? 'var(--accent)' : 'var(--surface)'}" stroke="${active ? 'var(--accent)' : 'var(--border)'}" stroke-width="1.5"/>
      <text x="${n.lx.toFixed(1)}" y="${(n.ly + 3.5).toFixed(1)}" text-anchor="middle"
        fill="${active ? 'var(--accent-ink)' : 'var(--text)'}" font-size="10" font-weight="700">
        ${esc(n.label)}
      </text>
    </g>`;
  }).join('');

  const [u2x, u2y] = proj(-121.82, 47.84);
  const [i90x, i90y] = proj(-121.86, 47.49);

  return `<svg class="svg-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Kirkland Driving Route Map">
    ${renderCascadesBackdrop(W, H, proj, 'drive-map')}
    ${routeLines}
    <g>
      <rect x="${(u2x - 19).toFixed(1)}" y="${(u2y - 16).toFixed(1)}" width="38" height="15" rx="5" fill="var(--surface)" stroke="#0284c7" stroke-width="1.2"/>
      <text x="${u2x.toFixed(1)}" y="${(u2y - 5).toFixed(1)}" text-anchor="middle" fill="#0284c7" font-size="9" font-weight="800">US-2</text>
      <rect x="${(i90x - 17).toFixed(1)}" y="${(i90y + 7).toFixed(1)}" width="34" height="15" rx="5" fill="var(--surface)" stroke="#6366f1" stroke-width="1.2"/>
      <text x="${i90x.toFixed(1)}" y="${(i90y + 18).toFixed(1)}" text-anchor="middle" fill="#6366f1" font-size="9" font-weight="800">I-90</text>
    </g>
    <circle cx="${kx.toFixed(1)}" cy="${ky.toFixed(1)}" r="6.5" fill="#10b981" stroke="var(--surface)" stroke-width="2.5"/>
    <rect x="${(kx - 28).toFixed(1)}" y="${(ky + 11).toFixed(1)}" width="74" height="20" rx="6" fill="var(--surface)" stroke="var(--border)"/>
    <text x="${(kx + 9).toFixed(1)}" y="${(ky + 24.5).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="700">Kirkland</text>
    ${pins}
  </svg>`;
}
