/* Shared helpers: DOM, dates, dialogs, toasts, confetti, images, crypto, sharing. */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/** Escape text for safe insertion into HTML. */
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const round1 = (v) => Math.round(v * 10) / 10;
export const sum = (arr, fn = (x) => x) => arr.reduce((a, x) => a + (Number(fn(x)) || 0), 0);

/* ---------------- Dates (all local) ---------------- */
const pad = (n) => String(n).padStart(2, "0");
export function todayStr(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** Parse YYYY-MM-DD as local noon (avoids DST edge issues). */
export function parseDay(str) {
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}
export function addDays(str, n) {
  const d = parseDay(str);
  d.setDate(d.getDate() + n);
  return todayStr(d);
}
export function daysBetween(a, b) {
  return Math.round((parseDay(b) - parseDay(a)) / 86400000);
}
export function fmtDay(str, opts = { month: "short", day: "numeric" }) {
  return parseDay(str).toLocaleDateString(undefined, opts);
}
export function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
export function weekday(str) { return parseDay(str).getDay(); }
/** ISO-ish week key, e.g. "2027-W05" (weeks start Monday). */
export function weekKey(str = todayStr()) {
  const d = parseDay(str);
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day + 3);
  const firstThu = new Date(d.getFullYear(), 0, 4, 12);
  const wk = 1 + Math.round(((d - firstThu) / 86400000 - 3 + ((firstThu.getDay() + 6) % 7)) / 7);
  return `${d.getFullYear()}-W${pad(wk)}`;
}
export function mondayOf(str = todayStr()) {
  const d = parseDay(str);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return todayStr(d);
}
/** Day number since epoch, used to rotate daily content. */
export const dayIndex = (str = todayStr()) => Math.floor(parseDay(str).getTime() / 86400000);
export function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
export function relDue(ts) {
  const diff = ts - Date.now();
  const days = Math.round((parseDay(todayStr(new Date(ts))) - parseDay(todayStr())) / 86400000);
  if (diff < 0) return "Overdue";
  if (days === 0) return "Today " + fmtTime(ts);
  if (days === 1) return "Tomorrow " + fmtTime(ts);
  if (days < 7) return new Date(ts).toLocaleDateString(undefined, { weekday: "short" }) + " " + fmtTime(ts);
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/* ---------------- DOM helpers ---------------- */
export function html(str) {
  const t = document.createElement("template");
  t.innerHTML = str.trim();
  return t.content.firstElementChild;
}
/** Event delegation: on(root, "click", "[data-act]", (e, el) => ...) */
export function on(root, type, sel, fn) {
  root.addEventListener(type, (e) => {
    const el = e.target.closest(sel);
    if (el && root.contains(el)) fn(e, el);
  });
}

/* Object URLs created for the current screen; revoked on navigation. */
const urls = new Set();
export function blobUrl(blob) {
  if (!blob) return "";
  const u = URL.createObjectURL(blob);
  urls.add(u);
  return u;
}
export function revokeUrls() {
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls.clear();
}

/* ---------------- Toasts ---------------- */
export function toast(msg, kind = "") {
  const host = $("#toasts");
  const el = html(`<div class="toast ${kind}">${esc(msg)}</div>`);
  host.appendChild(el);
  setTimeout(() => el.classList.add("out"), 2200);
  setTimeout(() => el.remove(), 2700);
}

/* ---------------- Bottom sheet / modal ---------------- */
/** Open a bottom sheet. Returns {el, close}. onClose runs once when closed. */
export function sheet(innerHtml, { onClose, cls = "" } = {}) {
  const wrap = html(`<div class="sheet-wrap"><div class="sheet-bg"></div>
    <div class="sheet ${cls}" role="dialog" aria-modal="true"><div class="grabber"></div>${innerHtml}</div></div>`);
  document.body.appendChild(wrap);
  document.body.classList.add("noscroll");
  requestAnimationFrame(() => wrap.classList.add("open"));
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    wrap.classList.remove("open");
    setTimeout(() => {
      wrap.remove();
      if (!$(".sheet-wrap") && !$(".overlay")) document.body.classList.remove("noscroll");
    }, 250);
    onClose && onClose();
  };
  wrap.querySelector(".sheet-bg").addEventListener("click", close);
  on(wrap, "click", "[data-close]", close);
  return { el: wrap.querySelector(".sheet"), close };
}

/** Full-screen overlay (lock-in, wrapped, viewer...). */
export function overlay(innerHtml, cls = "") {
  const el = html(`<div class="overlay ${cls}">${innerHtml}</div>`);
  document.body.appendChild(el);
  document.body.classList.add("noscroll");
  requestAnimationFrame(() => el.classList.add("open"));
  const close = () => {
    el.classList.remove("open");
    setTimeout(() => {
      el.remove();
      if (!$(".sheet-wrap") && !$(".overlay")) document.body.classList.remove("noscroll");
    }, 250);
  };
  return { el, close };
}

export function confirmDialog(message, { ok = "Confirm", danger = false, cancel = "Cancel" } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    const s = sheet(`<div class="dialog"><p class="dialog-msg">${esc(message)}</p>
      <div class="row gap"><button class="btn ghost flex1" data-no>${esc(cancel)}</button>
      <button class="btn ${danger ? "danger" : "primary"} flex1" data-yes>${esc(ok)}</button></div></div>`,
      { onClose: () => { if (!answered) resolve(false); } });
    s.el.querySelector("[data-no]").onclick = () => { answered = true; resolve(false); s.close(); };
    s.el.querySelector("[data-yes]").onclick = () => { answered = true; resolve(true); s.close(); };
  });
}

/* ---------------- Confetti ---------------- */
export function confetti(duration = 2200) {
  const c = document.createElement("canvas");
  c.className = "confetti";
  document.body.appendChild(c);
  const dpr = window.devicePixelRatio || 1;
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  const ctx = c.getContext("2d");
  ctx.scale(dpr, dpr);
  const colors = ["#FFFFFF", "#1E1B2E", "#FFD9A8", "#FFB25C", "#FFF3E4", "#C8620C"];
  const parts = Array.from({ length: 140 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 80, y: innerHeight * 0.35,
    vx: (Math.random() - 0.5) * 12, vy: -Math.random() * 13 - 4,
    s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
    col: colors[(Math.random() * colors.length) | 0],
  }));
  const start = performance.now();
  (function frame(t) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.32; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.fillStyle = p.col; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
    }
    if (t - start < duration) requestAnimationFrame(frame); else c.remove();
  })(start);
}

/* ---------------- Images ---------------- */
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read that image"));
    img.src = src;
  });
}
/** Resize an image file to max `max` px on the long side and return a JPEG Blob. */
export async function compressImage(file, max = 1080, quality = 0.75, mirror = false) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url); // browsers apply EXIF orientation for <img>
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d");
    if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); } // selfie / Snapchat-style
    ctx.drawImage(img, 0, 0, w, h);
    return await new Promise((res) => c.toBlob(res, "image/jpeg", quality));
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function blobToImage(blob) {
  const url = URL.createObjectURL(blob);
  try { return await loadImage(url); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
/** Open the camera / photo picker and resolve with a compressed Blob (or null). */
export function pickPhoto({ capture = "user", mirror = false } = {}) {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    if (capture) input.setAttribute("capture", capture);
    input.style.display = "none";
    document.body.appendChild(input);
    input.onchange = async () => {
      const f = input.files && input.files[0];
      input.remove();
      if (!f) return resolve(null);
      try { resolve(await compressImage(f, 1080, 0.75, mirror)); } catch (e) { toast(e.message, "bad"); resolve(null); }
    };
    input.click();
  });
}
export function pickFile(accept) {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file"; input.accept = accept; input.style.display = "none";
    document.body.appendChild(input);
    input.onchange = () => { const f = input.files && input.files[0]; input.remove(); resolve(f || null); };
    input.click();
  });
}

export function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
export async function dataURLToBlob(dataUrl) {
  const [head, b64] = dataUrl.split(",");
  const type = (head.match(/data:([^;]+)/) || [])[1] || "application/octet-stream";
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type });
}

/* ---------------- Crypto ---------------- */
export async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* ---------------- Share / download ---------------- */
export async function shareOrDownload(blob, filename, title = "Glow Up 2027") {
  const file = new File([blob], filename, { type: blob.type });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return "shared";
    }
  } catch (e) {
    if (e && e.name === "AbortError") return "cancelled";
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  return "downloaded";
}

/* ---------------- Feedback ---------------- */
export function vibrate(pattern) {
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* ignore */ }
}
let audioCtx = null;
/** Create/resume the audio context from a user gesture so later beeps can play (iOS). */
export function unlockAudio() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
  } catch (e) { /* ignore */ }
}
export function beep(times = 2) {
  if (!audioCtx) return;
  for (let i = 0; i < times; i++) {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.frequency.value = 880; o.type = "sine";
    const t = audioCtx.currentTime + i * 0.3;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(audioCtx.destination);
    o.start(t); o.stop(t + 0.25);
  }
}

export const pick = (arr, i) => arr[((i % arr.length) + arr.length) % arr.length];
export function fmtClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
