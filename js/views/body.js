/* Weight log + chart, and the water tracker. */
import { esc, todayStr, addDays, fmtDay, toast, confirmDialog } from "../util.js";
import * as db from "../db.js";
import { settings, toDisp, fromDisp, unitLabel, award, checkBadges, getWater, addWater } from "../store.js";
import { lineChart, barChart, ring } from "../charts.js";
import { subHeader } from "./ui.js";

export async function renderWeight(el) {
  const draw = async () => {
    const s = settings();
    const list = (await db.all("weight")).sort((a, b) => a.date.localeCompare(b.date));
    const last = list[list.length - 1];
    const start = s.weightStart ?? list[0]?.lb;
    const u = unitLabel();
    const change = last && start ? last.lb - start : 0;
    const toGo = s.goalWeight && last ? s.goalWeight - last.lb : null;
    el.innerHTML = subHeader("Weight") + `
      <section class="card">
        <div class="stat-row">
          <div><span class="muted small">Start</span><b>${start ? toDisp(start) : "–"}</b></div>
          <div><span class="muted small">Now</span><b>${last ? toDisp(last.lb) : "–"}</b></div>
          <div><span class="muted small">Change</span><b class="${change >= 0 ? "good-t" : ""}">${change > 0 ? "+" : ""}${toDisp(change)}</b></div>
          <div><span class="muted small">Goal</span><b>${s.goalWeight ? toDisp(s.goalWeight) : "–"}</b></div>
        </div>
        ${toGo != null ? `<p class="muted small center">${toGo > 0 ? `${toDisp(toGo)} ${u} to go. Eat, lift, sleep, repeat.` : "Goal reached! Set a new one in Settings. 🎉"}</p>` : ""}
      </section>
      <section class="card log-card"><h3>Log today's weight</h3>
        <div class="row gap"><input class="input flex1" id="wt" type="number" inputmode="decimal" step="0.1" placeholder="${last ? toDisp(last.lb) : "e.g. 125"}" aria-label="Weight in ${u}">
        <span class="unit-tag">${u}</span><button class="btn blue" data-act="log">Log</button></div>
        <p class="muted small">Best: same time each morning, after the bathroom, before eating.</p></section>
      <section class="card"><h3>Trend</h3>${lineChart(list.slice(-60).map((w) => ({ x: fmtDay(w.date, { month: "numeric", day: "numeric" }), y: toDisp(w.lb) })), { color: "#64D2FF", goal: s.goalWeight ? toDisp(s.goalWeight) : undefined, goalLabel: "goal" })}</section>
      <section class="card">${list.slice().reverse().slice(0, 30).map((w) => `<div class="list-row static"><span class="flex1">${esc(fmtDay(w.date, { weekday: "short", month: "short", day: "numeric" }))}</span><b>${toDisp(w.lb)} ${u}</b>
        <button class="icon-btn sm" data-del="${w.id}" aria-label="Delete">✕</button></div>`).join("") || `<p class="muted">No entries yet.</p>`}</section>`;
  };
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act],[data-del]");
    if (!b) return;
    if (b.dataset.act === "log") {
      const v = parseFloat(el.querySelector("#wt").value);
      if (!v || v < 30 || v > 700) { toast("Enter a valid weight"); return; }
      const date = todayStr();
      await db.put("weight", { id: date, date, lb: fromDisp(v) });
      await award(`weight|${date}`, 5, "Weight logged", date);
      await checkBadges();
      draw();
    } else if (b.dataset.del) {
      if (await confirmDialog("Delete this entry?", { ok: "Delete", danger: true })) { await db.del("weight", b.dataset.del); draw(); }
    }
  });
  await draw();
}

export async function renderWater(el) {
  const draw = async () => {
    const s = settings();
    const today = todayStr();
    const g = await getWater(today);
    const from = addDays(today, -13);
    const hist = await db.range("water", from, today);
    const by = Object.fromEntries(hist.map((h) => [h.date, h.glasses]));
    const days = Array.from({ length: 14 }, (_, i) => addDays(from, i));
    el.innerHTML = subHeader("Water") + `
      <section class="card water-hero grad-blue">
        ${ring(g / s.waterGoal, { size: 180, stroke: 16, colors: ["#64D2FF", "#0A84FF"], track: "rgba(255,255,255,.18)", inner: `<text x="90" y="92" text-anchor="middle" class="ring-t xl">${g}</text><text x="90" y="118" text-anchor="middle" class="ring-s">of ${s.waterGoal} glasses</text>` })}
        <div class="row gap"><button class="btn ghost-light flex1" data-act="undo" ${g ? "" : "disabled"}>Undo</button><button class="btn white flex1" data-act="add">+ 1 glass</button></div>
      </section>
      <section class="card"><h3>Last 14 days</h3>${barChart(days.map((d) => ({ x: fmtDay(d, { weekday: "narrow" }), y: by[d] || 0, dim: d !== today })), { goal: s.waterGoal, colors: ["#64D2FF", "#0A84FF"] })}</section>
      <section class="card"><h3>Reminders that work offline</h3>
        <p class="muted small">Web apps can't send scheduled alerts on iPhone while offline, so let the built-in Reminders app nudge you:</p>
        <ol class="steps"><li>Open <b>Reminders</b> and tap <b>New Reminder</b>.</li><li>Type “Drink water 💧”.</li>
        <li>Tap the <b>ⓘ</b> button, turn on <b>Date</b> and <b>Time</b>, set 9:00 AM.</li>
        <li>Tap <b>Repeat</b> → <b>Hourly</b>, then tap <b>Done</b>.</li>
        <li>Hourly too much at night? Instead make a few <b>Daily</b> reminders (e.g. 7 AM, 11 AM, 3 PM, 7 PM).</li></ol></section>`;
  };
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    await addWater(todayStr(), b.dataset.act === "add" ? 1 : -1);
    await checkBadges();
    draw();
  });
  await draw();
}
