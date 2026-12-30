/* Global timers that survive navigation: the gym rest timer and the study focus (Pomodoro) timer.
   They are timestamp based (endAt), so they stay correct while the app is in the background.
   Ephemeral timer state lives in localStorage; logged study minutes go to IndexedDB. */
import { $, fmtClock, vibrate, beep, toast, esc } from "./util.js";
import { logStudy, settings } from "./store.js";

const LS = "glowup.timers";
let state = load();
function load() {
  try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; }
}
function save() { localStorage.setItem(LS, JSON.stringify(state)); }

/* ---------- Rest timer ---------- */
export function startRest(secs = settings().restSecs || 90) {
  state.rest = { endAt: Date.now() + secs * 1000, secs };
  save(); tick();
}
export function addRest(secs) {
  if (!state.rest) return;
  state.rest.endAt += secs * 1000; save(); tick();
}
export function stopRest() { state.rest = null; save(); tick(); }

/* ---------- Focus timer ---------- */
export function focusState() {
  return state.focus || (state.focus = { mode: "focus", focusMin: 25, breakMin: 5, endAt: null, remain: 25 * 60000, uid: null, title: "" });
}
export function setFocusDurations(focusMin, breakMin) {
  const f = focusState();
  f.focusMin = focusMin; f.breakMin = breakMin;
  if (!f.endAt) f.remain = (f.mode === "focus" ? focusMin : breakMin) * 60000;
  save(); tick();
}
export function linkAssignment(uid, title) { const f = focusState(); f.uid = uid; f.title = title || ""; save(); tick(); }
export function startFocus() {
  const f = focusState();
  if (f.endAt) return;
  if (f.mode === "focus" && f.remain === f.focusMin * 60000) f.segStart = Date.now();
  f.endAt = Date.now() + f.remain; save(); tick();
}
export function pauseFocus() {
  const f = focusState();
  if (!f.endAt) return;
  f.remain = Math.max(0, f.endAt - Date.now()); f.endAt = null; save(); tick();
}
/** Stop the timer; in focus mode, log the minutes already done. */
export async function stopFocus() {
  const f = focusState();
  const total = f.focusMin * 60000;
  const left = f.endAt ? f.endAt - Date.now() : f.remain;
  const doneMin = f.mode === "focus" ? Math.floor((total - left) / 60000) : 0;
  f.endAt = null; f.mode = "focus"; f.remain = total; save(); tick();
  if (doneMin >= 1) { await logStudy(doneMin, f.uid); toast(`Logged ${doneMin} min of study`, "good"); }
  return doneMin;
}
export function focusRemaining() {
  const f = focusState();
  return f.endAt ? Math.max(0, f.endAt - Date.now()) : f.remain;
}

/* ---------- Ticker ---------- */
let busy = false;
async function tick() {
  if (busy) return;
  busy = true;
  try {
    const now = Date.now();
    // Rest timer finished
    if (state.rest && now >= state.rest.endAt) {
      state.rest = null; save();
      vibrate([300, 120, 300]); beep(3);
      toast("Rest's over. Next set 💪", "good");
    }
    // Focus timer finished
    const f = state.focus;
    if (f && f.endAt && now >= f.endAt) {
      vibrate([400, 150, 400]); beep(3);
      if (f.mode === "focus") {
        const mins = f.focusMin;
        f.mode = "break"; f.remain = f.breakMin * 60000; f.endAt = Date.now() + f.remain; save();
        await logStudy(mins, f.uid);
        toast(`Focus done: ${mins} min logged. Take ${f.breakMin}.`, "good");
      } else {
        f.mode = "focus"; f.remain = f.focusMin * 60000; f.endAt = null; save();
        toast("Break over. Ready for another round?", "good");
      }
    }
    render();
  } finally {
    busy = false;
  }
}

/** Update every element showing a timer plus the floating bar above the tabs. */
function render() {
  const bar = $("#timerbar");
  const parts = [];
  if (state.rest) {
    const left = state.rest.endAt - Date.now();
    parts.push(`<div class="tb-item rest"><span>⏱️ Rest <b>${fmtClock(left)}</b></span>
      <button class="tb-btn" data-tb="add">+15s</button><button class="tb-btn" data-tb="skip">Skip</button></div>`);
  }
  const f = state.focus;
  if (f && f.endAt && !location.hash.startsWith("#/you/canvas")) {
    parts.push(`<a class="tb-item focus" href="#/you/canvas"><span>${f.mode === "focus" ? "🎯 Focus" : "☕ Break"} <b>${fmtClock(f.endAt - Date.now())}</b></span>
      <span class="tb-sub">${esc(f.title || "")}</span></a>`);
  }
  if (bar) {
    bar.innerHTML = parts.join("");
    bar.classList.toggle("show", parts.length > 0);
    document.body.classList.toggle("has-timer", parts.length > 0);
  }
  document.querySelectorAll("[data-focus-clock]").forEach((el) => { el.textContent = fmtClock(focusRemaining()); });
  document.querySelectorAll("[data-focus-mode]").forEach((el) => { el.textContent = focusState().mode === "focus" ? "Focus" : "Break"; });
}

export function initTimers() {
  const bar = $("#timerbar");
  bar.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tb]");
    if (!b) return;
    if (b.dataset.tb === "add") addRest(15);
    if (b.dataset.tb === "skip") stopRest();
  });
  setInterval(tick, 500);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  tick();
}
