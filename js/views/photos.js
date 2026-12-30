/* Progress photos: daily camera photo, grid by month, swipe viewer, compare slider, monthly collage. */
import { esc, todayStr, fmtDay, overlay, confirmDialog, toast, blobUrl, blobToImage, shareOrDownload, sheet, parseDay } from "../util.js";
import { takeProgressPhoto } from "./camera.js";
import * as db from "../db.js";
import { computeStats, toDisp, unitLabel, settings } from "../store.js";
import { subHeader, empty } from "./ui.js";
import { saveProgressPhoto } from "./home.js";

export async function render(el) {
  const draw = async () => {
    const dates = (await db.keys("photos")).sort();
    const hasToday = dates.includes(todayStr());
    const months = {};
    for (const d of dates) (months[d.slice(0, 7)] ||= []).push(d);
    el.innerHTML = subHeader("Progress photos") + `
      <button class="btn orange block big-btn" data-act="take">${hasToday ? "📸 Retake today's photo" : "📸 Take today's photo"}</button>
      <div class="row gap"><button class="btn ghost flex1" data-act="compare" ${dates.length < 2 ? "disabled" : ""}>↔ Compare</button>
      <button class="btn ghost flex1" data-act="collage" ${dates.length < 1 ? "disabled" : ""}>🖼️ Monthly collage</button></div>
      <p class="muted small">Tip: same spot, same light, same pose every day. The timelapse at the end of 2027 will be worth it.</p>
      ${dates.length ? Object.keys(months).sort().reverse().map((m) => `<h3 class="month-h">${esc(parseDay(m + "-01").toLocaleDateString(undefined, { month: "long", year: "numeric" }))} · ${months[m].length}</h3>
        <div class="photo-grid">${months[m].slice().reverse().map((d) => `<button class="ph" data-date="${d}" aria-label="Photo ${d}"><img data-src="${d}" alt=""><span>${esc(fmtDay(d))}</span></button>`).join("")}</div>`).join("")
        : empty("📸", "No photos yet. Day one is the most important one.")}`;
    // load thumbnails lazily
    for (const img of el.querySelectorAll("img[data-src]")) {
      const p = await db.get("photos", img.dataset.src);
      if (p) img.src = blobUrl(p.blob);
    }
  };

  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act],[data-date]");
    if (!b) return;
    if (b.dataset.date) return viewer(b.dataset.date, draw);
    const act = b.dataset.act;
    if (act === "take") {
      const blob = await takeProgressPhoto();
      if (blob) { await saveProgressPhoto(blob); draw(); }
    } else if (act === "compare") compare();
    else if (act === "collage") collagePicker();
  });
  await draw();
}

/** Full-screen photo viewer with swipe left/right. */
async function viewer(startDate, onChange) {
  const dates = (await db.keys("photos")).sort();
  let i = dates.indexOf(startDate);
  const o = overlay(`<div class="viewer"><div class="v-top"><button class="icon-btn" data-v="close" aria-label="Close">✕</button>
    <span class="v-date"></span><button class="icon-btn" data-v="del" aria-label="Delete">🗑</button></div>
    <div class="v-img"><img alt="Progress photo"></div>
    <div class="v-nav"><button class="icon-btn" data-v="prev" aria-label="Previous">‹</button><span class="v-count"></span><button class="icon-btn" data-v="next" aria-label="Next">›</button></div></div>`, "viewer-ov");
  const img = o.el.querySelector("img");
  let cur = null;
  const show = async () => {
    const p = await db.get("photos", dates[i]);
    if (cur) URL.revokeObjectURL(cur);
    cur = URL.createObjectURL(p.blob);
    img.src = cur;
    o.el.querySelector(".v-date").textContent = fmtDay(dates[i], { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    o.el.querySelector(".v-count").textContent = `Day ${i + 1} of ${dates.length}`;
  };
  const close = () => { if (cur) URL.revokeObjectURL(cur); o.close(); };
  o.el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-v]");
    if (!b) return;
    const a = b.dataset.v;
    if (a === "close") close();
    if (a === "prev" && i > 0) { i--; show(); }
    if (a === "next" && i < dates.length - 1) { i++; show(); }
    if (a === "del") {
      if (!(await confirmDialog(`Delete the photo from ${fmtDay(dates[i])}?`, { ok: "Delete", danger: true }))) return;
      await db.del("photos", dates[i]);
      dates.splice(i, 1);
      onChange && onChange();
      if (!dates.length) return close();
      i = Math.min(i, dates.length - 1); show();
    }
  });
  // swipe
  let x0 = null;
  const area = o.el.querySelector(".v-img");
  area.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  area.addEventListener("touchend", (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (dx < -50 && i < dates.length - 1) { i++; show(); }
    if (dx > 50 && i > 0) { i--; show(); }
  });
  show();
}

/** Side-by-side slider: day 1 vs latest (both selectable). */
async function compare() {
  const dates = (await db.keys("photos")).sort();
  let a = dates[0], b = dates[dates.length - 1];
  const opts = (sel) => dates.map((d) => `<option value="${d}" ${d === sel ? "selected" : ""}>${esc(fmtDay(d, { month: "short", day: "numeric", year: "numeric" }))}</option>`).join("");
  const o = overlay(`<div class="compare"><div class="v-top"><button class="icon-btn" data-c="close" aria-label="Close">✕</button><span>Compare</span><span style="width:44px"></span></div>
    <div class="cmp-box"><img class="cmp-b" alt="After"><img class="cmp-a" alt="Before"><div class="cmp-line"></div>
      <span class="cmp-tag l">Before</span><span class="cmp-tag r">After</span></div>
    <input type="range" min="0" max="100" value="50" class="cmp-range" aria-label="Slide to compare">
    <div class="row gap"><select class="select flex1" id="ca">${opts(a)}</select><select class="select flex1" id="cb">${opts(b)}</select></div>
    <p class="muted small center">${dates.length} days of showing up.</p></div>`, "viewer-ov");
  const imgA = o.el.querySelector(".cmp-a"), imgB = o.el.querySelector(".cmp-b");
  const urls = [];
  const load = async () => {
    urls.forEach((u) => URL.revokeObjectURL(u)); urls.length = 0;
    const pa = await db.get("photos", a), pb = await db.get("photos", b);
    const ua = URL.createObjectURL(pa.blob), ub = URL.createObjectURL(pb.blob);
    urls.push(ua, ub); imgA.src = ua; imgB.src = ub;
  };
  const range = o.el.querySelector(".cmp-range");
  const setPos = () => {
    const v = range.value;
    imgA.style.clipPath = `inset(0 ${100 - v}% 0 0)`;
    o.el.querySelector(".cmp-line").style.left = v + "%";
  };
  range.addEventListener("input", setPos);
  o.el.querySelector("#ca").addEventListener("change", (e) => { a = e.target.value; load(); });
  o.el.querySelector("#cb").addEventListener("change", (e) => { b = e.target.value; load(); });
  o.el.querySelector("[data-c=close]").addEventListener("click", () => { urls.forEach((u) => URL.revokeObjectURL(u)); o.close(); });
  setPos(); load();
}

/* ---------------- Monthly collage ---------------- */
async function collagePicker() {
  const dates = (await db.keys("photos")).sort();
  const months = [...new Set(dates.map((d) => d.slice(0, 7)))].reverse();
  const s = sheet(`<h2>Monthly collage</h2><p class="muted small">First vs last photo of the month, with your stats.</p>
    <select class="select" id="cm">${months.map((m) => `<option value="${m}">${esc(parseDay(m + "-01").toLocaleDateString(undefined, { month: "long", year: "numeric" }))}</option>`).join("")}</select>
    <div class="collage-prev"><p class="muted">Generating…</p></div>
    <button class="btn orange block" id="cm-share" disabled>Save / Share</button>`, { cls: "tall" });
  let blob = null;
  const gen = async () => {
    s.el.querySelector("#cm-share").disabled = true;
    blob = await makeCollage(s.el.querySelector("#cm").value);
    const u = blobUrl(blob);
    s.el.querySelector(".collage-prev").innerHTML = `<img src="${u}" alt="Collage preview">`;
    s.el.querySelector("#cm-share").disabled = false;
  };
  s.el.querySelector("#cm").addEventListener("change", gen);
  s.el.querySelector("#cm-share").addEventListener("click", async () => {
    const r = await shareOrDownload(blob, `glowup-${s.el.querySelector("#cm").value}.jpg`);
    if (r === "downloaded") toast("Saved to Downloads/Files. On iPhone you can also long-press the image to save it.");
  });
  gen();
}

/** Draw img into rect with object-fit: cover and rounded corners. */
export function drawCover(ctx, img, x, y, w, h, r = 0) {
  const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const sw = w / s, sh = h / s;
  const sx = (img.naturalWidth - sw) / 2, sy = (img.naturalHeight - sh) / 2;
  ctx.save();
  if (r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); ctx.clip(); }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

export async function makeCollage(month) {
  const dates = (await db.keys("photos")).filter((d) => d.startsWith(month)).sort();
  const first = await db.get("photos", dates[0]), last = await db.get("photos", dates[dates.length - 1]);
  const [ia, ib] = await Promise.all([blobToImage(first.blob), blobToImage(last.blob)]);
  const from = month + "-01", to = month + "-31";
  const st = await computeStats({ from, to });
  const W = 1080, H = 1350;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#1b1030"); g.addColorStop(0.55, "#0d0f14"); g.addColorStop(1, "#2a1206");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const font = (w, s) => `${w} ${s}px -apple-system, "SF Pro Display", "Segoe UI", Roboto, sans-serif`;
  ctx.fillStyle = "#FF9F0A"; ctx.font = font(800, 34); ctx.fillText("GLOW UP 2027", 70, 100);
  ctx.fillStyle = "#fff"; ctx.font = font(800, 72);
  ctx.fillText(parseDay(from).toLocaleDateString(undefined, { month: "long", year: "numeric" }), 70, 180);
  const pw = 455, ph = 610, py = 240;
  drawCover(ctx, ia, 70, py, pw, ph, 36);
  drawCover(ctx, ib, W - 70 - pw, py, pw, ph, 36);
  ctx.font = font(700, 30); ctx.fillStyle = "rgba(255,255,255,.85)";
  ctx.fillText(fmtDay(dates[0]), 90, py + ph + 50);
  ctx.textAlign = "right"; ctx.fillText(fmtDay(dates[dates.length - 1]), W - 90, py + ph + 50); ctx.textAlign = "left";
  const wc = st.weightChange;
  const stats = [
    [String(st.workouts), "workouts"],
    [String(dates.length), "photos"],
    [`${wc > 0 ? "+" : ""}${toDisp(wc) ?? 0} ${unitLabel()}`, "weight"],
    [String(st.longestStreak), "best streak"],
  ];
  const bw = (W - 140 - 3 * 20) / 4;
  stats.forEach(([v, l], k) => {
    const x = 70 + k * (bw + 20), y = 970;
    ctx.fillStyle = "rgba(255,255,255,.08)";
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, bw, 170, 28) : ctx.rect(x, y, bw, 170); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = font(800, v.length > 7 ? 38 : 52); ctx.textAlign = "center";
    ctx.fillText(v, x + bw / 2, y + 90);
    ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.font = font(600, 26); ctx.fillText(l, x + bw / 2, y + 135);
    ctx.textAlign = "left";
  });
  ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.font = font(600, 30);
  ctx.fillText(`${settings().name} · locked in 🔥`, 70, H - 80);
  return new Promise((res) => c.toBlob(res, "image/jpeg", 0.9));
}
