/* Passcode lock (4-digit PIN, SHA-256 hashed) and Lock-in mode. */
import { overlay, sha256, esc, vibrate, confirmDialog, blobUrl, todayStr, dayIndex, pick, $ } from "../util.js";
import { settings, saveSettings, totalXp, levelInfo, glowDays, streakOf, isDone } from "../store.js";
import * as db from "../db.js";
import { LOCKIN_LINES } from "../data/content.js";

const SALT = "glowup2027:";
export const hashPin = (pin) => sha256(SALT + pin);

function pad(title, sub) {
  const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9, "", 0, "⌫"];
  return `<div class="pin">
    <div class="pin-logo">🔥</div>
    <h2 class="pin-title">${esc(title)}</h2><p class="muted pin-sub">${esc(sub)}</p>
    <div class="pin-dots">${"<i></i>".repeat(4)}</div>
    <div class="pin-keys">${keys.map((k) => k === "" ? "<span></span>" : `<button class="pin-key" data-k="${k}" aria-label="${k === "⌫" ? "Delete" : k}">${k}</button>`).join("")}</div>
  </div>`;
}

/** Wire a keypad; onDone(pin) is called with 4 digits and returns true to finish. */
function wirePad(root, onDone) {
  let val = "";
  const dots = root.querySelectorAll(".pin-dots i");
  const show = () => dots.forEach((d, i) => d.classList.toggle("on", i < val.length));
  root.querySelectorAll(".pin-key").forEach((b) => b.addEventListener("click", async () => {
    const k = b.dataset.k;
    if (k === "⌫") val = val.slice(0, -1);
    else if (val.length < 4) val += k;
    show();
    if (val.length === 4) {
      const res = await onDone(val);
      if (res === "reset") { val = ""; show(); return; }
      if (!res) {
        root.querySelector(".pin-dots").classList.add("shake");
        vibrate(120);
        setTimeout(() => { root.querySelector(".pin-dots").classList.remove("shake"); val = ""; show(); }, 450);
      }
    }
  }));
}

let locked = false;
/** Show the lock screen; resolves when the right PIN is entered. */
export function showLock() {
  if (locked || !settings().pinHash) return Promise.resolve();
  locked = true;
  return new Promise((resolve) => {
    const o = overlay(pad("Welcome back", `Enter your PIN, ${settings().name || ""}`) +
      `<button class="link-btn forgot">Forgot PIN?</button>`, "lock-ov");
    wirePad(o.el, async (pin) => {
      if ((await hashPin(pin)) === settings().pinHash) {
        locked = false; o.close(); resolve(); return true;
      }
      return false;
    });
    o.el.querySelector(".forgot").addEventListener("click", async () => {
      const ok = await confirmDialog("There's no way to recover a PIN. Resetting erases ALL Glow Up data on this phone (photos, logs, everything). Export a backup first if you can. Erase everything?", { ok: "Erase all data", danger: true });
      if (!ok) return;
      const ok2 = await confirmDialog("Last check: this cannot be undone.", { ok: "Yes, erase", danger: true });
      if (!ok2) return;
      await db.wipe();
      localStorage.clear();
      location.reload();
    });
  });
}

/** Two-step PIN setup. Resolves with true when saved. */
export function setupPin() {
  return new Promise((resolve) => {
    const o = overlay(pad("Choose a PIN", "4 digits. You'll need it to open the app.") + `<button class="link-btn cancel">Cancel</button>`, "lock-ov");
    let first = null;
    wirePad(o.el, async (pin) => {
      if (!first) {
        first = pin;
        o.el.querySelector(".pin-title").textContent = "Confirm PIN";
        o.el.querySelector(".pin-sub").textContent = "Type it once more";
        return "reset";
      }
      if (pin !== first) {
        first = null;
        o.el.querySelector(".pin-title").textContent = "Didn't match. Choose a PIN";
        return false;
      }
      await saveSettings({ pinHash: await hashPin(pin) });
      o.close(); resolve(true); return true;
    });
    o.el.querySelector(".cancel").addEventListener("click", () => { o.close(); resolve(false); });
  });
}

/** Lock in mode: Why + day-1 vs latest photo + streak/XP at stake + tailored line. */
export async function showLockIn(reason = "") {
  const s = settings();
  const glow = await glowDays();
  const streak = streakOf(glow);
  const xp = await totalXp();
  const lv = levelInfo(xp);
  const gymDone = await isDone("gym", todayStr());
  const photoKeys = (await db.keys("photos")).sort();
  let photos = "";
  if (photoKeys.length >= 1) {
    const first = await db.get("photos", photoKeys[0]);
    const last = await db.get("photos", photoKeys[photoKeys.length - 1]);
    photos = `<div class="li-photos">
      <figure><img src="${blobUrl(first.blob)}" alt="Day one"><figcaption>Day 1</figcaption></figure>
      <figure><img src="${blobUrl(last.blob)}" alt="Latest"><figcaption>${photoKeys.length > 1 ? "Latest" : "Today"}</figcaption></figure></div>`;
  } else {
    photos = `<p class="muted small center">Take your first progress photo and it'll show up here next time.</p>`;
  }
  const atStake = gymDone ? 0 : 60; // workout (50) + habit (10)
  const line = pick(LOCKIN_LINES, dayIndex() + (reason ? 3 : 0));
  const o = overlay(`<div class="lockin">
      <button class="icon-btn close-x" aria-label="Close">✕</button>
      <p class="eyebrow">LOCK IN MODE</p>
      <h1>Lock in, ${esc(s.name || "champ")}.</h1>
      <p class="li-line">${esc(line)}</p>
      ${s.why ? `<div class="card li-why"><p class="eyebrow">YOUR WHY</p><p>“${esc(s.why)}”</p></div>` : ""}
      ${photos}
      <div class="li-stats">
        <div class="card li-stat"><div class="big">🔥 ${streak}</div><div class="muted small">day streak on the line</div></div>
        <div class="card li-stat"><div class="big">⚡ ${atStake}</div><div class="muted small">XP waiting today · Lv ${lv.level}</div></div>
      </div>
      ${gymDone ? `<p class="center good-t">You already trained today. Proud of you. 🏆</p>` : ""}
      <a class="btn orange block" href="#/gym" data-go>Start my workout</a>
      <a class="btn ghost block" href="#/gym?stretch=1" data-go>Do the 4-minute stretch instead</a>
      <button class="link-btn" data-later>Not today</button>
    </div>`, "lockin-ov");
  const close = () => o.close();
  o.el.querySelector(".close-x").onclick = close;
  o.el.querySelector("[data-later]").onclick = close;
  o.el.querySelectorAll("[data-go]").forEach((a) => a.addEventListener("click", close));
}

/** Show lock-in once per training day (from noon) when gym isn't done yet. */
export async function maybeAutoLockIn() {
  const s = settings();
  const today = todayStr();
  if (localStorage.getItem("glowup.lockinShown") === today) return;
  if (!s.trainingDays.includes(new Date().getDay())) return;
  if (new Date().getHours() < 12) return;
  if (await isDone("gym", today)) return;
  localStorage.setItem("glowup.lockinShown", today);
  if (!$(".overlay")) showLockIn();
}
