/**
 * charts.js
 * Lightweight, zero-dependency, offline-safe SVG chart generators
 * for Yawmiyati (يوميّاتي).
 */
(function (global) {
  'use strict';

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderRingSVG(pct, colorStart = '#b06a30', colorEnd = '#e0a866', size = 108) {
    const clamped = Math.max(0, Math.min(100, pct));
    const r = 42;
    const circ = 2 * Math.PI * r;
    const offset = circ - (clamped / 100) * circ;
    const gradId = `rg_${Math.random().toString(36).slice(2, 8)}`;

    return `
      <svg width="${size}" height="${size}" viewBox="0 0 108 108" aria-hidden="true">
        <defs>
          <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${colorStart}"/>
            <stop offset="100%" stop-color="${colorEnd}"/>
          </linearGradient>
        </defs>
        <circle cx="54" cy="54" r="${r}" fill="none" stroke="currentColor" stroke-opacity="0.12" stroke-width="10"/>
        <circle cx="54" cy="54" r="${r}" fill="none"
          stroke="url(#${gradId})"
          stroke-width="10"
          stroke-linecap="round"
          stroke-dasharray="${circ.toFixed(2)}"
          stroke-dashoffset="${offset.toFixed(2)}"
          transform="rotate(-90 54 54)"
          style="transition: stroke-dashoffset 0.6s cubic-bezier(0.22,1,0.36,1);"/>
      </svg>
    `;
  }

  /**
   * Renders a responsive SVG area/bar trend chart for time-series data.
   */
  function renderTrendChartSVG({ labels, values, color = '#b06a30', color2 = '#e0a866', unit = '' }) {
    if (!labels || labels.length === 0) {
      return '<div class="empty-state">لا توجد بيانات للعرض</div>';
    }

    const width = 640;
    const height = 195;
    const padL = 24;
    const padR = 24;
    const padT = 24;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const maxVal = Math.max(10, ...values);
    const stepX = labels.length > 1 ? plotW / (labels.length - 1) : plotW;
    const gradId = `tg_${Math.random().toString(36).slice(2, 8)}`;
    const areaId = `ta_${Math.random().toString(36).slice(2, 8)}`;

    const pts = values.map((v, idx) => {
      const x = labels.length === 1 ? padL + plotW / 2 : padL + idx * stepX;
      const y = padT + plotH - (v / maxVal) * plotH;
      return { x, y, v, label: labels[idx] };
    });

    // Smooth quadratic path
    let linePath = '';
    if (pts.length === 1) {
      linePath = `M ${pts[0].x} ${pts[0].y}`;
    } else {
      linePath = `M ${pts[0].x} ${pts[0].y}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const midX = (p0.x + p1.x) / 2;
        linePath += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;
      }
    }

    const baseLineY = padT + plotH;
    const areaPath =
      pts.length > 1
        ? `${linePath} L ${pts[pts.length - 1].x} ${baseLineY} L ${pts[0].x} ${baseLineY} Z`
        : '';

    // Horizontal subtle grid lines
    const gridLines = [0.25, 0.5, 0.75, 1].map((frac) => {
      const gy = padT + plotH - frac * plotH;
      return `<line x1="${padL}" y1="${gy}" x2="${width - padR}" y2="${gy}" stroke="currentColor" stroke-opacity="0.08" stroke-dasharray="4 4"/>`;
    }).join('');

    const dotsAndLabels = pts.map((p, i) => {
      const showValue = pts.length <= 8 || i % 2 === 0 || i === pts.length - 1;
      return `
        <g>
          <circle cx="${p.x}" cy="${p.y}" r="4.5" fill="${color}" stroke="#ffffff" stroke-width="2"/>
          ${showValue ? `<text x="${p.x}" y="${Math.max(13, p.y - 10)}" text-anchor="middle" direction="ltr" font-size="11" font-weight="700" fill="currentColor" opacity="0.88">${Number(p.v) || 0}${unit ? esc(unit) : ''}</text>` : ''}
          <text x="${p.x}" y="${height - 10}" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor" opacity="0.65">${esc(p.label)}</text>
        </g>
      `;
    }).join('');

    return `
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="الرسم البياني للاتجاه خلال الفترة" style="width: 100%; height: auto; overflow: visible; display: block;">
        <defs>
          <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="${color}"/>
            <stop offset="100%" stop-color="${color2}"/>
          </linearGradient>
          <linearGradient id="${areaId}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${color}" stop-opacity="0.34"/>
            <stop offset="100%" stop-color="${color2}" stop-opacity="0.01"/>
          </linearGradient>
        </defs>
        ${gridLines}
        ${areaPath ? `<path d="${areaPath}" fill="url(#${areaId})"/>` : ''}
        <path d="${linePath}" fill="none" stroke="url(#${gradId})" stroke-width="3.5" stroke-linecap="round"/>
        ${dotsAndLabels}
      </svg>
    `;
  }

  /**
   * Renders a grouped comparison bar chart (Current vs Previous period) for top items.
   */
  function renderComparisonBarsSVG(items, currLabel, prevLabel) {
    const slice = items.slice(0, 6);
    if (!slice.length) return '';

    const width = 640;
    const height = 210;
    const padL = 20;
    const padR = 20;
    const padT = 20;
    const padB = 42;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const groupW = plotW / slice.length;
    const barW = Math.min(22, groupW * 0.28);
    const gradId = `cmp_${Math.random().toString(36).slice(2, 8)}`;

    const groups = slice.map((item, idx) => {
      const localMax = Math.max(1, item.currentVal, item.previousVal);
      const cH = (item.currentVal / localMax) * (plotH - 12);
      const pH = (item.previousVal / localMax) * (plotH - 12);
      const cx = padL + idx * groupW + groupW / 2;

      const xCurr = cx - barW - 3;
      const xPrev = cx + 3;
      const yCurr = padT + plotH - cH;
      const yPrev = padT + plotH - pH;

      const shortName = item.name.length > 11 ? item.name.slice(0, 10) + '…' : item.name;

      return `
        <g>
          <rect x="${xCurr}" y="${yCurr}" width="${barW}" height="${Math.max(3, cH)}" rx="6" fill="url(#${gradId})"/>
          <rect x="${xPrev}" y="${yPrev}" width="${barW}" height="${Math.max(3, pH)}" rx="6" fill="currentColor" fill-opacity="0.24"/>
          <text x="${xCurr + barW / 2}" y="${yCurr - 5}" text-anchor="middle" font-size="10" font-weight="800" fill="currentColor">${item.currentVal}</text>
          <text x="${xPrev + barW / 2}" y="${yPrev - 5}" text-anchor="middle" font-size="10" font-weight="700" fill="currentColor" opacity="0.6">${item.previousVal}</text>
          <text x="${cx}" y="${height - 18}" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor" opacity="0.85">${esc(item.icon)} ${esc(shortName)}</text>
        </g>
      `;
    }).join('');

    return `
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="مقارنة الفترة الحالية بالفترة السابقة" style="width: 100%; height: auto; display: block;">
        <defs>
          <linearGradient id="${gradId}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#b06a30"/>
            <stop offset="100%" stop-color="#dca46a"/>
          </linearGradient>
        </defs>
        <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="currentColor" stroke-opacity="0.14"/>
        ${groups}
      </svg>
      <div class="chart-legend">
        <span><span class="legend-dot" style="background: linear-gradient(135deg,#b06a30,#dca46a);"></span>${esc(currLabel)}</span>
        <span><span class="legend-dot" style="background: currentColor; opacity: 0.3;"></span>${esc(prevLabel)}</span>
      </div>
    `;
  }

  global.YawmiyatiCharts = {
    renderRingSVG,
    renderTrendChartSVG,
    renderComparisonBarsSVG
  };
})(window);
