/* Tiny hand-rolled SVG charts (no libraries). All return SVG markup strings. */
import { esc } from "./util.js";

let gid = 0;

/** Ring gauge. pct 0..1 (values >1 show a full ring). */
export function ring(pct, { size = 120, stroke = 12, colors = ["#FF9F0A", "#FF375F"], track = "rgba(255,255,255,.1)", inner = "" } = {}) {
  const id = "rg" + ++gid;
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, pct || 0));
  return `<svg class="ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${Math.round(p * 100)} percent">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1] || colors[0]}"/></linearGradient></defs>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#${id})" stroke-width="${stroke}"
      stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}"
      transform="rotate(-90 ${size / 2} ${size / 2})" style="transition:stroke-dashoffset .6s ease"/>
    ${inner}</svg>`;
}

/** Line chart. points: [{x: label, y: number}] ordered. Options: min/max/goal/color. */
export function lineChart(points, { height = 160, color = "#FF9F0A", min, max, goal, goalLabel = "", yFmt = (v) => v, area = true, dots = true, smoothLabel = "" } = {}) {
  const W = 340, H = height, pl = 34, pr = 10, pt = 12, pb = 22;
  if (!points.length) return `<div class="chart-empty">No data yet</div>`;
  const ys = points.map((p) => p.y).concat(goal != null ? [goal] : []);
  let lo = min ?? Math.min(...ys), hi = max ?? Math.max(...ys);
  if (hi === lo) { hi += 1; lo -= 1; }
  const pad = (hi - lo) * 0.1; if (min == null) lo -= pad; if (max == null) hi += pad;
  const X = (i) => pl + (points.length === 1 ? (W - pl - pr) / 2 : (i * (W - pl - pr)) / (points.length - 1));
  const Y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  const id = "lc" + ++gid;
  const d = points.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ");
  const areaD = `${d} L${X(points.length - 1).toFixed(1)},${H - pb} L${X(0).toFixed(1)},${H - pb} Z`;
  const ticks = [lo, (lo + hi) / 2, hi].map((v) => `<text x="${pl - 6}" y="${Y(v) + 4}" text-anchor="end" class="ax">${esc(yFmt(Math.round(v * 10) / 10))}</text>
      <line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/>`).join("");
  const step = Math.max(1, Math.ceil(points.length / 5));
  const xl = points.map((p, i) => (i % step === 0 || i === points.length - 1) ? `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" class="ax">${esc(p.x)}</text>` : "").join("");
  const g = goal != null ? `<line x1="${pl}" x2="${W - pr}" y1="${Y(goal)}" y2="${Y(goal)}" class="goal"/><text x="${W - pr}" y="${Y(goal) - 4}" text-anchor="end" class="ax goal-t">${esc(goalLabel)}</text>` : "";
  const dd = dots && points.length <= 40 ? points.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.y)}" r="3" fill="${color}"/>`).join("") : "";
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(smoothLabel || "chart")}">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    ${ticks}${g}${area ? `<path d="${areaD}" fill="url(#${id})"/>` : ""}
    <path d="${d}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${dd}${xl}</svg>`;
}

/** Bar chart. bars: [{x, y}] ; goal draws a dashed line. */
export function barChart(bars, { height = 150, colors = ["#FF9F0A", "#FF375F"], goal, max, yFmt = (v) => v } = {}) {
  const W = 340, H = height, pl = 34, pr = 8, pt = 14, pb = 22;
  const hi = Math.max(max || 0, goal || 0, ...bars.map((b) => b.y), 1) * 1.08;
  const id = "bc" + ++gid;
  const bw = (W - pl - pr) / bars.length;
  const Y = (v) => pt + (1 - v / hi) * (H - pt - pb);
  const rects = bars.map((b, i) => {
    const h = Math.max(0, H - pb - Y(b.y));
    const x = pl + i * bw + bw * 0.18;
    return `<rect x="${x.toFixed(1)}" y="${(H - pb - h).toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${h.toFixed(1)}" rx="5" fill="url(#${id})" opacity="${b.dim ? 0.4 : 1}"/>
      <text x="${(x + bw * 0.32).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="ax">${esc(b.x)}</text>`;
  }).join("");
  const g = goal ? `<line x1="${pl}" x2="${W - pr}" y1="${Y(goal)}" y2="${Y(goal)}" class="goal"/>` : "";
  const ticks = [0, hi / 2, hi].map((v) => `<text x="${pl - 6}" y="${Y(v) + 4}" text-anchor="end" class="ax">${esc(yFmt(Math.round(v)))}</text>`).join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="bar chart">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1] || colors[0]}"/></linearGradient></defs>
    ${ticks}${g}${rects}</svg>`;
}

/** Simple moving average helper for trend lines. */
export function movingAvg(values, n = 7) {
  return values.map((_, i) => {
    const s = values.slice(Math.max(0, i - n + 1), i + 1);
    return s.reduce((a, b) => a + b, 0) / s.length;
  });
}
