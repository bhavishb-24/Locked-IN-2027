/* In-app camera for the daily progress photo (Snapchat-style).
   - Live full-screen preview, mirrored for the front camera (like Snapchat / FaceTime).
   - Saves what you see: the photo is cropped to the preview, mirrored for the front camera
     when Settings → "Mirror front-camera photos" is on (default), never for the back camera.
   - Optional subtle "Glow" filter (remembered), 3-second timer (remembered), front/back flip.
   - Falls back to the iPhone camera via <input type=file capture> when the camera API is
     missing or blocked.
   - The camera stream is stopped whenever the screen closes, the route changes or the app
     goes to the background. */
import { overlay, toast, pickPhoto, vibrate } from "../util.js";
import { settings, saveSettings } from "../store.js";

const MAX = 1080, QUALITY = 0.75;
const GLOW_CSS = "brightness(1.06) contrast(1.04) saturate(1.08) sepia(0.05)";

const ICON = {
  close: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
  flip: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9a8 8 0 0 1 14.3-3.3L20 8"/><path d="M20 3v5h-5"/><path d="M20 15a8 8 0 0 1-14.3 3.3L4 16"/><path d="M4 21v-5h5"/></svg>`,
  timer: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 2.5h5"/></svg>`,
  glow: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>`,
};

const hasCameraApi = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

/** Take today's progress photo. Resolves with a compressed JPEG Blob, or null if cancelled. */
export function takeProgressPhoto() {
  // No camera API (old iOS, insecure origin): go straight to the file input while we are
  // still inside the tap, so iOS allows it to open.
  if (!hasCameraApi()) return pickPhoto({ capture: "user", mirror: settings().mirrorFront !== false });
  return openCamera();
}

/** Draw a crop of `src` into a canvas of w×h, optionally mirrored and with the Glow filter. */
export function renderPhoto(src, crop, w, h, { mirror = false, glow = false } = {}) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.save();
  if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.drawImage(src, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
  ctx.restore();
  if (glow) applyGlow(c, ctx);
  return c;
}

/* Subtle, deterministic Glow: mild softening (a blurred copy blended in at low opacity), then
   brightness 1.06, contrast 1.04, saturation 1.08 and a touch of warmth. Done with plain
   pixel math so it looks the same on every phone (canvas ctx.filter is missing on older iOS). */
function applyGlow(c, ctx) {
  const w = c.width, h = c.height;
  // softening: downscale to 1/4 and back up = a cheap blur that works everywhere
  const sw = Math.max(1, Math.round(w / 4)), sh = Math.max(1, Math.round(h / 4));
  const small = document.createElement("canvas");
  small.width = sw; small.height = sh;
  const sctx = small.getContext("2d");
  sctx.imageSmoothingQuality = "high";
  sctx.drawImage(c, 0, 0, sw, sh);
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(small, 0, 0, sw, sh, 0, 0, w, h);
  ctx.restore();
  // tone
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const B = 1.06, C = 1.04, S = 1.08;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] * B, g = d[i + 1] * B, b = d[i + 2] * B;
    r = (r - 128) * C + 128; g = (g - 128) * C + 128; b = (b - 128) * C + 128;
    const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    r = L + (r - L) * S; g = L + (g - L) * S; b = L + (b - L) * S;
    d[i] = r * 1.025; d[i + 1] = g * 1.005; d[i + 2] = b * 0.97; // Uint8ClampedArray clamps
  }
  ctx.putImageData(img, 0, 0);
}

const toBlob = (c) => new Promise((res) => c.toBlob(res, "image/jpeg", QUALITY));

function openCamera() {
  return new Promise((resolve) => {
    const s = settings();
    let facing = "user";
    let timerOn = !!s.camTimer;
    let glowOn = !!s.camGlow;
    let stream = null;
    let token = 0;          // guards against a stream arriving after close / flip
    let closed = false;
    let busy = false;       // countdown or capture in progress
    let countdown = null;
    let review = null;      // {blob, url} while reviewing a shot
    let hintTimer = null;

    const o = overlay(`<div class="cam-root" data-state="live">
      <video class="cam-video" playsinline muted autoplay></video>
      <img class="cam-shot" alt="Your photo">
      <div class="cam-msg" hidden></div>
      <div class="cam-count" hidden></div>
      <div class="cam-flash"></div>
      <div class="cam-top">
        <button class="cam-btn" data-c="close" aria-label="Close camera">${ICON.close}</button>
        <span class="cam-title">Today's photo</span>
      </div>
      <div class="cam-rail">
        <button class="cam-btn" data-c="flip" aria-label="Switch camera">${ICON.flip}<small>Flip</small></button>
        <button class="cam-btn" data-c="timer" aria-pressed="false" aria-label="3 second timer">${ICON.timer}<small>3s</small></button>
        <button class="cam-btn" data-c="glow" aria-pressed="false" aria-label="Glow filter">${ICON.glow}<small>Glow</small></button>
      </div>
      <div class="cam-bottom">
        <div class="cam-hint" hidden></div>
        <div class="cam-live-ctl"><button class="cam-shutter" data-c="shoot" aria-label="Take photo"><span></span></button></div>
        <div class="cam-review-ctl">
          <button class="cam-pill ghost" data-c="retake">Retake</button>
          <button class="cam-pill go" data-c="use">Save photo ✓</button>
        </div>
      </div>
      <div class="cam-fallback" hidden>
        <div class="cam-fb-card">
          <div class="cam-fb-emoji">📷</div>
          <h3>Camera not available here</h3>
          <p class="cam-fb-why"></p>
          <button class="cam-pill go block" data-c="fb-front">Take with front camera</button>
          <button class="cam-pill ghost block" data-c="fb-back">Take with back camera</button>
          <button class="cam-link" data-c="close">Cancel</button>
        </div>
      </div>
    </div>`, "cam-ov");
    const root = o.el.querySelector(".cam-root");
    const video = root.querySelector(".cam-video");
    const shotImg = root.querySelector(".cam-shot");
    const msg = root.querySelector(".cam-msg");
    const hint = root.querySelector(".cam-hint");
    const countEl = root.querySelector(".cam-count");
    const q = (c) => root.querySelector(`[data-c=${c}]`);

    const stopStream = () => {
      token++;
      if (stream) stream.getTracks().forEach((t) => t.stop());
      stream = null;
      video.srcObject = null;
    };

    const syncUi = () => {
      q("timer").classList.toggle("on", timerOn); q("timer").setAttribute("aria-pressed", String(timerOn));
      q("glow").classList.toggle("on", glowOn); q("glow").setAttribute("aria-pressed", String(glowOn));
      video.classList.toggle("mirror", facing === "user");
      video.style.filter = glowOn ? GLOW_CSS : "";
      if (glowOn) showHint("✨ Glow on. Keep it the same every day so your progress comparisons stay fair.", 0);
      else if (!hintTimer) hint.hidden = true;
    };
    function showHint(text, ms = 3500) {
      clearTimeout(hintTimer); hintTimer = null;
      hint.textContent = text; hint.hidden = false;
      if (ms) hintTimer = setTimeout(() => { hintTimer = null; if (!glowOn) hint.hidden = true; else syncUi(); }, ms);
    }

    async function start() {
      if (closed || review) return;
      stopStream();
      const my = token;
      msg.hidden = false; msg.textContent = "Starting camera…";
      try {
        const st = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (my !== token || closed) { st.getTracks().forEach((t) => t.stop()); return; }
        stream = st;
        video.srcObject = st;
        try { await video.play(); } catch (e) { /* autoplay attribute will start it */ }
        msg.hidden = true;
        // hide the flip button when there's only one camera
        try {
          const devs = await navigator.mediaDevices.enumerateDevices();
          const cams = devs.filter((d) => d.kind === "videoinput").length;
          q("flip").hidden = cams < 2;
        } catch (e) { /* keep it */ }
      } catch (err) {
        if (my !== token || closed) return;
        if (facing === "environment") {
          // back camera failed (or doesn't exist): go back to the front one
          facing = "user"; syncUi(); toast("Couldn't open the back camera"); return start();
        }
        console.warn("Camera unavailable, using the photo picker instead:", err && err.name);
        showFallback(err);
      }
    }

    function showFallback(err) {
      stopStream();
      msg.hidden = true;
      const n = err && err.name;
      root.querySelector(".cam-fb-why").textContent =
        n === "NotAllowedError" || n === "SecurityError"
          ? "Camera access is turned off for Glow Up. You can still take today's photo with the iPhone camera. (To use the in-app camera, allow camera access when asked, or in Settings → Safari → Camera.)"
          : "This phone or browser didn't give the app a camera. You can still take today's photo with the iPhone camera.";
      root.querySelector(".cam-fallback").hidden = false;
      root.dataset.state = "fallback";
    }

    async function fallbackPick(front) {
      // runs inside the tap, so iOS lets the file input open the camera
      const blob = await pickPhoto({ capture: front ? "user" : "environment", mirror: front && settings().mirrorFront !== false });
      if (blob) finish(blob);
    }

    function cropForView(vw, vh) {
      // the preview is object-fit: cover over the whole overlay; save exactly what is visible
      const W = root.clientWidth || innerWidth, H = root.clientHeight || innerHeight;
      const sc = Math.max(W / vw, H / vh);
      const cw = Math.min(vw, W / sc), ch = Math.min(vh, H / sc);
      return { x: (vw - cw) / 2, y: (vh - ch) / 2, w: cw, h: ch };
    }

    async function capture() {
      const vw = video.videoWidth, vh = video.videoHeight;
      if (!stream || !vw || !vh) { toast("Camera isn't ready yet"); return; }
      const crop = cropForView(vw, vh);
      const k = Math.min(1, MAX / Math.max(crop.w, crop.h));
      const w = Math.round(crop.w * k), h = Math.round(crop.h * k);
      const mirror = facing === "user" && settings().mirrorFront !== false;
      const c = renderPhoto(video, crop, w, h, { mirror, glow: glowOn });
      const blob = await toBlob(c);
      if (!blob || closed) return;
      root.querySelector(".cam-flash").classList.remove("go"); void root.offsetWidth;
      root.querySelector(".cam-flash").classList.add("go");
      vibrate(15);
      review = { blob, url: URL.createObjectURL(blob) };
      shotImg.src = review.url;
      root.dataset.state = "review";
      video.pause();
    }

    async function shoot() {
      if (busy || review) return;
      busy = true;
      root.classList.add("busy");
      try {
        if (timerOn) {
          for (let n = 3; n > 0; n--) {
            if (closed) return;
            countEl.hidden = false; countEl.textContent = n;
            countEl.classList.remove("pop"); void countEl.offsetWidth; countEl.classList.add("pop");
            await new Promise((r) => { countdown = setTimeout(r, 1000); });
          }
          countEl.hidden = true;
        }
        if (!closed) await capture();
      } finally {
        busy = false; root.classList.remove("busy"); countEl.hidden = true;
      }
    }

    function retake() {
      if (review) URL.revokeObjectURL(review.url);
      review = null; shotImg.removeAttribute("src");
      root.dataset.state = "live";
      if (stream) video.play().catch(() => {}); else start();
    }

    function teardown() {
      if (closed) return false;
      closed = true;
      clearTimeout(countdown); clearTimeout(hintTimer);
      stopStream();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("hashchange", onRoute);
      o.close();
      return true;
    }
    function finish(blob) {
      const r = review;
      if (!teardown()) return;
      if (r) setTimeout(() => URL.revokeObjectURL(r.url), 500);
      resolve(blob);
    }
    const cancel = () => finish(null);

    // stop the camera in the background; restart it when the app comes back
    function onVis() {
      if (document.hidden) { clearTimeout(countdown); stopStream(); }
      else if (!closed && !review && root.dataset.state === "live") start();
    }
    const onHide = () => stopStream();
    const onRoute = () => cancel();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("hashchange", onRoute);

    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-c]");
      if (!b) return;
      const a = b.dataset.c;
      if (a === "close") cancel();
      else if (a === "shoot") shoot();
      else if (a === "flip") {
        if (busy || review) return;
        facing = facing === "user" ? "environment" : "user";
        syncUi(); start();
      } else if (a === "timer") {
        timerOn = !timerOn; saveSettings({ camTimer: timerOn }); syncUi();
        showHint(timerOn ? "⏱ 3-second timer on" : "Timer off", 1500);
      } else if (a === "glow") {
        glowOn = !glowOn; saveSettings({ camGlow: glowOn }); syncUi();
        if (!glowOn) showHint("Glow off. Keep it the same every day so your progress comparisons stay fair.");
      } else if (a === "retake") retake();
      else if (a === "use" && review) finish(review.blob);
      else if (a === "fb-front") fallbackPick(true);
      else if (a === "fb-back") fallbackPick(false);
    });

    syncUi();
    start();
  });
}
