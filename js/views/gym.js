/* Gym: 3-day full-body bulk program, set logging, PRs, rest timer, stretch routine, history. */
import { esc, todayStr, fmtDay, sheet, overlay, confirmDialog, toast, confetti, uid, unlockAudio, vibrate, beep, round1, sum } from "../util.js";
import { PROGRAM, PROGRAM_NOTES, STRETCHES } from "../data/content.js";
import * as db from "../db.js";
import { settings, toDisp, fromDisp, unitLabel, award, autoComplete, checkBadges, e1rm, queueCelebration } from "../store.js";
import { startRest } from "../timers.js";
import { tabHeader, stepper, wireSteppers } from "./ui.js";
import { showLockIn } from "./lock.js";
import { ring } from "../charts.js";

const exById = {};
for (const [day, d] of Object.entries(PROGRAM)) for (const ex of d.exercises) exById[ex.id] = { ...ex, day };

async function finishedWorkouts() {
  return (await db.all("workouts")).sort((a, b) => b.finishedAt - a.finishedAt);
}
/** Suggested next day: rotate A -> B -> C after the last finished workout. */
function suggestDay(workouts) {
  const last = workouts[0];
  if (!last) return "A";
  return { A: "B", B: "C", C: "A" }[last.day] || "A";
}
function lastSetsFor(workouts, exId) {
  for (const w of workouts) {
    const sets = w.sets.filter((s) => s.ex === exId);
    if (sets.length) return { date: w.date, sets };
  }
  return null;
}
function bestFor(workouts, exId) {
  let best = 0;
  for (const w of workouts) for (const s of w.sets) if (s.ex === exId) best = Math.max(best, e1rm(s.w, s.r));
  return best;
}

export async function render(el, route) {
  let selDay = null, home = false;
  let A = null; // in-memory active workout (persisted to IndexedDB on every change)

  const draw = async () => {
    const workouts = await finishedWorkouts();
    A = await db.kvGet("activeWorkout", null);
    if (A) return drawActive(A, workouts);
    const s = settings();
    const sug = suggestDay(workouts);
    selDay = selDay || sug;
    const day = PROGRAM[selDay];
    const isTraining = s.trainingDays.includes(new Date().getDay());
    const doneToday = workouts.some((w) => w.date === todayStr());
    const stretchedToday = (await db.byDate("stretches", todayStr())).length > 0;
    el.innerHTML = tabHeader("Gym", `<button class="pill-btn" data-act="history">History</button>`) + `
      ${doneToday ? `<div class="card good-card">✅ Workout done today. Eat big and sleep 8 hours.</div>` : ""}
      ${!isTraining && !doneToday ? `<div class="card rest-card"><div class="row between"><div><p class="eyebrow">REST DAY</p><h3>Stretch for 4 minutes</h3>
        <p class="muted small">${stretchedToday ? "Done today ✓ " : ""}Counts toward your Gym habit.</p></div><button class="btn violet" data-act="stretch">Start</button></div></div>` : ""}
      <section class="card workout-hero grad-yellow">
        <p class="eyebrow dark">${selDay === sug ? "SUGGESTED TODAY" : "SELECTED"}</p>
        <h2>${esc(day.name)}</h2><p class="dark-sub">${esc(day.focus)} · ${day.exercises.length} exercises · ~50 min</p>
        <div class="seg">${Object.keys(PROGRAM).map((k) => `<button class="${k === selDay ? "on" : ""}" data-act="day" data-day="${k}">Day ${k}</button>`).join("")}</div>
        <label class="toggle-row dark"><input type="checkbox" data-act="home" ${home ? "checked" : ""}><span>Home version (no gym)</span></label>
      </section>
      <section class="card ex-preview">${day.exercises.map((ex) => {
        const last = lastSetsFor(workouts, ex.id);
        return `<div class="ex-prev-row"><div class="flex1"><p class="ex-name">${esc(home ? ex.home : ex.name)}</p>
          <p class="muted small">${ex.sets} × ${esc(ex.reps)}${last ? ` · last: ${esc(fmtSets(last.sets, ex))}` : ""}</p></div></div>`;
      }).join("")}</section>
      <button class="btn yellow block big-btn" data-act="start">Start workout</button>
      <div class="row gap"><button class="btn ghost flex1" data-act="stretch">🤸 Stretch routine</button><button class="btn ghost flex1" data-act="nofeel">😮‍💨 Don't feel like it</button></div>
      <section class="card notes"><p class="eyebrow">HOW TO PROGRESS</p><ul>${PROGRAM_NOTES.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></section>`;
  };

  function fmtSets(sets, ex) {
    return sets.map((s) => (ex.bw || !s.w ? `${s.r}${ex.unit === "s" ? "s" : ""}` : `${toDisp(s.w)}×${s.r}`)).join(", ");
  }

  async function startWorkout() {
    unlockAudio();
    const workouts = await finishedWorkouts();
    const day = PROGRAM[selDay];
    const ex = {};
    for (const e of day.exercises) {
      const last = lastSetsFor(workouts, e.id);
      const base = last ? last.sets[0] : { w: 0, r: parseInt(e.reps) || 10 };
      ex[e.id] = Array.from({ length: e.sets }, (_, i) => ({ w: last?.sets[i]?.w ?? base.w, r: last?.sets[i]?.r ?? base.r, done: false }));
    }
    await db.kvSet("activeWorkout", { id: uid(), day: selDay, home, startedAt: Date.now(), ex });
    draw();
  }

  async function drawActive(a, workouts) {
    const day = PROGRAM[a.day];
    const u = unitLabel();
    const doneSets = sum(Object.values(a.ex), (sets) => sets.filter((s) => s.done).length);
    const totalSets = sum(Object.values(a.ex), (sets) => sets.length);
    el.innerHTML = tabHeader(day.name, `<span class="pill">${doneSets}/${totalSets} sets</span>`) + `
      <div class="progress-line"><i style="width:${totalSets ? (doneSets / totalSets) * 100 : 0}%"></i></div>
      ${day.exercises.map((ex) => {
        const last = lastSetsFor(workouts, ex.id);
        const sets = a.ex[ex.id] || [];
        return `<section class="card ex-card" data-ex="${ex.id}">
          <div class="row between"><h3>${esc(a.home ? ex.home : ex.name)}</h3><span class="pill">${ex.sets} × ${esc(ex.reps)}</span></div>
          <p class="muted small">${last ? `Last (${esc(fmtDay(last.date))}): ${esc(fmtSets(last.sets, ex))}` : ex.bw ? "First time: slow and controlled, perfect form." : "First time: pick a weight you can lift with good form for every rep."}</p>
          <div class="set-head"><span>Set</span>${ex.bw ? "" : `<span>${u}</span>`}<span>${ex.unit === "s" ? "sec" : "reps"}</span><span></span></div>
          ${sets.map((s, i) => `<div class="set-row ${s.done ? "done" : ""} ${ex.bw ? "bw" : ""}" data-i="${i}">
            <span class="set-n">${i + 1}${s.pr ? " 🏆" : ""}</span>
            ${ex.bw ? "" : stepper("w", toDisp(s.w), u === "kg" ? 2.5 : 5)}
            ${stepper("r", s.r, ex.unit === "s" ? 5 : 1)}
            <button class="check-btn" data-act="set" aria-label="Log set ${i + 1}">${s.done ? "✓" : ""}</button>
          </div>`).join("")}
          <button class="link-btn" data-act="addset">+ Add set</button>
        </section>`;
      }).join("")}
      <button class="btn yellow block big-btn" data-act="finish">Finish workout</button>
      <button class="btn ghost block" data-act="discard">Discard workout</button>`;

    // Stepper edits update the active workout
    el.querySelectorAll(".ex-card").forEach((card) => {
      const exId = card.dataset.ex;
      card.querySelectorAll(".set-row").forEach((row) => {
        wireSteppers(row, async (name, v) => {
          const set = A.ex[exId][Number(row.dataset.i)];
          if (name === "w") set.w = round1(fromDisp(v)); else set.r = Math.round(v);
          db.kvSet("activeWorkout", A);
        });
      });
    });
  }

  async function logSet(card, row) {
    unlockAudio();
    const exId = card.dataset.ex, i = Number(row.dataset.i);
    const a = A;
    const set = a.ex[exId][i];
    set.done = !set.done;
    if (set.done) {
      const ex = exById[exId];
      const workouts = await finishedWorkouts();
      const hist = bestFor(workouts, exId);
      const sessionBest = Math.max(0, ...a.ex[exId].filter((s, k) => s.done && k !== i).map((s) => e1rm(s.w, s.r)));
      const v = e1rm(set.w, set.r);
      if (hist > 0 && v > hist && v > sessionBest && set.r > 0) {
        set.pr = true;
        vibrate([80, 60, 80]);
        queueCelebration({ emoji: "🏆", title: "New PR!", text: `${ex.name}: ${ex.bw ? set.r + (ex.unit === "s" ? " s" : " reps") : toDisp(set.w) + " " + unitLabel() + " × " + set.r}. Stronger than ever.` });
      }
      startRest();
    } else set.pr = false;
    await db.kvSet("activeWorkout", a);
    drawActive(a, await finishedWorkouts());
  }

  async function finish() {
    const a = A;
    const sets = [];
    for (const [ex, list] of Object.entries(a.ex)) for (const s of list) if (s.done) sets.push({ ex, w: s.w, r: s.r, pr: !!s.pr });
    if (!sets.length) { toast("Log at least one set first"); return; }
    const volume = Math.round(sum(sets.filter((s) => !exById[s.ex]?.bw), (s) => s.w * s.r));
    const prs = new Set(sets.filter((s) => s.pr).map((s) => s.ex)).size;
    const date = todayStr();
    await db.put("workouts", { id: a.id, date, day: a.day, home: a.home, startedAt: a.startedAt, finishedAt: Date.now(), sets, volume, prs });
    await db.kvSet("activeWorkout", null);
    await award(`workout|${a.id}`, 50, "Workout finished", date);
    if (prs) await award(`pr|${a.id}`, 25 * prs, `${prs} PR${prs > 1 ? "s" : ""}`, date);
    await autoComplete("gym", date, true);
    await checkBadges();
    queueCelebration({ emoji: "💪", title: "Workout done!", text: `${sets.length} set${sets.length === 1 ? "" : "s"} · ${volume.toLocaleString()} lb volume${prs ? ` · ${prs} PR${prs > 1 ? "s" : ""} 🏆` : ""}. Now eat: aim for ${settings().protGoal} g protein today.` });
    draw();
  }

  async function history() {
    const workouts = await finishedWorkouts();
    const stretches = (await db.all("stretches")).sort((a, b) => b.ts - a.ts);
    const s = sheet(`<h2>History</h2>
      ${workouts.length ? workouts.map((w) => `<button class="list-row" data-w="${w.id}"><div class="flex1"><b>${esc(PROGRAM[w.day]?.name || w.day)}</b>${w.home ? " · home" : ""}
        <p class="muted small">${esc(fmtDay(w.date, { weekday: "short", month: "short", day: "numeric" }))} · ${w.sets.length} set${w.sets.length === 1 ? "" : "s"} · ${w.volume.toLocaleString()} lb</p></div>${w.prs ? `<span class="pill orange">🏆 ${w.prs}</span>` : ""}</button>`).join("")
        : `<p class="muted">No workouts yet. Your first one is the hardest. Then it gets addictive.</p>`}
      ${stretches.length ? `<h3 class="mt">Stretch sessions</h3><p class="muted">${stretches.length} total · last ${esc(fmtDay(stretches[0].date))}</p>` : ""}`, { cls: "tall" });
    s.el.querySelectorAll("[data-w]").forEach((b) => b.addEventListener("click", () => {
      const w = workouts.find((x) => x.id === b.dataset.w);
      const byEx = {};
      for (const st of w.sets) (byEx[st.ex] ||= []).push(st);
      sheet(`<h2>${esc(PROGRAM[w.day]?.name)}</h2><p class="muted">${esc(fmtDay(w.date, { weekday: "long", month: "long", day: "numeric" }))}</p>
        ${Object.entries(byEx).map(([ex, list]) => `<div class="list-row static"><div class="flex1"><b>${esc(exById[ex]?.name || ex)}</b>
        <p class="muted small">${esc(fmtSets(list, exById[ex] || {}))}${list.some((x) => x.pr) ? " · 🏆 PR" : ""}</p></div></div>`).join("")}
        <button class="btn danger block mt" id="delw">Delete workout</button>`).el.querySelector("#delw").addEventListener("click", async () => {
        if (!(await confirmDialog("Delete this workout?", { ok: "Delete", danger: true }))) return;
        await db.del("workouts", w.id); toast("Deleted");
        document.querySelectorAll(".sheet-wrap").forEach((x) => x.remove()); document.body.classList.remove("noscroll"); draw();
      });
    }));
  }

  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "day") { selDay = b.dataset.day; draw(); }
    else if (act === "start") startWorkout();
    else if (act === "stretch") stretchRoutine();
    else if (act === "nofeel") showLockIn("nofeel");
    else if (act === "history") history();
    else if (act === "set") logSet(b.closest(".ex-card"), b.closest(".set-row"));
    else if (act === "addset") {
      const card = b.closest(".ex-card");
      const a = A;
      const list = a.ex[card.dataset.ex];
      const prev = list[list.length - 1] || { w: 0, r: 10 };
      list.push({ w: prev.w, r: prev.r, done: false });
      await db.kvSet("activeWorkout", a); drawActive(a, await finishedWorkouts());
    } else if (act === "finish") finish();
    else if (act === "discard") {
      if (await confirmDialog("Discard this workout? Logged sets will be lost.", { ok: "Discard", danger: true })) { await db.kvSet("activeWorkout", null); draw(); }
    }
  });
  el.addEventListener("change", (e) => { if (e.target.matches("[data-act=home]")) { home = e.target.checked; draw(); } });

  await draw();
  if (route.query.get("stretch")) stretchRoutine();
}

/** Guided rest-day stretch routine (6 stretches with a countdown). */
export function stretchRoutine() {
  unlockAudio();
  let i = 0, endAt = 0, remain = STRETCHES[0].secs * 1000, running = false, timer = null;
  const o = overlay(`<div class="stretch"><button class="icon-btn close-x" aria-label="Close">✕</button>
    <p class="eyebrow">REST-DAY STRETCH</p><div class="st-body"></div></div>`, "stretch-ov");
  const body = o.el.querySelector(".st-body");
  const total = STRETCHES.reduce((a, s) => a + s.secs, 0);
  const ringHtml = (left) => ring(1 - left / (STRETCHES[i].secs * 1000), { size: 220, stroke: 14, colors: ["#BF5AF2", "#5AC8FA"], inner: `<text x="110" y="124" text-anchor="middle" class="ring-t xl">${Math.ceil(left / 1000)}</text>` });
  const drawS = () => {
    const st = STRETCHES[i];
    const left = running ? Math.max(0, endAt - Date.now()) : remain;
    body.innerHTML = `<p class="muted">${i + 1} of ${STRETCHES.length}</p>
      <h1>${esc(st.name)}</h1>
      <div class="st-ring">${ringHtml(left)}</div>
      <p class="st-how">${esc(st.how)}</p>
      <div class="row gap"><button class="btn ghost flex1" data-s="prev" ${i === 0 ? "disabled" : ""}>Back</button>
      <button class="btn violet flex1" data-s="toggle">${running ? "Pause" : left < st.secs * 1000 ? "Resume" : "Start"}</button>
      <button class="btn ghost flex1" data-s="next">Skip</button></div>
      <p class="muted small center">Whole routine ≈ ${Math.round(total / 60)} min</p>`;
  };
  const go = (n) => {
    if (n >= STRETCHES.length) return done();
    i = Math.max(0, n); remain = STRETCHES[i].secs * 1000;
    if (running) endAt = Date.now() + remain;
    drawS();
  };
  const loop = () => {
    if (running && Date.now() >= endAt) { vibrate(200); beep(1); go(i + 1); return; }
    const r = running && body.querySelector(".st-ring");
    if (r) r.innerHTML = ringHtml(Math.max(0, endAt - Date.now()));
  };
  async function done() {
    running = false; clearInterval(timer);
    const date = todayStr(), id = uid();
    await db.put("stretches", { id, date, ts: Date.now() });
    await award(`stretch|${date}`, 20, "Stretch routine", date);
    await autoComplete("gym", date, true);
    await checkBadges();
    confetti();
    body.innerHTML = `<div class="celebrate"><div class="cele-flame">🤸</div><h2>Stretch done</h2><p class="muted">Recovery is part of the bulk. See you at the next workout.</p>
      <button class="btn violet block" data-s="close">Close</button></div>`;
  }
  timer = setInterval(loop, 250);
  body.addEventListener("click", (e) => {
    const b = e.target.closest("[data-s]");
    if (!b) return;
    const a = b.dataset.s;
    if (a === "toggle") {
      if (running) { remain = Math.max(0, endAt - Date.now()); running = false; }
      else { endAt = Date.now() + remain; running = true; }
      drawS();
    } else if (a === "next") go(i + 1);
    else if (a === "prev") go(i - 1);
    else if (a === "close") { clearInterval(timer); o.close(); window.glowRefresh && window.glowRefresh(); }
  });
  o.el.querySelector(".close-x").addEventListener("click", () => { clearInterval(timer); o.close(); });
  drawS();
}
