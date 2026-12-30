/* Settings: goals, units, training days, PIN, Canvas, backup export/import, reset, about. */
import { esc, todayStr, toast, confirmDialog, pickFile, shareOrDownload, blobToDataURL, dataURLToBlob } from "../util.js";
import * as db from "../db.js";
import { settings, saveSettings, toDisp, fromDisp, loadSettings, resetCaches } from "../store.js";
import { setupPin } from "./lock.js";
import { subHeader } from "./ui.js";

export const APP_VERSION = "1.1.0";
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/* ---------------- Backup ---------------- */
export async function exportBackup({ photos = true } = {}) {
  const out = { app: "glowup2027", version: 1, exportedAt: new Date().toISOString(), withPhotos: photos, stores: {} };
  for (const name of Object.keys(db.STORES)) {
    if (!photos && (name === "photos" || name === "blobs")) continue;
    const rows = await db.all(name);
    const conv = [];
    for (const r of rows) {
      const o = { ...r };
      for (const [k, v] of Object.entries(o)) if (v instanceof Blob) o[k] = { __blob: await blobToDataURL(v) };
      conv.push(o);
    }
    out.stores[name] = conv;
  }
  return new Blob([JSON.stringify(out)], { type: "application/json" });
}
export async function importBackup(text) {
  const data = JSON.parse(text);
  if (data.app !== "glowup2027" || !data.stores) throw new Error("That file isn't a Glow Up backup.");
  for (const name of Object.keys(db.STORES)) {
    const rows = data.stores[name];
    if (!rows) continue; // keep existing photos when restoring a no-photo backup
    await db.clear(name);
    const conv = [];
    for (const r of rows) {
      const o = { ...r };
      for (const [k, v] of Object.entries(o)) if (v && typeof v === "object" && v.__blob) o[k] = await dataURLToBlob(v.__blob);
      conv.push(o);
    }
    await db.putMany(name, conv);
  }
  resetCaches();
  await loadSettings();
}

export async function render(el) {
  const draw = async () => {
    const s = settings();
    let storage = "";
    try {
      const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : false;
      const est = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
      storage = `${est ? `Using ${(est.usage / 1048576).toFixed(1)} MB. ` : ""}${persisted ? "Storage is marked persistent ✓" : "Storage not marked persistent (iOS may still clear it if the phone runs low or the app goes unused for weeks)."}`;
    } catch (e) { storage = ""; }
    const lastBackup = await db.kvGet("lastBackup", null);
    el.innerHTML = subHeader("Settings") + `
      <section class="card form">
        <h3>Profile & goals</h3>
        <label class="field"><span>Name</span><input data-k="name" value="${esc(s.name)}" maxlength="30"></label>
        <div class="field"><span>Units</span><div class="seg small"><button data-units="lb" class="${s.units === "lb" ? "on" : ""}">lb</button><button data-units="kg" class="${s.units === "kg" ? "on" : ""}">kg</button></div></div>
        <div class="row gap"><label class="field flex1"><span>Start weight (${s.units})</span><input data-k="weightStart" data-w type="number" inputmode="decimal" value="${s.weightStart ? toDisp(s.weightStart) : ""}"></label>
        <label class="field flex1"><span>Goal weight (${s.units})</span><input data-k="goalWeight" data-w type="number" inputmode="decimal" value="${s.goalWeight ? toDisp(s.goalWeight) : ""}"></label></div>
        <div class="row gap"><label class="field flex1"><span>Calories / day</span><input data-k="calGoal" data-n type="number" inputmode="numeric" value="${s.calGoal}"></label>
        <label class="field flex1"><span>Protein g / day</span><input data-k="protGoal" data-n type="number" inputmode="numeric" value="${s.protGoal}"></label></div>
        <div class="row gap"><label class="field flex1"><span>Water glasses</span><input data-k="waterGoal" data-n type="number" inputmode="numeric" value="${s.waterGoal}"></label>
        <label class="field flex1"><span>Study min / day</span><input data-k="studyGoal" data-n type="number" inputmode="numeric" value="${s.studyGoal}"></label></div>
        <label class="field"><span>Rest timer (seconds)</span><input data-k="restSecs" data-n type="number" inputmode="numeric" value="${s.restSecs}"></label>
        <label class="field"><span>Your why</span><textarea data-k="why" class="textarea" rows="3">${esc(s.why)}</textarea></label>
        <div class="field"><span>Training days (lock-in reminder shows on these)</span><div class="days">${DAY_NAMES.map((d, i) => `<button class="day ${s.trainingDays.includes(i) ? "on" : ""}" data-day="${i}">${d}</button>`).join("")}</div></div>
        <label class="toggle-row"><input type="checkbox" data-k="showEggs" ${s.showEggs ? "checked" : ""}><span>Show egg foods in food search</span></label>
        <button class="btn primary block" data-act="save">Save changes</button>
      </section>
      <section class="card"><h3>Habits</h3><p class="muted small">Add, edit, delete, or reorder habits.</p><a class="btn ghost block" href="#/habits">Manage habits</a></section>
      <section class="card"><h3>Camera</h3>
        <label class="toggle-row"><input type="checkbox" data-k="mirrorFront" data-instant ${s.mirrorFront !== false ? "checked" : ""}><span>Mirror front-camera photos (Snapchat style)</span></label>
        <p class="muted small">On: progress photos look exactly like the camera preview, the way Snapchat saves selfies. Off: saved the way others see you. Back-camera photos are never mirrored.</p></section>
      <section class="card"><h3>Passcode</h3>
        <p class="muted small">${s.pinHash ? "PIN is on. The app locks when opened and after 1 minute in the background." : "No PIN set."}</p>
        <div class="row gap"><button class="btn ghost flex1" data-act="pin">${s.pinHash ? "Change PIN" : "Set PIN"}</button>${s.pinHash ? `<button class="btn ghost flex1" data-act="nopin">Turn off</button>` : ""}</div></section>
      <section class="card form"><h3>Canvas</h3>
        <label class="field"><span>Calendar feed URL</span><input data-k="canvasUrl" type="url" inputmode="url" value="${esc(s.canvasUrl)}" placeholder="https://…/feeds/calendars/user_….ics"></label>
        <label class="field"><span>CORS proxy (optional)</span><input data-k="proxyUrl" type="url" inputmode="url" value="${esc(s.proxyUrl)}" placeholder="https://your-proxy.example/?url={url}"></label>
        <p class="muted small">Use <b>{url}</b> where the feed link goes; otherwise it's appended. Only use a proxy you trust, since the feed link is private.</p>
        <button class="btn primary block" data-act="save">Save</button></section>
      <section class="card"><h3>Backup</h3>
        <p class="muted small">Everything lives only on this phone. iPhone can delete web-app data if storage runs low or the app isn't opened for a long time, so export a backup every week or two and keep it in Files or iCloud Drive.</p>
        <p class="muted small">${lastBackup ? "Last export: " + esc(new Date(lastBackup).toLocaleString()) : "No backup exported yet."}</p>
        <button class="btn blue block" data-act="export">Export full backup (with photos)</button>
        <button class="btn ghost block" data-act="export-lite">Export without photos (small)</button>
        <button class="btn ghost block" data-act="import">Import backup</button>
        <p class="muted small">${esc(storage)}</p></section>
      <section class="card"><h3>Reminders</h3><p class="muted small">For water or gym nudges that work offline, use the iPhone Reminders app. <a href="#/you/water">See the steps</a>.</p></section>
      <section class="card danger-card"><h3>Reset</h3><p class="muted small">Erase every log, photo and setting on this phone.</p><button class="btn danger block" data-act="reset">Reset all data</button></section>
      <section class="card about"><h3>About</h3><p class="muted small">Glow Up 2027 · v${APP_VERSION}. Works fully offline. No accounts, no tracking, no servers: your data never leaves this phone unless you export it. Nutrition values are standard estimates, not medical advice.</p></section>`;
  };

  async function save() {
    const patch = {};
    el.querySelectorAll("[data-k]").forEach((inp) => {
      const k = inp.dataset.k;
      if (inp.type === "checkbox") patch[k] = inp.checked;
      else if (inp.hasAttribute("data-w")) patch[k] = inp.value ? fromDisp(parseFloat(inp.value)) : null;
      else if (inp.hasAttribute("data-n")) patch[k] = Number(inp.value) || settings()[k];
      else patch[k] = inp.value.trim();
    });
    patch.trainingDays = [...el.querySelectorAll(".day.on")].map((b) => Number(b.dataset.day));
    patch.name = patch.name || "Bhavish";
    await saveSettings(patch);
    toast("Saved", "good");
  }

  el.addEventListener("change", async (e) => {
    const inp = e.target.closest("[data-instant]");
    if (!inp) return;
    await saveSettings({ [inp.dataset.k]: inp.checked });
    toast("Saved", "good");
  });

  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act],[data-units],[data-day]");
    if (!b) return;
    if (b.dataset.day) { b.classList.toggle("on"); return; }
    if (b.dataset.units) { await save(); await saveSettings({ units: b.dataset.units }); return draw(); }
    const act = b.dataset.act;
    if (act === "save") { await save(); draw(); }
    else if (act === "pin") { if (await setupPin()) { toast("PIN saved", "good"); draw(); } }
    else if (act === "nopin") {
      if (await confirmDialog("Turn off the PIN lock?", { ok: "Turn off" })) { await saveSettings({ pinHash: null }); draw(); }
    } else if (act === "export" || act === "export-lite") {
      toast("Preparing backup…");
      const blob = await exportBackup({ photos: act === "export" });
      await db.kvSet("lastBackup", Date.now());
      const r = await shareOrDownload(blob, `glowup-backup-${todayStr()}${act === "export" ? "" : "-nophotos"}.json`);
      if (r === "downloaded") toast("Backup saved. Move it to iCloud Drive to keep it safe.", "good");
      draw();
    } else if (act === "import") {
      const f = await pickFile(".json,application/json");
      if (!f) return;
      if (!(await confirmDialog("Importing replaces your current data with the backup (including its PIN, if it had one). Continue?", { ok: "Import", danger: true }))) return;
      try {
        await importBackup(await f.text());
        toast("Backup restored ✓", "good");
        setTimeout(() => location.reload(), 600);
      } catch (err) {
        toast(err.message || "Import failed", "bad");
      }
    } else if (act === "reset") {
      if (!(await confirmDialog("Erase ALL Glow Up data on this phone? Export a backup first if you want to keep anything.", { ok: "Erase everything", danger: true }))) return;
      if (!(await confirmDialog("Are you sure? This cannot be undone.", { ok: "Yes, erase", danger: true }))) return;
      await db.wipe();
      localStorage.clear();
      location.hash = "";
      location.reload();
    }
  });
  await draw();
}
