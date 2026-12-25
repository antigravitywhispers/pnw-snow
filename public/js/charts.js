// Pure-SVG charts & corridor maps for PNW Snow Hub (zero external libraries).
import {
  FORECAST_MODELS,
  SPOTS,
  ORIGIN_KIRKLAND,
  classifyPrecipHour,
  classifyDriveEta,
  describeFreezeVsTerrain,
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
 * Crisp inline vector sky-condition icon (sunny / partly-cloudy / cloudy) that
 * renders consistently across Daylight/Dusk themes and all mobile/desktop OSes.
 */
export function renderSkyIconSvg(skyState = 'partly-cloudy', size = 18) {
  const s = Number(size) || 18;
  if (skyState === 'sunny') {
    return `<svg class="sky-ico sky-ico-sunny" width="${s}" height="${s}" viewBox="0 0 24 24" role="img" aria-label="Sunny" fill="none">
      <circle cx="12" cy="12" r="4.6" fill="#f59e0b"/>
      <g stroke="#f59e0b" stroke-width="2" stroke-linecap="round">
        <line x1="12" y1="2.4" x2="12" y2="5.0"/>
        <line x1="12" y1="19.0" x2="12" y2="21.6"/>
        <line x1="2.4" y1="12" x2="5.0" y2="12"/>
        <line x1="19.0" y1="12" x2="21.6" y2="12"/>
        <line x1="5.2" y1="5.2" x2="7.0" y2="7.0"/>
        <line x1="17.0" y1="17.0" x2="18.8" y2="18.8"/>
        <line x1="18.8" y1="5.2" x2="17.0" y2="7.0"/>
        <line x1="7.0" y1="17.0" x2="5.2" y2="18.8"/>
      </g>
    </svg>`;
  }
  if (skyState === 'cloudy') {
    return `<svg class="sky-ico sky-ico-cloudy" width="${s}" height="${s}" viewBox="0 0 24 24" role="img" aria-label="Cloudy" fill="none">
      <path d="M7.2 18.2h10.2a4.1 4.1 0 0 0 .5-8.16A5.6 5.6 0 0 0 7.1 8.5a4.5 4.5 0 0 0 .1 9.7Z" fill="var(--muted)" fill-opacity="0.28" stroke="var(--muted)" stroke-width="1.65" stroke-linejoin="round"/>
    </svg>`;
  }
  return `<svg class="sky-ico sky-ico-partly" width="${s}" height="${s}" viewBox="0 0 24 24" role="img" aria-label="Partly Cloudy" fill="none">
    <circle cx="9.2" cy="9.2" r="3.4" fill="#f59e0b"/>
    <g stroke="#f59e0b" stroke-width="1.7" stroke-linecap="round">
      <line x1="9.2" y1="2.8" x2="9.2" y2="4.4"/>
      <line x1="2.8" y1="9.2" x2="4.4" y2="9.2"/>
      <line x1="4.7" y1="4.7" x2="5.9" y2="5.9"/>
      <line x1="13.7" y1="4.7" x2="12.5" y2="5.9"/>
    </g>
    <path d="M8.6 19h8.8a3.6 3.6 0 0 0 .4-7.16A4.9 4.9 0 0 0 8.5 10.5a3.9 3.9 0 0 0 .1 8.5Z" fill="var(--surface)" stroke="var(--muted)" stroke-width="1.65" stroke-linejoin="round"/>
  </svg>`;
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
 * Option B + Option E: Vertical Mini Snow-Stake Gauge + Organic Mountain Silhouette
 * with Horizontally Shaded Ski-Area Band & Snowflake/Droplet 32°F Freeze Line.
 */
export function renderSnowStakeGaugeSvg(snap, maxBaseIn = 80, unitSystem = 'imperial') {
  const maxBase = Math.max(60, Number(maxBaseIn) || 80);
  const stakeTop = 22;
  const stakeBot = 112;
  const stakeH = stakeBot - stakeTop;
  const yDepth = (v) => stakeBot - (Math.min(maxBase, Math.max(0, v)) / maxBase) * stakeH;

  const hasBase = snap.baseDepthIn != null && Number.isFinite(Number(snap.baseDepthIn));
  const s48 = Math.max(0, Number(snap.snow48In) || 0);
  const s24 = Math.max(0, Number(snap.snow24In) || 0);
  const s12 = Math.max(0, Number(snap.snow12In) || 0);
  const totalDepth = hasBase ? Math.max(Number(snap.baseDepthIn), s48, s24, s12) : Math.max(s48, s24, s12);

  const baseTopY = yDepth(totalDepth);
  const settledIn = Math.max(0, totalDepth - s48);
  const settledTopY = yDepth(settledIn);
  const y24Start = yDepth(settledIn + Math.max(0, s48 - s24));
  const y12Start = yDepth(Math.max(0, totalDepth - s12));

  // Elevation axis (1,500 ft -> max(6,500, freeze+400))
  const frzFt = snap.freezingLevelFt != null ? Number(snap.freezingLevelFt) : null;
  const minE = 1500;
  const maxE = Math.max(6500, frzFt != null ? Math.ceil((frzFt + 400) / 500) * 500 : 6500);
  const yElev = (ft) => stakeBot - ((Math.min(maxE, Math.max(minE, ft)) - minE) / (maxE - minE)) * stakeH;
  const baseElevFt = snap.baseElevFt || 3000;
  const summitElevFt = snap.summitElevFt || baseElevFt + 1500;
  const yBaseE = yElev(baseElevFt);
  const ySumE = yElev(summitElevFt);
  const bandH = Math.max(5, yBaseE - ySumE);
  const yFrzE = frzFt != null ? Math.min(108, Math.max(28, yElev(frzFt))) : yBaseE;
  const pillY = Math.min(86, Math.max(24, yFrzE - 15));

  // Prevent Top / Base elevation labels from colliding on narrower XC vertical bands
  let topLblY = ySumE + 3;
  let baseLblY = yBaseE + 3;
  if (baseLblY - topLblY < 11) {
    const mid = (topLblY + baseLblY) / 2;
    topLblY = mid - 5.8;
    baseLblY = mid + 5.8;
  }

  // Organic alpine mountain contour (Option B silhouette + Option A horizontal Ski Area band)
  const mLeft = 160;
  const mPeakX = 202;
  const mRight = 248;
  const mBot = 113;
  const mPeakY = Math.min(58, Math.max(21, ySumE - 12));
  const mH = mBot - mPeakY;
  const yM = (frac) => (mPeakY + mH * frac).toFixed(1);
  const mtnOutlinePath =
    `M ${mLeft},${yM(0.95)} ` +
    `C 175,${yM(0.89)} 185,${yM(0.56)} 193.5,${yM(0.22)} ` +
    `C 197.5,${yM(0.05)} 199.5,${yM(0)} ${mPeakX},${yM(0)} ` +
    `C 204.5,${yM(0)} 207,${yM(0.06)} 211,${yM(0.22)} ` +
    `C 214.5,${yM(0.35)} 217.5,${yM(0.37)} 221,${yM(0.43)} ` +
    `C 228,${yM(0.58)} 235,${yM(0.88)} ${mRight},${yM(0.95)}`;
  const mtnFillPath = `${mtnOutlinePath} L ${mRight},${mBot} L ${mLeft},${mBot} Z`;
  const clipId = `mtn-clip-${String(snap.id || 'spot').replace(/[^a-z0-9_-]/gi, '')}`;

  const frzInfo = describeFreezeVsTerrain(frzFt, baseElevFt, unitSystem);
  const fmtTickDepth = (v) => (unitSystem === 'metric' ? `${Math.round(v * 2.54)}` : `${Math.round(v)}"`);
  const fmtElevShort = (ft) =>
    unitSystem === 'metric' ? `${Math.round(ft * 0.3048)}m` : `${(ft / 1000).toFixed(1)}k`;
  const stakeScaleLbl =
    unitSystem === 'metric'
      ? `SNOW STAKE (0–${Math.round(maxBase * 2.54)}cm)`
      : `SNOW STAKE (0–${Math.round(maxBase)}")`;
  const frzHdrLbl = unitSystem === 'metric' ? '0°C FREEZE vs TERRAIN' : '32°F FREEZE vs TERRAIN';
  const depthTopLbl = hasBase ? fmtDepth(snap.baseDepthIn, unitSystem) : `${fmtSnow(s48, unitSystem)}`;
  const depthSubLbl = hasBase ? `+${fmtSnow(s24, unitSystem)} 24h` : `48h · +${fmtSnow(s24, unitSystem)} 24h`;
  const areaLabel = snap.type === 'xc' ? 'Trails' : 'Ski Area';

  // Crisp vector snowflake (above freeze line) and water droplet (below freeze line)
  const iconX = 224;
  const flakeY = yFrzE - 8.2;
  const dropY = yFrzE + 8.5;
  const rF = 3.8;
  const dF = (rF * 0.866).toFixed(1);
  const hF = (rF * 0.5).toFixed(1);
  const snowflakeSvg = `<g transform="translate(${iconX},${flakeY.toFixed(1)})" aria-hidden="true">
    <circle cx="0" cy="0" r="4.8" fill="var(--surface)" fill-opacity="0.72"/>
    <g stroke="var(--snow-24)" stroke-width="0.95" stroke-linecap="round" fill="none">
      <line x1="0" y1="${-rF}" x2="0" y2="${rF}"/>
      <line x1="${-dF}" y1="${-hF}" x2="${dF}" y2="${hF}"/>
      <line x1="${-dF}" y1="${hF}" x2="${dF}" y2="${-hF}"/>
      <circle cx="0" cy="0" r="1.1" fill="var(--surface)" stroke="var(--snow-24)" stroke-width="0.8"/>
    </g>
  </g>`;
  const dropletSvg = `<path d="M ${iconX},${(dropY - 3.9).toFixed(1)} C ${iconX},${(dropY - 3.9).toFixed(1)} ${iconX + 2.8},${(dropY - 0.1).toFixed(1)} ${iconX + 2.8},${(dropY + 1.5).toFixed(1)} A 2.8,2.8 0 1 1 ${iconX - 2.8},${(dropY + 1.5).toFixed(1)} C ${iconX - 2.8},${(dropY - 0.1).toFixed(1)} ${iconX},${(dropY - 3.9).toFixed(1)} ${iconX},${(dropY - 3.9).toFixed(1)} Z" fill="var(--surface)" fill-opacity="0.82" stroke="var(--muted)" stroke-width="0.95" aria-hidden="true"/>`;

  return `<svg viewBox="0 0 338 126" role="img" aria-label="${esc(snap.name)} snow stake and freezing level">
    <defs>
      <clipPath id="${esc(clipId)}">
        <path d="${mtnFillPath}"/>
      </clipPath>
    </defs>

    <text x="4" y="12" fill="var(--muted)" font-size="8.8" font-weight="700">${esc(stakeScaleLbl)}</text>
    ${[0, maxBase / 2, maxBase]
      .map((v) => {
        const y = yDepth(v);
        return `<line x1="25" y1="${y.toFixed(1)}" x2="106" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1" stroke-dasharray="${v === maxBase / 2 ? '3 2' : ''}"/>
          <text x="22" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--muted)" font-size="8.4">${esc(fmtTickDepth(v))}</text>`;
      })
      .join('')}

    <!-- Stake track -->
    <rect x="34" y="${stakeTop}" width="34" height="${stakeH}" rx="6" fill="var(--base-track)"/>
    ${settledIn > 0 ? `<rect x="34" y="${settledTopY.toFixed(1)}" width="34" height="${Math.max(2, stakeBot - settledTopY).toFixed(1)}" rx="4" fill="var(--base-fill)" opacity="0.65"/>` : ''}
    ${s48 > 0 ? `<rect x="34" y="${baseTopY.toFixed(1)}" width="34" height="${Math.max(2.5, settledTopY - baseTopY).toFixed(1)}" rx="3" fill="var(--snow-48)" opacity="0.72"/>` : ''}
    ${s24 > 0 ? `<rect x="34" y="${baseTopY.toFixed(1)}" width="34" height="${Math.max(2.5, y24Start - baseTopY).toFixed(1)}" rx="3" fill="var(--snow-24)"/>` : ''}
    ${s12 > 0 ? `<rect x="34" y="${baseTopY.toFixed(1)}" width="34" height="${Math.max(2.5, y12Start - baseTopY).toFixed(1)}" rx="3" fill="var(--snow-12)"/>` : ''}

    <text x="73" y="${Math.min(100, Math.max(32, baseTopY + 5)).toFixed(1)}" fill="var(--text)" font-size="10.6" font-weight="800">${esc(depthTopLbl)}</text>
    <text x="73" y="${Math.min(112, Math.max(44, baseTopY + 17)).toFixed(1)}" fill="var(--accent)" font-size="8.3" font-weight="700">${esc(depthSubLbl)}</text>

    <line x1="118" y1="8" x2="118" y2="118" stroke="var(--border)" stroke-width="1"/>

    <!-- Option E: Organic mountain silhouette + horizontally shaded Ski Area band + freeze-line icons -->
    <text x="125" y="12" fill="var(--muted)" font-size="8.8" font-weight="700">${esc(frzHdrLbl)}</text>

    <!-- Soft horizontal guide wash extending from Top/Base ticks into the mountain -->
    <rect x="${mLeft}" y="${ySumE.toFixed(1)}" width="${mPeakX - mLeft}" height="${bandH.toFixed(1)}" fill="var(--accent)" opacity="0.11"/>
    ${bandH >= 20 ? `<text x="${mLeft + 2}" y="${(ySumE + bandH / 2 + 2.3).toFixed(1)}" fill="var(--muted)" font-size="6.1" font-weight="700" opacity="0.9">${esc(areaLabel)}</text>` : ''}

    <!-- Soft muted mountain body -->
    <path d="${mtnFillPath}" fill="var(--base-track)" opacity="0.65"/>

    <!-- Horizontally shaded translucent sky-blue Ski Area band clipped cleanly to the mountain -->
    <g clip-path="url(#${esc(clipId)})">
      <rect x="${mLeft - 2}" y="${ySumE.toFixed(1)}" width="${mRight - mLeft + 4}" height="${bandH.toFixed(1)}" fill="var(--accent)" opacity="0.36"/>
      <line x1="${mLeft - 2}" y1="${ySumE.toFixed(1)}" x2="${mRight + 2}" y2="${ySumE.toFixed(1)}" stroke="var(--accent)" stroke-width="0.9" opacity="0.6"/>
      <line x1="${mLeft - 2}" y1="${yBaseE.toFixed(1)}" x2="${mRight + 2}" y2="${yBaseE.toFixed(1)}" stroke="var(--accent)" stroke-width="0.9" opacity="0.6"/>
    </g>

    <!-- Clean fine-line mountain contour -->
    <path d="${mtnOutlinePath}" fill="none" stroke="var(--muted)" stroke-width="1.35" stroke-linecap="round" opacity="0.82"/>

    <!-- Top & Base elevation ticks and labels -->
    <line x1="${mLeft - 1}" y1="${ySumE.toFixed(1)}" x2="${mLeft + 4}" y2="${ySumE.toFixed(1)}" stroke="var(--muted)" stroke-width="1" opacity="0.8"/>
    <line x1="${mLeft - 1}" y1="${yBaseE.toFixed(1)}" x2="${mLeft + 4}" y2="${yBaseE.toFixed(1)}" stroke="var(--muted)" stroke-width="1" opacity="0.8"/>
    <text x="${mLeft - 3}" y="${topLblY.toFixed(1)}" text-anchor="end" fill="var(--muted)" font-size="7.7" font-weight="700">Top ${esc(fmtElevShort(summitElevFt))}</text>
    <text x="${mLeft - 3}" y="${baseLblY.toFixed(1)}" text-anchor="end" fill="var(--text)" font-size="7.8" font-weight="700">Base ${esc(fmtElevShort(baseElevFt))}</text>

    ${
      frzFt != null
        ? `<line x1="${mLeft + 5}" y1="${yFrzE.toFixed(1)}" x2="236" y2="${yFrzE.toFixed(1)}" stroke="${frzInfo.color}" stroke-width="1.95"/>
           <circle cx="${mPeakX}" cy="${yFrzE.toFixed(1)}" r="3.4" fill="${frzInfo.color}" stroke="var(--surface)" stroke-width="1.4"/>
           ${snowflakeSvg}
           ${dropletSvg}`
        : ''
    }

    <rect x="236" y="${pillY.toFixed(1)}" width="99" height="30" rx="6" fill="var(--surface-2)" stroke="${frzInfo.color}" stroke-width="1.15"/>
    <text x="241" y="${(pillY + 12.5).toFixed(1)}" fill="${frzInfo.color}" font-size="8.6" font-weight="800">${esc(frzInfo.title)}</text>
    <text x="241" y="${(pillY + 24).toFixed(1)}" fill="var(--muted)" font-size="7.5" font-weight="600">${esc(frzInfo.note)}</text>
  </svg>`;
}

/**
 * Upgraded Synchronized 3-Panel 7-Day Forecast Meteogram:
 * 1) Hourly Snowfall Consensus Median + Min-Max Multi-Model Uncertainty Ribbon (+ optional 4 ghost lines)
 * 2) Dedicated 32°F Freezing-Level Curve vs Shaded Base-Summit Elevation Band (orange danger fill above Base)
 * 3) Ridge Wind Gusts with 35+ mph Lift-Hold Danger Band
 * Responsive 1:1 SVG viewBox scaling prevents micro-text on 390px phones.
 */
export function renderForecastChart(hours = [], opts = {}) {
  if (!hours.length) {
    return '<div class="empty-note">Forecast data unavailable.</div>';
  }
  const {
    visibleModels = new Set(FORECAST_MODELS.map((m) => m.id)),
    showGhostModels = false,
    selectedIndex = null,
    selectedDayKey = null,
    windows = [],
    baseElevFt = 3000,
    summitElevFt = 5000,
    spotName = 'Resort',
    unitSystem = 'imperial',
    containerWidth = 760,
  } = opts;

  const W = Math.max(336, Math.min(1120, Math.round(containerWidth || 760)));
  const isCompact = W < 560;
  const padL = isCompact ? 38 : 50;
  const padR = isCompact ? 12 : 18;
  const plotW = W - padL - padR;

  const p1Top = 46;
  const p1H = isCompact ? 110 : 136;
  const p2Top = p1Top + p1H + 30;
  const p2H = isCompact ? 96 : 114;
  const p3Top = p2Top + p2H + 30;
  const p3H = isCompact ? 62 : 74;
  const H = p3Top + p3H + 26;

  const activeModels = FORECAST_MODELS.filter((m) => visibleModels.has(m.id));
  const xOf = (idx) => padL + (idx / Math.max(1, hours.length - 1)) * plotW;

  // Compute hourly median, min, max snow rate across visible models
  const stats = hours.map((h) => {
    const vals = activeModels
      .map((m) => h.models?.[m.id]?.snowfallIn)
      .filter((v) => v != null && Number.isFinite(Number(v)))
      .map(Number)
      .sort((a, b) => a - b);
    if (!vals.length) {
      const fb = Number(h.snowfallIn) || 0;
      return { minS: fb, medS: fb, maxS: fb };
    }
    const mid = Math.floor(vals.length / 2);
    const medS = vals.length % 2 === 1 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
    return { minS: vals[0], medS, maxS: vals[vals.length - 1] };
  });

  let maxRate = 1.0;
  for (const s of stats) maxRate = Math.max(maxRate, s.maxS);
  maxRate = Math.max(1.0, Math.ceil(maxRate * 4) / 4);
  const ySnow = (v) => p1Top + p1H - (Math.min(maxRate, Math.max(0, v)) / maxRate) * p1H;

  // Selected day column bounds
  let selDayRect = '';
  if (selectedDayKey) {
    const firstIdx = hours.findIndex((h) => h.dateKey === selectedDayKey);
    let lastIdx = -1;
    for (let i = hours.length - 1; i >= 0; i--) {
      if (hours[i].dateKey === selectedDayKey) {
        lastIdx = i;
        break;
      }
    }
    if (firstIdx >= 0 && lastIdx >= firstIdx) {
      const x1 = xOf(firstIdx);
      const x2 = xOf(Math.min(hours.length - 1, lastIdx + 1));
      selDayRect = `<rect x="${x1.toFixed(1)}" y="${p1Top}" width="${Math.max(8, x2 - x1).toFixed(1)}" height="${p3Top + p3H - p1Top}" fill="var(--accent)" opacity="0.09"/>`;
    }
  }

  // Day gridlines & centered day labels
  const dayStarts = [];
  let prevDay = null;
  hours.forEach((h, i) => {
    if (h.dateKey !== prevDay) {
      dayStarts.push({ idx: i, dateKey: h.dateKey, timeIso: h.timeIso });
      prevDay = h.dateKey;
    }
  });
  const dayGridSvg = dayStarts
    .map((ds, dIdx) => {
      const x1 = xOf(ds.idx);
      const nextIdx = dIdx + 1 < dayStarts.length ? dayStarts[dIdx + 1].idx : hours.length - 1;
      const midX = (x1 + xOf(nextIdx)) / 2;
      const isSel = ds.dateKey === selectedDayKey;
      const fullLbl = fmtDayTick(ds.timeIso);
      const compactLbl = fullLbl.split(' ')[0];
      return `<line x1="${x1.toFixed(1)}" y1="${p1Top}" x2="${x1.toFixed(1)}" y2="${p3Top + p3H}" stroke="var(--border)" stroke-width="1" opacity="0.72"/>
        ${dIdx < 7 ? `<text x="${midX.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="${isSel ? 'var(--accent)' : 'var(--muted)'}" font-size="${isCompact ? 9.3 : 10.3}" font-weight="${isSel ? '800' : '600'}">${esc(isCompact ? compactLbl : fullLbl)}</text>` : ''}`;
    })
    .join('');

  // +48h high-res handoff annotation
  const handoffIdx = hours.findIndex((h, idx) => idx >= 44 && !h.models?.gfs_hrrr && !h.models?.gem_hrdps_continental);
  const x48Idx = handoffIdx > 0 ? handoffIdx : hours.length > 52 ? 48 : -1;
  const handoffSvg =
    x48Idx > 0
      ? `<line x1="${xOf(x48Idx).toFixed(1)}" y1="${p1Top}" x2="${xOf(x48Idx).toFixed(1)}" y2="${p1Top + p1H}" stroke="var(--muted)" stroke-width="1.1" stroke-dasharray="3 3" opacity="0.72"/>
         <text x="${(xOf(x48Idx) + 4).toFixed(1)}" y="${p1Top + 13}" fill="var(--muted)" font-size="${isCompact ? 8.2 : 9.2}" font-weight="700">${isCompact ? '+48h Global →' : '+48h · HRRR/HRDPS end → ECMWF/GFS'}</text>`
      : '';

  // Panel 1: Uncertainty Ribbon + Consensus Median + Optional 4 Ghost Models + Rain Bars
  const upperPts = stats.map((s, i) => `${xOf(i).toFixed(1)},${ySnow(s.maxS).toFixed(1)}`);
  const lowerPts = [...stats].reverse().map((s, r) => `${xOf(stats.length - 1 - r).toFixed(1)},${ySnow(s.minS).toFixed(1)}`);
  const ribbonPoly = `M${upperPts.join(' L')} L${lowerPts.join(' L')} Z`;
  const medLine = stats.map((s, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${ySnow(s.medS).toFixed(1)}`).join(' ');

  const ghostLines = showGhostModels
    ? activeModels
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
          const dashed = m.id === 'gfs_global' || m.id === 'gem_hrdps_continental';
          return segs
            .map(
              (d) =>
                `<path d="${d}" fill="none" stroke="${m.color}" stroke-width="1.35" opacity="0.78" ${dashed ? 'stroke-dasharray="3 2"' : ''}/>`
            )
            .join('');
        })
        .join('')
    : '';

  const rainBars = hours
    .map((h, i) => {
      if ((h.rainIn || 0) < 0.03) return '';
      const bh = Math.min(p1H * 0.62, (h.rainIn / 0.25) * p1H * 0.52);
      const bw = Math.max(2.5, plotW / 135);
      return `<rect x="${(xOf(i) - bw / 2).toFixed(1)}" y="${(p1Top + p1H - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="var(--rain)" opacity="0.68" rx="1"/>`;
    })
    .join('');

  // Panel 2: Freezing Level vs Base-Summit Terrain Band
  const freezeVals = hours.map((h) => h.freezingLevelFt).filter((v) => v != null && Number.isFinite(Number(v)));
  const minE = 1000;
  const maxE = Math.max(6500, summitElevFt + 600, freezeVals.length ? Math.ceil((Math.max(...freezeVals) + 300) / 500) * 500 : 6500);
  const yElev = (ft) => p2Top + p2H - ((Math.min(maxE, Math.max(minE, ft)) - minE) / (maxE - minE)) * p2H;
  const yBase = yElev(baseElevFt);
  const ySummit = yElev(Math.max(baseElevFt + 500, summitElevFt));

  const freezeSegs = [];
  let curF = [];
  hours.forEach((h, i) => {
    if (h.freezingLevelFt != null) {
      curF.push({ i, ft: Number(h.freezingLevelFt) });
    } else if (curF.length) {
      freezeSegs.push(curF);
      curF = [];
    }
  });
  if (curF.length) freezeSegs.push(curF);

  const freezeLine = freezeSegs
    .map((seg) => seg.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${xOf(p.i).toFixed(1)},${yElev(p.ft).toFixed(1)}`).join(' '))
    .join(' ');

  // Orange danger fill strictly where freezingLevelFt > baseElevFt
  const dangerSegs = [];
  let curD = [];
  hours.forEach((h, i) => {
    if (h.freezingLevelFt != null && Number(h.freezingLevelFt) > baseElevFt) {
      curD.push({ i, ft: Number(h.freezingLevelFt) });
    } else if (curD.length) {
      dangerSegs.push(curD);
      curD = [];
    }
  });
  if (curD.length) dangerSegs.push(curD);

  const dangerPolys = dangerSegs
    .map((seg) => {
      const top = seg.map((p) => `${xOf(p.i).toFixed(1)},${yElev(p.ft).toFixed(1)}`).join(' L');
      const xStart = xOf(seg[0].i).toFixed(1);
      const xEnd = xOf(seg[seg.length - 1].i).toFixed(1);
      return `<path d="M${xStart},${yBase.toFixed(1)} L${top} L${xEnd},${yBase.toFixed(1)} Z" fill="var(--rain)" opacity="0.34"/>`;
    })
    .join('');

  const coldFill = freezeSegs
    .map((seg) => {
      const pts = seg.map((p) => `${xOf(p.i).toFixed(1)},${Math.max(yBase, yElev(p.ft)).toFixed(1)}`).join(' L');
      return `<path d="M${xOf(seg[0].i).toFixed(1)},${(p2Top + p2H).toFixed(1)} L${pts} L${xOf(seg[seg.length - 1].i).toFixed(1)},${(p2Top + p2H).toFixed(1)} Z" fill="var(--accent)" opacity="0.11"/>`;
    })
    .join('');

  // Peak warm-spike callout if freezing exceeds Base
  let peakWarmSvg = '';
  let peakWarmIdx = -1;
  let peakWarmFt = baseElevFt;
  hours.forEach((h, i) => {
    if (h.freezingLevelFt != null && Number(h.freezingLevelFt) > peakWarmFt + 150) {
      peakWarmFt = Number(h.freezingLevelFt);
      peakWarmIdx = i;
    }
  });
  if (peakWarmIdx >= 0) {
    const wx = xOf(peakWarmIdx);
    const wy = yElev(peakWarmFt);
    const onRight = wx < padL + plotW * 0.72;
    peakWarmSvg = `<circle cx="${wx.toFixed(1)}" cy="${wy.toFixed(1)}" r="3.8" fill="var(--rain)" stroke="var(--surface)" stroke-width="1.4"/>
      <text x="${(wx + (onRight ? 6 : -6)).toFixed(1)}" y="${Math.max(p2Top + 11, wy - 4).toFixed(1)}" text-anchor="${onRight ? 'start' : 'end'}" fill="var(--orange)" font-size="${isCompact ? 8.3 : 9.3}" font-weight="800">${esc(fmtElev(peakWarmFt, unitSystem))} Warm</text>`;
  }

  // Panel 3: Ridge Wind (Sustained Avg + Gusts) + 35 mph Lift-Hold Danger Strip
  const sustVals = hours.map((h) => Number(h.windMph ?? h.windGustMph) || 0);
  const gustVals = hours.map((h) => Math.max(Number(h.windGustMph ?? h.windMph) || 0, Number(h.windMph) || 0));
  const maxW = Math.max(50, Math.ceil((Math.max(...gustVals, 40) + 4) / 10) * 10);
  const yWind = (w) => p3Top + p3H - (Math.min(maxW, Math.max(0, w)) / maxW) * p3H;
  const yHold = yWind(35);
  const sustLine = sustVals.map((s, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yWind(s).toFixed(1)}`).join(' ');
  const windLine = gustVals.map((g, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yWind(g).toFixed(1)}`).join(' ');
  const gustTopPts = gustVals.map((g, i) => `${xOf(i).toFixed(1)},${yWind(g).toFixed(1)}`);
  const sustBotPts = [...sustVals].reverse().map((s, r) => `${xOf(sustVals.length - 1 - r).toFixed(1)},${yWind(s).toFixed(1)}`);
  const windBandArea = `M${gustTopPts.join(' L')} L${sustBotPts.join(' L')} Z`;
  const sustArea = `M${xOf(0).toFixed(1)},${(p3Top + p3H).toFixed(1)} ${sustVals.map((s, i) => `L${xOf(i).toFixed(1)},${yWind(s).toFixed(1)}`).join(' ')} L${xOf(hours.length - 1).toFixed(1)},${(p3Top + p3H).toFixed(1)} Z`;

  // Collision-pushed Storm Window chips (plus warm rain spike chip if applicable)
  const chipNodes = windows.map((w, idx) => {
    const cx = (xOf(w.startIndex) + xOf(w.endIndex)) / 2;
    const lbl = isCompact ? `${w.id}·${fmtSnow(w.totalSnowIn, unitSystem)}` : `${w.id} · ${fmtSnow(w.totalSnowIn, unitSystem)}`;
    const pw = Math.max(isCompact ? 48 : 66, lbl.length * (isCompact ? 5.6 : 6.2) + 12);
    return {
      kind: 'storm',
      idx: idx + 1,
      peak: w.peakIndex,
      cx: Math.max(padL + pw / 2 + 2, Math.min(padL + plotW - pw / 2 - 2, cx)),
      pw,
      lbl,
      fill: w.tier === 'epic' ? 'var(--pow-epic)' : 'var(--accent)',
      ink: w.tier === 'epic' ? '#ffffff' : 'var(--accent-ink)',
    };
  });
  if (peakWarmIdx >= 0 && hours.some((h) => (h.rainIn || 0) >= 0.06)) {
    const lbl = isCompact ? `Rain ${(peakWarmFt / 1000).toFixed(1)}k` : `⚠ Rain ${fmtElev(peakWarmFt, unitSystem)}`;
    const pw = Math.max(isCompact ? 54 : 84, lbl.length * (isCompact ? 5.4 : 6.0) + 12);
    chipNodes.push({
      kind: 'rain',
      idx: 0,
      peak: peakWarmIdx,
      cx: Math.max(padL + pw / 2 + 2, Math.min(padL + plotW - pw / 2 - 2, xOf(peakWarmIdx))),
      pw,
      lbl,
      fill: 'var(--orange)',
      ink: '#ffffff',
    });
  }
  chipNodes.sort((a, b) => a.cx - b.cx);
  for (let pass = 0; pass < 12; pass++) {
    for (let i = 0; i < chipNodes.length - 1; i++) {
      const a = chipNodes[i];
      const b = chipNodes[i + 1];
      const overlap = a.cx + a.pw / 2 + 4 - (b.cx - b.pw / 2);
      if (overlap > 0) {
        a.cx -= overlap / 2;
        b.cx += overlap / 2;
      }
    }
    for (const c of chipNodes) {
      c.cx = Math.max(padL + c.pw / 2 + 2, Math.min(padL + plotW - c.pw / 2 - 2, c.cx));
    }
  }

  // Clickable hit columns across all 3 panels
  const step = Math.max(1, Math.floor(hours.length / 84));
  const hitRects = [];
  for (let i = 0; i < hours.length; i += step) {
    const x1 = xOf(i);
    const x2 = i + step < hours.length ? xOf(i + step) : padL + plotW;
    hitRects.push(
      `<rect class="chart-hit" data-fc-idx="${i}" x="${x1.toFixed(1)}" y="${p1Top}" width="${Math.max(4, x2 - x1).toFixed(1)}" height="${p3Top + p3H - p1Top}" fill="transparent"/>`
    );
  }

  // Full-height interactive crosshair cursor across all 3 panels
  let cursorMarkup = '';
  if (selectedIndex != null && hours[selectedIndex]) {
    const h = hours[selectedIndex];
    const cx = xOf(selectedIndex);
    const st = stats[selectedIndex];
    const sW = sustVals[selectedIndex];
    const g = gustVals[selectedIndex];
    cursorMarkup = `<line x1="${cx.toFixed(1)}" y1="${p1Top}" x2="${cx.toFixed(1)}" y2="${p3Top + p3H}" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="3 2"/>
      <circle cx="${cx.toFixed(1)}" cy="${ySnow(st.medS).toFixed(1)}" r="4" fill="var(--accent)" stroke="var(--surface)" stroke-width="1.5"/>
      ${h.freezingLevelFt != null ? `<circle cx="${cx.toFixed(1)}" cy="${yElev(Number(h.freezingLevelFt)).toFixed(1)}" r="4" fill="${Number(h.freezingLevelFt) > baseElevFt ? 'var(--rain)' : 'var(--accent)'}" stroke="var(--surface)" stroke-width="1.5"/>` : ''}
      <circle cx="${cx.toFixed(1)}" cy="${yWind(sW).toFixed(1)}" r="3.4" fill="var(--accent)" stroke="var(--surface)" stroke-width="1.3"/>
      <circle cx="${cx.toFixed(1)}" cy="${yWind(g).toFixed(1)}" r="3.8" fill="var(--purple)" stroke="var(--surface)" stroke-width="1.5"/>`;
  }

  const windowChipsSvg = chipNodes
    .map((c) => {
      if (c.kind === 'storm') {
        return `<a href="#window-card-${c.idx}" class="chart-window-chip" data-window-link="${c.idx}" data-window-peak="${c.peak}" tabindex="0">
          <rect x="${(c.cx - c.pw / 2).toFixed(1)}" y="${p1Top - 21}" width="${c.pw.toFixed(1)}" height="17" rx="8.5" fill="${c.fill}"/>
          <text x="${c.cx.toFixed(1)}" y="${p1Top - 9.5}" text-anchor="middle" fill="${c.ink}" font-size="${isCompact ? 8.1 : 9.1}" font-weight="800">${esc(c.lbl)}</text>
        </a>`;
      }
      return `<g class="chart-window-chip" data-fc-idx="${c.peak}" role="button" tabindex="0">
        <rect x="${(c.cx - c.pw / 2).toFixed(1)}" y="${p1Top - 21}" width="${c.pw.toFixed(1)}" height="17" rx="8.5" fill="${c.fill}"/>
        <text x="${c.cx.toFixed(1)}" y="${p1Top - 9.5}" text-anchor="middle" fill="${c.ink}" font-size="${isCompact ? 8.1 : 9.1}" font-weight="800">${esc(c.lbl)}</text>
      </g>`;
    })
    .join('');

  const fSm = isCompact ? 9.3 : 10.3;
  const fTitle = isCompact ? 9.9 : 11;
  const elevTicks = [1500, 3000, 4500, 6000].filter((ft) => ft <= maxE);
  const fmtElevAxis = (ft) => (unitSystem === 'metric' ? `${Math.round(ft * 0.3048)}m` : `${(ft / 1000).toFixed(1)}k`);
  const windTicks = [0, Math.round(maxW / 2), maxW];
  const windHoldLbl = unitSystem === 'metric' ? '56+ km/h Lift Hold' : '35+ mph Lift Hold';

  return `<svg class="svg-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="7-Day Snowfall Uncertainty Ribbon, Freezing Level Elevation Band, and Wind Gust Profile">
    ${selDayRect}
    ${dayGridSvg}
    ${handoffSvg}

    <!-- PANEL 1: Snowfall Rate & Multi-Model Uncertainty Ribbon -->
    <text x="2" y="${p1Top - 30}" fill="var(--text)" font-size="${fTitle}" font-weight="800">Snowfall Rate &amp; Model Spread (${unitSystem === 'metric' ? 'cm/hr' : 'in/hr'})</text>
    ${[0, maxRate / 2, maxRate]
      .map((v) => {
        const y = ySnow(v);
        return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1"/>
          <text x="${padL - 5}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="var(--muted)" font-size="${fSm}">${esc(fmtSnow(v, unitSystem))}</text>`;
      })
      .join('')}
    ${rainBars}
    <path d="${ribbonPoly}" fill="var(--ribbon)" stroke="var(--ribbon-stroke)" stroke-width="1"/>
    ${ghostLines}
    <path d="${medLine}" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linejoin="round"/>

    <!-- PANEL 2: 32°F Freezing Level vs Resort Base-Summit Elevation Band -->
    <text x="2" y="${p2Top - 10}" fill="var(--text)" font-size="${fTitle}" font-weight="800">${unitSystem === 'metric' ? '0°C' : '32°F'} Freezing Level vs ${esc(spotName)} Elevation</text>
    ${elevTicks
      .map((ft) => {
        const y = yElev(ft);
        return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1" opacity="0.7"/>
          <text x="${padL - 5}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="var(--muted)" font-size="${fSm}">${esc(fmtElevAxis(ft))}</text>`;
      })
      .join('')}
    <rect x="${padL}" y="${ySummit.toFixed(1)}" width="${plotW}" height="${Math.max(4, yBase - ySummit).toFixed(1)}" fill="var(--terrain-band)"/>
    <line x1="${padL}" y1="${ySummit.toFixed(1)}" x2="${padL + plotW}" y2="${ySummit.toFixed(1)}" stroke="var(--muted)" stroke-width="1" stroke-dasharray="4 3" opacity="0.65"/>
    <line x1="${padL}" y1="${yBase.toFixed(1)}" x2="${padL + plotW}" y2="${yBase.toFixed(1)}" stroke="var(--orange)" stroke-width="1.4" stroke-dasharray="5 3" opacity="0.88"/>
    <text x="${padL + 5}" y="${(ySummit + 11).toFixed(1)}" fill="var(--muted)" font-size="${isCompact ? 8.2 : 9.2}" font-weight="700">Summit ${esc(fmtElev(summitElevFt, unitSystem))}</text>
    <text x="${padL + 5}" y="${(yBase - 3).toFixed(1)}" fill="var(--orange)" font-size="${isCompact ? 8.4 : 9.4}" font-weight="800">Base ${esc(fmtElev(baseElevFt, unitSystem))} (Rain/Snow Line)</text>
    ${coldFill}
    ${dangerPolys}
    ${freezeLine ? `<path d="${freezeLine}" fill="none" stroke="var(--text)" stroke-width="2.1" stroke-linejoin="round" opacity="0.86"/>` : ''}
    ${peakWarmSvg}

    <!-- PANEL 3: Ridge Wind (Avg & Gusts) & Lift-Hold Risk -->
    <text x="2" y="${p3Top - 10}" fill="var(--text)" font-size="${fTitle}" font-weight="800">Ridge Wind (Avg &amp; Gusts) &amp; Lift-Hold Risk (${unitSystem === 'metric' ? 'km/h' : 'mph'})</text>
    <rect x="${padL}" y="${p3Top}" width="${plotW}" height="${Math.max(2, yHold - p3Top).toFixed(1)}" fill="var(--red)" opacity="0.14"/>
    <line x1="${padL}" y1="${yHold.toFixed(1)}" x2="${padL + plotW}" y2="${yHold.toFixed(1)}" stroke="var(--red)" stroke-width="1.2" stroke-dasharray="4 3"/>
    <text x="${padL + plotW - 4}" y="${(yHold - 3).toFixed(1)}" text-anchor="end" fill="var(--red)" font-size="${isCompact ? 8.1 : 9}" font-weight="800">${esc(windHoldLbl)}</text>
    ${windTicks
      .map((v) => {
        const y = yWind(v);
        const lbl = unitSystem === 'metric' ? Math.round(v * 1.60934) : v;
        return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1" opacity="0.6"/>
          <text x="${padL - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--muted)" font-size="${fSm}">${lbl}</text>`;
      })
      .join('')}
    <path d="${sustArea}" fill="var(--accent)" opacity="0.12"/>
    <path d="${windBandArea}" fill="var(--purple)" opacity="0.22"/>
    <path d="${sustLine}" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="${windLine}" fill="none" stroke="var(--purple)" stroke-width="1.6" stroke-dasharray="3 2" stroke-linejoin="round"/>

    ${cursorMarkup}
    ${hitRects.join('')}
    ${windowChipsSvg}
  </svg>`;
}

/**
 * Upgraded Unified 4-Panel Alpine History Meteogram aligned on real UTC ISO time:
 * 1) Focused Station Hourly Precip Rate + Wet Rain / Refreeze Crust Hazard Shading
 * 2) Snowpack Depth across stations with Direct End-of-Line Labels (auto-fallback to Cumulative Snow if SNOTEL depth is offline)
 * 3) Air Temperature with Dual-Zone 32°F Shading (Warm Orange above / Arctic Blue below) + Freeze-up Pin
 * 4) Focused Station Sustained -> Gust Wind Ribbon + 35 mph Lift-Hold Danger Zone
 */
export function renderHistoryCharts(seriesList = [], opts = {}) {
  const {
    lookbackHours = 168,
    selectedTs = null,
    focusStationId = null,
    focusCycle = null,
    unitSystem = 'imperial',
    nowMs = Date.now(),
    containerWidth = 760,
  } = opts;

  if (!seriesList.length) {
    return { unifiedSvg: '<div class="empty-note">Historical weather data unavailable.</div>' };
  }

  const W = Math.max(336, Math.min(1120, Math.round(containerWidth || 760)));
  const isCompact = W < 560;
  const padL = isCompact ? 38 : 48;
  const padR = isCompact ? 48 : 118;
  const plotW = W - padL - padR;

  const p1Top = 26;
  const p1H = isCompact ? 76 : 86;
  const p2Top = p1Top + p1H + 28;
  const p2H = isCompact ? 74 : 86;
  const p3Top = p2Top + p2H + 28;
  const p3H = isCompact ? 76 : 86;
  const p4Top = p3Top + p3H + 28;
  const p4H = isCompact ? 62 : 72;
  const H = p4Top + p4H + 26;

  const maxTs = nowMs;
  const minTs = nowMs - lookbackHours * 3600_000;
  const xOf = (ts) => padL + ((Math.max(minTs, Math.min(maxTs, ts)) - minTs) / Math.max(1, maxTs - minTs)) * plotW;
  const slicePoints = (pts) => (pts || []).filter((p) => p && p.ts >= minTs && p.ts <= maxTs + 3600_000).sort((a, b) => a.ts - b.ts);

  const focusSt = seriesList.find((s) => s.id === focusStationId) || seriesList[0];
  const focusPts = slicePoints(focusSt.points);

  // Compute real Pacific overnight bands (6 PM -> 6 AM) across [minTs, maxTs]
  const nightRects = [];
  if (lookbackHours <= 96) {
    const ptHourOf = (ms) => {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Los_Angeles',
        hour: '2-digit',
        hour12: false,
      }).formatToParts(new Date(ms));
      const h = Number(parts.find((p) => p.type === 'hour')?.value || 0);
      return h === 24 ? 0 : h;
    };
    let inNight = false;
    let nStart = minTs;
    const stepMs = 3600_000;
    for (let t = minTs; t <= maxTs; t += stepMs) {
      const hr = ptHourOf(t);
      const isN = hr >= 18 || hr < 6;
      if (isN && !inNight) {
        inNight = true;
        nStart = t;
      } else if (!isN && inNight) {
        inNight = false;
        nightRects.push([nStart, t]);
      }
    }
    if (inNight) nightRects.push([nStart, maxTs]);
  }
  const nightSvg = nightRects
    .map(
      ([a, b]) =>
        `<rect x="${xOf(a).toFixed(1)}" y="${p1Top}" width="${Math.max(2, xOf(b) - xOf(a)).toFixed(1)}" height="${p4Top + p4H - p1Top}" fill="var(--night-band)"/>`
    )
    .join('');

  // Rain & Refreeze Crust Hazard Bands across Panels 1-3
  let rainBandSvg = '';
  let crustBandSvg = '';
  let hazardPillsSvg = '';
  if (focusCycle?.rainSpan) {
    const [r1, r2] = focusCycle.rainSpan;
    const rx1 = xOf(r1);
    const rx2 = Math.max(rx1 + 6, xOf(r2));
    rainBandSvg = `<rect x="${rx1.toFixed(1)}" y="${p1Top}" width="${(rx2 - rx1).toFixed(1)}" height="${p3Top + p3H - p1Top}" fill="var(--rain-zone)"/>`;
    const rw = isCompact ? 46 : 70;
    const rpx = Math.max(padL + 2, Math.min(padL + plotW - rw - 2, rx1 + 2));
    hazardPillsSvg += `<rect x="${rpx.toFixed(1)}" y="${p1Top + 3}" width="${rw}" height="15" rx="4" fill="#f97316"/>
      <text x="${(rpx + rw / 2).toFixed(1)}" y="${p1Top + 13.5}" text-anchor="middle" fill="#ffffff" font-size="${isCompact ? 7.8 : 8.8}" font-weight="800">${isCompact ? 'RAIN' : 'WET RAIN'}</text>`;

    if (focusCycle.crustSpan) {
      const [c1, c2] = focusCycle.crustSpan;
      const cx1 = xOf(c1);
      const cx2 = Math.max(cx1 + 8, xOf(c2));
      crustBandSvg = `<rect x="${cx1.toFixed(1)}" y="${p1Top}" width="${(cx2 - cx1).toFixed(1)}" height="${p3Top + p3H - p1Top}" fill="url(#crustHatch)"/>`;
      const cLbl = focusCycle.buried
        ? isCompact
          ? 'BURIED'
          : 'CRUST BURIED'
        : isCompact
          ? '⚠ CRUST'
          : '⚠ EXPOSED CRUST';
      const cw = isCompact ? 56 : 108;
      const cpx = Math.max(rpx + rw + 4, Math.min(padL + plotW - cw - 2, cx1 + 3));
      if (cpx + cw <= padL + plotW + 2) {
        hazardPillsSvg += `<rect x="${cpx.toFixed(1)}" y="${p1Top + 3}" width="${cw}" height="15" rx="4" fill="${focusCycle.buried ? 'var(--accent)' : 'var(--red)'}"/>
          <text x="${(cpx + cw / 2).toFixed(1)}" y="${p1Top + 13.5}" text-anchor="middle" fill="${focusCycle.buried ? 'var(--accent-ink)' : '#ffffff'}" font-size="${isCompact ? 7.8 : 8.8}" font-weight="800">${esc(cLbl)}</text>`;
      }
    }
  }

  // --- PANEL 1: Focused Station Hourly Precip Rate ---
  const maxSnowR = Math.max(
    0.7,
    Math.ceil(Math.max(...focusPts.map((p) => Math.max(Number(p.snowfallIn) || 0, (Number(p.rainIn) || 0) * 8)), 0.6) * 4) / 4
  );
  const yP = (v) => p1Top + p1H - (Math.min(maxSnowR, Math.max(0, v)) / maxSnowR) * p1H;
  const barW = Math.max(2.6, Math.min(10, (plotW / Math.max(24, lookbackHours)) * 0.68));
  const precipBars = focusPts
    .map((p) => {
      const kind = classifyPrecipHour({
        snowfallIn: p.snowfallIn,
        rainIn: p.rainIn,
        precipIn: p.precipIn ?? p.precipDeltaIn,
        tempF: p.tempF,
      });
      if (kind === 'dry') return '';
      const val = kind === 'rain' ? Math.min(maxSnowR, (Number(p.rainIn) || 0.05) * 8.5) : Math.max(0.05, Number(p.snowfallIn) || 0.12);
      const y = yP(val);
      const col = kind === 'rain' ? '#f97316' : kind === 'mix' ? '#a855f7' : '#38bdf8';
      return `<rect x="${(xOf(p.ts) - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(3, p1Top + p1H - y).toFixed(1)}" fill="${col}" opacity="0.86" rx="1.5"/>`;
    })
    .join('');

  // --- PANEL 2: Snowpack Depth across stations (OR Cumulative Storm Snowfall if SNOTEL depth is offline!) ---
  const depthSeries = seriesList.map((st) => {
    const pts = slicePoints(st.points);
    const validDepthPts = pts.filter((p) => p.snowDepthIn != null && Number.isFinite(Number(p.snowDepthIn)));
    let runningSnow = 0;
    const cumSnowPts = pts.map((p) => {
      runningSnow = Math.round((runningSnow + (Number(p.snowfallIn) || 0)) * 10) / 10;
      return { ts: p.ts, val: runningSnow };
    });
    return { st, pts, validDepthPts, cumSnowPts };
  });
  const hasAnyDepth = depthSeries.some((d) => d.validDepthPts.length >= 2);

  let minD = 0;
  let maxD = 12;
  if (hasAnyDepth) {
    const allD = depthSeries.flatMap((d) => d.validDepthPts.map((p) => Number(p.snowDepthIn)));
    minD = Math.max(0, Math.floor((Math.min(...allD) - 3) / 5) * 5);
    maxD = Math.max(minD + 10, Math.ceil((Math.max(...allD) + 3) / 5) * 5);
  } else {
    const allCum = depthSeries.flatMap((d) => d.cumSnowPts.map((p) => p.val));
    maxD = Math.max(6, Math.ceil((Math.max(...allCum, 4) + 1) / 2) * 2);
  }
  const yD = (v) => p2Top + p2H - ((Math.min(maxD, Math.max(minD, v)) - minD) / Math.max(1, maxD - minD)) * p2H;

  // Build Panel 2 paths + collision-pushed direct end-of-line labels
  const endLabels = [];
  const depthPathsSvg = depthSeries
    .map(({ st, validDepthPts, cumSnowPts }) => {
      const isFocus = st.id === focusSt.id;
      const plotPts = hasAnyDepth
        ? validDepthPts.map((p) => ({ ts: p.ts, val: Number(p.snowDepthIn) }))
        : cumSnowPts;
      if (plotPts.length < 2) return '';
      const dPath = plotPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.ts).toFixed(1)},${yD(p.val).toFixed(1)}`).join(' ');
      const last = plotPts[plotPts.length - 1];
      const first = plotPts[0];
      const delta = Math.round((last.val - first.val) * 10) / 10;
      const shortName = st.spotId === 'stevens' ? 'Stevens' : st.spotId === 'snoqualmie' ? 'Snoq' : 'XC';
      const valStr = hasAnyDepth ? fmtDepth(last.val, unitSystem) : `+${fmtSnow(last.val, unitSystem)}`;
      const deltaStr = hasAnyDepth ? ` (${delta >= 0 ? '+' : ''}${fmtSnow(delta, unitSystem)})` : '';
      endLabels.push({
        st,
        isFocus,
        x: xOf(last.ts),
        y: yD(last.val),
        labelY: yD(last.val),
        text: isCompact ? valStr : `${shortName} ${valStr}${deltaStr}`,
      });
      const area = isFocus
        ? `<path d="${dPath} L${xOf(last.ts).toFixed(1)},${(p2Top + p2H).toFixed(1)} L${xOf(first.ts).toFixed(1)},${(p2Top + p2H).toFixed(1)} Z" fill="${st.color}" opacity="0.14"/>`
        : '';
      return `${area}
        <path d="${dPath}" fill="none" stroke="${st.color}" stroke-width="${isFocus ? 2.5 : 1.4}" opacity="${isFocus ? 1 : 0.48}" stroke-linejoin="round"/>
        <circle cx="${xOf(last.ts).toFixed(1)}" cy="${yD(last.val).toFixed(1)}" r="${isFocus ? 3.5 : 2.3}" fill="${st.color}"/>`;
    })
    .join('');

  // Push direct end-of-line labels apart vertically so they never collide
  endLabels.sort((a, b) => a.labelY - b.labelY);
  for (let pass = 0; pass < 8; pass++) {
    for (let i = 0; i < endLabels.length - 1; i++) {
      const gap = endLabels[i + 1].labelY - endLabels[i].labelY;
      if (gap < 11.5) {
        const push = (11.5 - gap) / 2;
        endLabels[i].labelY -= push;
        endLabels[i + 1].labelY += push;
      }
    }
    for (const l of endLabels) {
      l.labelY = Math.max(p2Top + 8, Math.min(p2Top + p2H - 3, l.labelY));
    }
  }
  const endLabelsSvg = endLabels
    .map(
      (l) =>
        `<text x="${(padL + plotW + 5).toFixed(1)}" y="${(l.labelY + 3).toFixed(1)}" fill="${l.st.color}" font-size="${isCompact ? 8.8 : 9.5}" font-weight="${l.isFocus ? '800' : '600'}" opacity="${l.isFocus ? 1 : 0.8}">${esc(l.text)}</text>`
    )
    .join('');

  // --- PANEL 3: Air Temperature Pivoted on 32°F (Warm Orange above / Arctic Blue below) ---
  const allTemps = seriesList.flatMap((s) => slicePoints(s.points).map((p) => p.tempF).filter((v) => v != null));
  const minT = allTemps.length ? Math.min(22, Math.floor((Math.min(...allTemps) - 3) / 4) * 4) : 16;
  const maxT = allTemps.length ? Math.max(38, Math.ceil((Math.max(...allTemps) + 3) / 4) * 4) : 42;
  const yT = (v) => p3Top + p3H - ((Math.min(maxT, Math.max(minT, v)) - minT) / Math.max(1, maxT - minT)) * p3H;
  const y32 = yT(32);

  const focusTempPts = focusPts.filter((p) => p.tempF != null);
  const tempLine = focusTempPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.ts).toFixed(1)},${yT(p.tempF).toFixed(1)}`).join(' ');
  const tempAreaClosed =
    focusTempPts.length >= 2
      ? `M${xOf(focusTempPts[0].ts).toFixed(1)},${y32.toFixed(1)} ${focusTempPts.map((p) => `L${xOf(p.ts).toFixed(1)},${yT(p.tempF).toFixed(1)}`).join(' ')} L${xOf(focusTempPts[focusTempPts.length - 1].ts).toFixed(1)},${y32.toFixed(1)} Z`
      : '';

  const peerTempsSvg = seriesList
    .filter((s) => s.id !== focusSt.id)
    .map((st) => {
      const pts = slicePoints(st.points).filter((p) => p.tempF != null);
      if (pts.length < 2) return '';
      const dPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.ts).toFixed(1)},${yT(p.tempF).toFixed(1)}`).join(' ');
      return `<path d="${dPath}" fill="none" stroke="${st.color}" stroke-width="1.15" opacity="0.38"/>`;
    })
    .join('');

  const freezePinSvg =
    focusCycle?.freezeUpTs != null
      ? `<circle cx="${xOf(focusCycle.freezeUpTs).toFixed(1)}" cy="${y32.toFixed(1)}" r="4.2" fill="var(--red)" stroke="var(--surface)" stroke-width="1.5"/>
         <text x="${Math.min(padL + plotW - 44, xOf(focusCycle.freezeUpTs) + 6).toFixed(1)}" y="${(y32 - 5).toFixed(1)}" fill="var(--red)" font-size="${isCompact ? 8.2 : 9.1}" font-weight="800">Freeze-up</text>`
      : '';
  const lastTempPt = focusTempPts[focusTempPts.length - 1];
  const lastTempLbl = lastTempPt
    ? `<text x="${(padL + plotW + 5).toFixed(1)}" y="${(yT(lastTempPt.tempF) + 3.2).toFixed(1)}" fill="${focusSt.color}" font-size="${isCompact ? 8.8 : 9.6}" font-weight="800">${esc(fmtTemp(lastTempPt.tempF, unitSystem))}</text>`
    : '';

  // --- PANEL 4: Focused Station Sustained -> Gust Wind Band + 35 mph Lift-Hold Zone ---
  const focusWindPts = focusPts.filter((p) => p.windMph != null || p.windGustMph != null);
  const maxW = Math.max(
    45,
    focusWindPts.length ? Math.ceil((Math.max(...focusWindPts.map((p) => Number(p.windGustMph ?? p.windMph) || 0)) + 4) / 10) * 10 : 45
  );
  const yW = (v) => p4Top + p4H - (Math.min(maxW, Math.max(0, v)) / maxW) * p4H;
  const yHold = yW(35);

  let windSvgBody = '';
  if (focusWindPts.length >= 2) {
    const gustTop = focusWindPts.map((p) => `${xOf(p.ts).toFixed(1)},${yW(Number(p.windGustMph ?? p.windMph) || 0).toFixed(1)}`);
    const sustBot = [...focusWindPts].reverse().map((p) => `${xOf(p.ts).toFixed(1)},${yW(Number(p.windMph ?? p.windGustMph) || 0).toFixed(1)}`);
    const windRibbon = `M${gustTop.join(' L')} L${sustBot.join(' L')} Z`;
    const sustLine = focusWindPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.ts).toFixed(1)},${yW(Number(p.windMph ?? p.windGustMph) || 0).toFixed(1)}`).join(' ');
    const gustLine = focusWindPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.ts).toFixed(1)},${yW(Number(p.windGustMph ?? p.windMph) || 0).toFixed(1)}`).join(' ');
    const peakPt = focusWindPts.reduce(
      (best, p) => ((Number(p.windGustMph ?? p.windMph) || 0) > (Number(best.windGustMph ?? best.windMph) || 0) ? p : best),
      focusWindPts[0]
    );
    const peakVal = Math.round(Number(peakPt.windGustMph ?? peakPt.windMph) || 0);
    const px = xOf(peakPt.ts);
    const py = yW(peakVal);
    const pillW = isCompact ? 64 : 74;
    const placeLeft = px > padL + pillW + 12;
    const rectX = placeLeft ? px - pillW - 6 : px + 6;
    const textX = rectX + pillW / 2;
    windSvgBody = `
      <path d="${windRibbon}" fill="${focusSt.color}" opacity="0.24"/>
      <path d="${sustLine}" fill="none" stroke="${focusSt.color}" stroke-width="2" stroke-linejoin="round"/>
      <path d="${gustLine}" fill="none" stroke="${focusSt.color}" stroke-width="1.3" stroke-dasharray="3 2" opacity="0.85"/>
      <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3.6" fill="${peakVal >= 35 ? 'var(--red)' : focusSt.color}" stroke="var(--surface)" stroke-width="1.3"/>
      <rect x="${rectX.toFixed(1)}" y="${Math.max(p4Top + 2, py - 9).toFixed(1)}" width="${pillW}" height="15" rx="4" fill="var(--surface)" opacity="0.92"/>
      <text x="${textX.toFixed(1)}" y="${Math.max(p4Top + 12, py + 2).toFixed(1)}" text-anchor="middle" fill="${peakVal >= 35 ? 'var(--red)' : 'var(--text)'}" font-size="${isCompact ? 8.1 : 9}" font-weight="800">Peak ${esc(fmtWind(peakVal, unitSystem))}</text>`;
  }

  // Shared 5 X-axis ticks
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

  // Full-height synchronized crosshair cursor
  let cursorSvg = '';
  if (selectedTs != null) {
    const cx = xOf(selectedTs);
    cursorSvg = `<line x1="${cx.toFixed(1)}" y1="${p1Top}" x2="${cx.toFixed(1)}" y2="${p4Top + p4H}" stroke="var(--accent)" stroke-width="1.6" stroke-dasharray="3 2"/>`;
  }

  // Full-height interactive hit strip across all 4 panels
  const slices = 48;
  const hitStrip = [];
  for (let i = 0; i < slices; i++) {
    const ts = minTs + ((maxTs - minTs) * (i + 0.5)) / slices;
    const x1 = padL + (plotW * i) / slices;
    hitStrip.push(
      `<rect class="chart-hit" data-hist-ts="${Math.round(ts)}" x="${x1.toFixed(1)}" y="${p1Top}" width="${(plotW / slices + 0.6).toFixed(1)}" height="${p4Top + p4H - p1Top}" fill="transparent"/>`
    );
  }

  const fSm = isCompact ? 9.1 : 10;
  const fTitle = isCompact ? 9.7 : 10.8;
  const p2Title = hasAnyDepth
    ? `Snowpack Depth (${unitSystem === 'metric' ? 'cm' : 'in'}) · Direct Station Labels`
    : `Cumulative Storm Snowfall (${unitSystem === 'metric' ? 'cm' : 'in'}) · SNOTEL Depth Offline`;
  const focusShort = focusSt.spotId === 'stevens' ? 'Stevens' : focusSt.spotId === 'snoqualmie' ? 'Snoqualmie' : 'XC';

  const unifiedSvg = `<svg class="svg-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Synchronized 4-Panel Alpine History Meteogram">
    <defs>
      <pattern id="crustHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="8" height="8" fill="var(--crust-zone)"/>
        <line x1="0" y1="0" x2="0" y2="8" stroke="var(--red)" stroke-width="1.3" opacity="0.25"/>
      </pattern>
      <clipPath id="histAbove32">
        <rect x="${padL}" y="${p3Top}" width="${plotW}" height="${Math.max(0, y32 - p3Top).toFixed(1)}"/>
      </clipPath>
      <clipPath id="histBelow32">
        <rect x="${padL}" y="${y32.toFixed(1)}" width="${plotW}" height="${Math.max(0, p3Top + p3H - y32).toFixed(1)}"/>
      </clipPath>
    </defs>

    ${nightSvg}
    ${rainBandSvg}
    ${crustBandSvg}

    ${xTicks
      .map(
        (t) => `<line x1="${t.x.toFixed(1)}" y1="${p1Top}" x2="${t.x.toFixed(1)}" y2="${p4Top + p4H}" stroke="var(--border)" stroke-width="1" opacity="0.72"/>
          <text x="${t.x.toFixed(1)}" y="${H - 6}" text-anchor="${t.anchor}" fill="var(--muted)" font-size="${fSm}" font-weight="600">${esc(t.label)}</text>`
      )
      .join('')}

    <!-- PANEL 1: Hourly Precip -->
    <text x="2" y="${p1Top - 8}" fill="var(--text)" font-size="${fTitle}" font-weight="800">Hourly Precip (${esc(focusSt.shortName)}) · Dedicated Rate Scale</text>
    ${[0, maxSnowR / 2, maxSnowR]
      .map((v) => {
        const y = yP(v);
        return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1" opacity="0.65"/>
          <text x="${padL - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--muted)" font-size="${fSm}">${esc(fmtSnow(v, unitSystem))}</text>`;
      })
      .join('')}
    ${precipBars}
    ${hazardPillsSvg}

    <!-- PANEL 2: Snowpack Depth / Cumulative Snowfall -->
    <text x="2" y="${p2Top - 8}" fill="var(--text)" font-size="${fTitle}" font-weight="800">${esc(p2Title)}</text>
    ${[minD, Math.round((minD + maxD) / 2), maxD]
      .map((v) => {
        const y = yD(v);
        return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1" opacity="0.65"/>
          <text x="${padL - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--muted)" font-size="${fSm}">${esc(hasAnyDepth ? fmtDepth(v, unitSystem) : fmtSnow(v, unitSystem))}</text>`;
      })
      .join('')}
    ${depthPathsSvg}
    ${endLabelsSvg}

    <!-- PANEL 3: Air Temperature Dual-Zone 32°F Pivot -->
    <text x="2" y="${p3Top - 8}" fill="var(--text)" font-size="${fTitle}" font-weight="800">Air Temp · Orange Above ${unitSystem === 'metric' ? '0°C' : '32°F'} / Blue Below Freezing</text>
    ${[minT, 32, maxT]
      .map((v) => {
        const y = yT(v);
        const isFrz = v === 32;
        return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="${isFrz ? 'var(--accent)' : 'var(--border)'}" stroke-width="${isFrz ? 1.5 : 1}" ${isFrz ? 'stroke-dasharray="5 3"' : ''} opacity="${isFrz ? 0.92 : 0.65}"/>
          <text x="${padL - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="${isFrz ? 'var(--accent)' : 'var(--muted)'}" font-size="${fSm}" font-weight="${isFrz ? '800' : '500'}">${esc(fmtTemp(v, unitSystem))}</text>`;
      })
      .join('')}
    ${tempAreaClosed ? `<path d="${tempAreaClosed}" fill="var(--warm-zone)" clip-path="url(#histAbove32)"/><path d="${tempAreaClosed}" fill="var(--cold-zone)" clip-path="url(#histBelow32)"/>` : ''}
    ${peerTempsSvg}
    ${tempLine ? `<path d="${tempLine}" fill="none" stroke="${focusSt.color}" stroke-width="2.3" stroke-linejoin="round"/>` : ''}
    ${freezePinSvg}
    ${lastTempLbl}

    <!-- PANEL 4: Wind Speed -> Gust Band -->
    <text x="2" y="${p4Top - 8}" fill="var(--text)" font-size="${fTitle}" font-weight="800">Sustained → Gust Band (${esc(focusShort)}) · ${unitSystem === 'metric' ? '56+ km/h' : '35+ mph'} Lift Hold</text>
    <rect x="${padL}" y="${p4Top}" width="${plotW}" height="${Math.max(2, yHold - p4Top).toFixed(1)}" fill="var(--red)" opacity="0.14"/>
    <line x1="${padL}" y1="${yHold.toFixed(1)}" x2="${padL + plotW}" y2="${yHold.toFixed(1)}" stroke="var(--red)" stroke-width="1.2" stroke-dasharray="4 3"/>
    <text x="${padL + plotW - 4}" y="${(yHold - 3).toFixed(1)}" text-anchor="end" fill="var(--red)" font-size="${isCompact ? 8.1 : 9}" font-weight="800">${unitSystem === 'metric' ? '56 km/h Hold' : '35 mph Hold'}</text>
    ${[0, Math.round(maxW / 2), maxW]
      .map((v) => {
        const y = yW(v);
        const lbl = unitSystem === 'metric' ? Math.round(v * 1.60934) : v;
        return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1" opacity="0.6"/>
          <text x="${padL - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--muted)" font-size="${fSm}">${lbl}</text>`;
      })
      .join('')}
    ${windSvgBody}

    ${cursorSvg}
    ${hitStrip.join('')}
  </svg>`;

  return { unifiedSvg };
}

/**
 * Interactive Kirkland -> US-2 / I-90 Driving Corridor Route Map SVG.
 */
export function renderDriveRouteMap(routes = {}, selectedDestId = 'snoqualmie') {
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
    const etaInfo = classifyDriveEta(r, s.baselineDriveMin);
    const label = `${s.shortName} · ${eta}`;
    const w = Math.max(106, label.length * 6.4 + 30);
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
      etaColor: etaInfo.color,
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
    const leftX = n.lx - n.w / 2;
    return `<g class="drive-pin" data-drive-dest="${esc(n.s.id)}" tabindex="0" role="button">
      <line x1="${n.x.toFixed(1)}" y1="${n.y.toFixed(1)}" x2="${n.lx.toFixed(1)}" y2="${n.ly.toFixed(1)}" stroke="var(--border)" stroke-width="1.3"/>
      <circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${active ? 6 : 4.4}" fill="${n.etaColor}" stroke="var(--surface)" stroke-width="2"/>
      <rect x="${leftX.toFixed(1)}" y="${(n.ly - n.h / 2).toFixed(1)}" width="${n.w.toFixed(1)}" height="${n.h}" rx="11"
        fill="${active ? 'var(--accent)' : 'var(--surface)'}" stroke="${active ? 'var(--accent)' : n.etaColor}" stroke-width="1.6"/>
      <circle cx="${(leftX + 10.5).toFixed(1)}" cy="${n.ly.toFixed(1)}" r="3.6" fill="${n.etaColor}" ${active ? 'stroke="var(--surface)" stroke-width="1.3"' : ''}/>
      <text x="${(n.lx + 5).toFixed(1)}" y="${(n.ly + 3.5).toFixed(1)}" text-anchor="middle"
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
