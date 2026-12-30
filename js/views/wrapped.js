/* 2027 Wrapped: story-style slides + on-device photo timelapse video (canvas + MediaRecorder). */
import { esc, todayStr, overlay, toast, shareOrDownload, fmtDay, blobToImage, round1 } from "../util.js";
import * as db from "../db.js";
import { computeStats, settings, toDisp, unitLabel, BADGES } from "../store.js";
import { MOODS } from "../data/content.js";
import { subHeader } from "./ui.js";
import { drawCover } from "./photos.js";

export const WRAPPED_FULL = "2027-12-01";
const isFull = () => todayStr() >= WRAPPED_FULL;

export async function render(el) {
  const full = isFull();
  const photos = (await db.keys("photos")).length;
  el.innerHTML = subHeader("2027 Wrapped") + `
    <section class="card wrapped-card">
      <div class="wr-glow"></div>
      <p class="eyebrow light">${full ? "IT'S HERE" : "PREVIEW"}</p>
      <h1>Your 2027,<br>Wrapped</h1>
      <p>${full ? "Your whole year in a story. You earned this." : `The full version unlocks ${esc(fmtDay(WRAPPED_FULL, { month: "long", day: "numeric", year: "numeric" }))}. Here's a sneak peek with your data so far.`}</p>
      <button class="btn white block big-btn" data-act="play">▶ ${full ? "Play my Wrapped" : "Play preview"}</button>
    </section>
    <section class="card"><h3>Photo timelapse</h3><p class="muted small">Stitches your daily progress photos into a video, right on your phone. ${photos} photo${photos === 1 ? "" : "s"} so far.</p>
      <button class="btn orange block" data-act="timelapse" ${photos < 2 ? "disabled" : ""}>🎞️ Make my timelapse</button>
      ${photos < 2 ? `<p class="muted small">Needs at least 2 photos.</p>` : ""}</section>`;
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "play") playStory();
    if (b.dataset.act === "timelapse") timelapseUI();
  });
}

/* ---------------- Story ---------------- */
async function playStory() {
  const full = isFull();
  const s = await computeStats(full ? { from: "2027-01-01", to: "2027-12-31" } : {});
  const name = settings().name;
  const u = unitLabel();
  const mood = MOODS.find((m) => m.v === s.topMood);
  const wc = toDisp(s.weightChange) ?? 0;
  const slides = [
    { bg: "wb-a", html: `<p class="w-eyebrow">${full ? "GLOW UP 2027" : "PREVIEW · SO FAR"}</p><h1 class="w-h">${esc(name)},<br>this was your year.</h1><p class="w-p">Tap to continue →</p>` },
    { bg: "wb-b", html: `<p class="w-eyebrow">YOU SHOWED UP</p><div class="w-num" data-n="${s.workouts}">0</div><p class="w-l">workouts</p><p class="w-p">${s.totalVolume.toLocaleString()} lb lifted in total.</p>` },
    { bg: "wb-c", html: `<p class="w-eyebrow">STRONGER THAN EVER</p><div class="w-num" data-n="${s.prs}">0</div><p class="w-l">personal records 🏆</p><p class="w-p">${s.prs ? "Each one proof the old limit wasn't real." : "Your first PR is coming. Trust the reps."}</p>` },
    { bg: "wb-d", html: `<p class="w-eyebrow">THE BULK</p><div class="w-num">${wc > 0 ? "+" : ""}${wc}</div><p class="w-l">${u} ${s.weightFirst ? `(${toDisp(s.weightFirst)} → ${toDisp(s.weightLast)})` : ""}</p><p class="w-p">Built one plate of dal, paneer and roti at a time.</p>` },
    { bg: "wb-e", html: `<p class="w-eyebrow">FUEL</p><div class="w-num" data-n="${s.avgKcal}">0</div><p class="w-l">average calories a day</p><p class="w-p">${s.avgProtein} g protein on average · ${s.foodDays} day${s.foodDays === 1 ? "" : "s"} logged.</p>` },
    { bg: "wb-f", html: `<p class="w-eyebrow">HYDRATED</p><div class="w-num" data-n="${s.waterGlasses}">0</div><p class="w-l">glasses of water 💧</p>` },
    { bg: "wb-g", html: `<p class="w-eyebrow">HOW YOU FELT</p><div class="w-num" data-n="${s.moodDays}">0</div><p class="w-l">days checked in</p><p class="w-p">${mood ? `Top mood: ${mood.e} ${mood.label}` : "Every check-in counted."}${s.moodStreak > 1 ? ` · ${s.moodStreak}-day check-in streak.` : ""}</p>` },
    { bg: "wb-h", html: `<p class="w-eyebrow">HOW MUCH IT STINGS</p>${s.stingsFirst != null ? `<div class="w-pair"><div><b>${s.stingsFirst}</b><span>when you started</span></div><span class="w-arrow">→</span><div><b>${s.stingsLast}</b><span>lately</span></div></div>
      <p class="w-p">${s.stingsLast < s.stingsFirst ? "It faded. You stayed a good friend and still chose yourself." : "Healing isn't a straight line. You kept going anyway."}</p>` : `<p class="w-p">No check-ins yet.</p>`}` },
    { bg: "wb-i", html: `<p class="w-eyebrow">LONGEST STREAK</p><div class="w-num" data-n="${s.longestStreak}">0</div><p class="w-l">days in a row 🔥</p><p class="w-p">${s.glowDays} glow days total.</p>` },
    { bg: "wb-j", html: `<p class="w-eyebrow">LOCKED IN</p><div class="w-num" data-n="${Math.round(s.studyMinutes / 60 * 10) / 10}">0</div><p class="w-l">hours of focused study</p>` },
    { bg: "wb-k", html: `<p class="w-eyebrow">TROPHY CASE</p><div class="w-num" data-n="${s.badges}">0</div><p class="w-l">of ${BADGES.length} trophies · level ${s.level}</p><p class="w-p">${s.photos} progress photos · ${s.wins} wins on your wall.</p>` },
    { bg: "wb-l", html: `<p class="w-eyebrow">THE TIMELAPSE</p><h1 class="w-h">${s.photos} days of you.</h1>${s.photos >= 2 ? `<button class="btn white block" data-tl>🎞️ Make my timelapse video</button>` : `<p class="w-p">Take daily photos to unlock your timelapse.</p>`}`, hold: true },
    { bg: "wb-a", html: `<p class="w-eyebrow">${full ? "SEE YOU IN 2028" : "KEEP GOING"}</p><h1 class="w-h">${full ? "You did that." : "The best slides haven't happened yet."}</h1><p class="w-p">${full ? "Open your letter to future you on Dec 31." : "Come back after Dec 1, 2027 for the full story."}</p>`, hold: true },
  ];
  let i = 0, timer = null, paused = false;
  const o = overlay(`<div class="story"><div class="st-bars">${slides.map(() => `<i><b></b></i>`).join("")}</div>
    <button class="icon-btn close-x light" aria-label="Close">✕</button><div class="st-slide"></div>
    <div class="st-tap l"></div><div class="st-tap r"></div></div>`, "story-ov");
  const slideEl = o.el.querySelector(".st-slide");
  const bars = o.el.querySelectorAll(".st-bars i");
  const show = () => {
    clearTimeout(timer);
    const sl = slides[i];
    slideEl.className = `st-slide ${sl.bg}${["wb-b", "wb-e", "wb-h", "wb-k"].includes(sl.bg) ? " wb-light" : ""}`;
    slideEl.innerHTML = `<div class="st-content">${sl.html}</div>`;
    bars.forEach((b, k) => { b.className = k < i ? "done" : k === i ? "cur" : ""; });
    // count-up numbers
    slideEl.querySelectorAll("[data-n]").forEach((n) => {
      const target = Number(n.dataset.n), t0 = performance.now();
      const step = (t) => {
        const p = Math.min(1, (t - t0) / 900);
        const v = target * (1 - Math.pow(1 - p, 3));
        n.textContent = Number.isInteger(target) ? Math.round(v).toLocaleString() : round1(v);
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    const tl = slideEl.querySelector("[data-tl]");
    if (tl) tl.addEventListener("click", (e) => { e.stopPropagation(); o.close(); timelapseUI(); });
    if (!sl.hold) timer = setTimeout(() => { if (!paused) next(); }, 5500);
  };
  const next = () => { if (i < slides.length - 1) { i++; show(); } };
  const prev = () => { if (i > 0) { i--; show(); } };
  o.el.querySelector(".st-tap.r").addEventListener("click", next);
  o.el.querySelector(".st-tap.l").addEventListener("click", prev);
  o.el.querySelector(".close-x").addEventListener("click", () => { clearTimeout(timer); o.close(); });
  show();
}

/* ---------------- Timelapse ---------------- */
export function pickMime() {
  if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return null;
  const types = ["video/mp4;codecs=avc1.42E01E", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  return types.find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } }) || null;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function drawFrame(ctx, img, W, H, label, sub) {
  ctx.fillStyle = "#0d0f14"; ctx.fillRect(0, 0, W, H);
  if (img) drawCover(ctx, img, 0, 0, W, H);
  const g = ctx.createLinearGradient(0, H * 0.7, 0, H);
  g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.7)");
  ctx.fillStyle = g; ctx.fillRect(0, H * 0.7, W, H * 0.3);
  ctx.fillStyle = "#fff"; ctx.font = `800 44px -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.fillText(label, 36, H - 70);
  ctx.fillStyle = "#F7901E"; ctx.font = `600 26px -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.fillText(sub, 36, H - 32);
}

/** Generate the timelapse video. Returns {blob, mime} or null when recording isn't supported. */
export async function makeTimelapse(onProgress = () => {}) {
  const dates = (await db.keys("photos")).sort();
  const mime = pickMime();
  const W = 720, H = 960;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  if (!mime || !c.captureStream) return null;
  const ctx = c.getContext("2d");
  const stream = c.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const stopped = new Promise((r) => { rec.onstop = r; });
  const frameMs = Math.max(120, Math.min(450, Math.round(12000 / dates.length)));
  let current = null, label = "", sub = "";
  // keep repainting so every browser emits frames during holds
  const painter = setInterval(() => drawFrame(ctx, current, W, H, label, sub), 33);
  drawFrame(ctx, null, W, H, "Glow Up 2027", `${dates.length} days`);
  rec.start(250);
  await sleep(600);
  for (let k = 0; k < dates.length; k++) {
    const p = await db.get("photos", dates[k]);
    const img = await blobToImage(p.blob);
    current = img; label = `Day ${k + 1}`; sub = fmtDay(dates[k], { month: "short", day: "numeric", year: "numeric" });
    drawFrame(ctx, current, W, H, label, sub);
    onProgress((k + 1) / dates.length);
    await sleep(frameMs);
  }
  label = `Day 1 → Day ${dates.length}`; sub = "Locked in. 🔥";
  await sleep(1500);
  clearInterval(painter);
  rec.stop();
  await stopped;
  stream.getTracks().forEach((t) => t.stop());
  return { blob: new Blob(chunks, { type: mime.split(";")[0] }), mime };
}

async function timelapseUI() {
  const o = overlay(`<div class="tl"><div class="v-top"><button class="icon-btn" data-t="close" aria-label="Close">✕</button><span>Timelapse</span><span style="width:44px"></span></div>
    <div class="tl-body"><p>Rendering on your phone… keep the app open.</p><div class="progress-line"><i style="width:0%"></i></div></div></div>`, "viewer-ov");
  const body = o.el.querySelector(".tl-body");
  let url = null, stop = false;
  o.el.querySelector("[data-t=close]").addEventListener("click", () => { stop = true; if (url) URL.revokeObjectURL(url); o.close(); });
  let res = null;
  try {
    res = await makeTimelapse((p) => { const bar = body.querySelector(".progress-line i"); if (bar) bar.style.width = `${Math.round(p * 100)}%`; });
  } catch (e) {
    console.warn("Timelapse recording failed", e);
    res = null;
  }
  if (stop) return;
  if (res && res.blob.size > 0) {
    url = URL.createObjectURL(res.blob);
    const ext = res.mime.includes("mp4") ? "mp4" : "webm";
    body.innerHTML = `<video class="tl-video" src="${url}" controls playsinline loop autoplay muted></video>
      <button class="btn orange block" data-t="share">Save / Share video</button>
      <p class="muted small center">On iPhone: Share → Save Video puts it in Photos.</p>`;
    body.querySelector("[data-t=share]").addEventListener("click", () => shareOrDownload(res.blob, `glowup-2027-timelapse.${ext}`));
  } else {
    // Fallback: in-app slideshow playback (no recording available on this device)
    body.innerHTML = `<p class="muted small center">Video recording isn't supported here, so here's the in-app slideshow. Tip: use iPhone screen recording to save it.</p>
      <div class="tl-show"><img alt="Timelapse frame"><span class="tl-label"></span></div>`;
    const img = body.querySelector("img"), lab = body.querySelector(".tl-label");
    const dates = (await db.keys("photos")).sort();
    const frameMs = Math.max(150, Math.min(500, Math.round(12000 / dates.length)));
    let k = 0, prevUrl = null;
    while (!stop) {
      const p = await db.get("photos", dates[k]);
      const u = URL.createObjectURL(p.blob);
      img.src = u; lab.textContent = `Day ${k + 1} · ${fmtDay(dates[k])}`;
      if (prevUrl) URL.revokeObjectURL(prevUrl);
      prevUrl = u;
      await sleep(k === dates.length - 1 ? 1500 : frameMs);
      k = (k + 1) % dates.length;
    }
    if (prevUrl) URL.revokeObjectURL(prevUrl);
  }
}
