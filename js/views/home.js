/* Home ("My Tracker"): greeting card, date row, My plan tiles, nutrition card, habit circles,
   streak + level, challenge card, Canvas, stings, pause. */
import { esc, todayStr, dayIndex, pick, blobUrl, relDue, fmtDay, toast, parseDay } from "../util.js";
import { takeProgressPhoto } from "./camera.js";
import { MOTIVATION, MOODS, SOCIAL_LADDER } from "../data/content.js";
import * as db from "../db.js";
import { settings, glowDays, streakOf, getWater, addWater, dayFood, totals, totalXp, levelInfo, listHabits, completionMap, award, autoComplete, checkBadges, studyMinutes, allMoodDays } from "../store.js";
import { ring } from "../charts.js";
import { icon } from "../icons.js";
import { showLockIn } from "./lock.js";

/** "Wed, 30 December 2026" */
export function longDate(ds) {
  const d = parseDay(ds);
  return `${d.toLocaleDateString("en-US", { weekday: "short" })}, ${d.getDate()} ${d.toLocaleDateString("en-US", { month: "long" })} ${d.getFullYear()}`;
}

/** Round avatar: latest progress photo, else initial. */
export async function avatarHtml(cls = "avatar-sm") {
  const keys = (await db.keys("photos")).sort();
  const p = keys.length ? await db.get("photos", keys[keys.length - 1]) : null;
  const name = settings().name || "B";
  return p ? `<span class="${cls}"><img src="${blobUrl(p.blob)}" alt=""></span>` : `<span class="${cls}">${esc(name[0].toUpperCase())}</span>`;
}

async function lastMealPhoto() {
  const withPhoto = (await db.all("food")).filter((f) => f.photoId).sort((a, b) => (b.ts || 0) - (a.ts || 0) || b.date.localeCompare(a.date));
  for (const f of withPhoto.slice(0, 5)) {
    const b = await db.get("blobs", f.photoId);
    if (b) return blobUrl(b.blob);
  }
  return null;
}

export async function render(el) {
  const draw = async () => {
    const s = settings();
    const today = todayStr();
    const [glow, water, food, photo, canvas, canvasDone, sting, xp, habits, cmap, study, moods, avatar, meal, soc, dailyDone] = await Promise.all([
      glowDays(), getWater(today), dayFood(today), db.get("photos", today), db.kvGet("canvas", null),
      db.kvGet("canvasDone", []), db.get("stings", today), totalXp(), listHabits(), completionMap(), studyMinutes(today),
      allMoodDays(), avatarHtml(), lastMealPhoto(), db.kvGet("social", { level: 1, progress: 0 }), db.get("social", `daily|${today}`),
    ]);
    const streak = streakOf(glow);
    const t = totals(food);
    const lv = levelInfo(xp);
    const done = (kind) => { const h = habits.find((x) => x.auto === kind); return !!(h && cmap[h.id]?.has(today)); };
    const doneCount = habits.filter((h) => cmap[h.id]?.has(today)).length;
    const next = (canvas?.events || []).filter((e) => e.due > Date.now() && !canvasDone.includes(e.uid)).sort((a, b) => a.due - b.due)[0];
    const line = pick(MOTIVATION, dayIndex());
    const mood = MOODS.find((m) => m.v === moods[today]?.mood);
    const lvl = SOCIAL_LADDER[Math.min(soc.level, 5) - 1];
    const challenge = dailyDone ? dailyDone.text : pick(lvl.items, dayIndex());
    const check = `<span class="tile-check" aria-label="done">${icon("check", 14)}</span>`;

    const tiles = [
      { id: "gym", t: "Gym", s: done("gym") ? "Done today" : "Workout or stretch", ic: "gym", href: "#/gym", ok: done("gym") },
      { id: "water", t: "Water", s: `${water} of ${s.waterGoal} glasses`, ic: "water", act: "water-open", ok: done("water"), extra: `<button class="tile-plus" data-act="water" aria-label="Add a glass">${icon("plus", 16)}</button>` },
      { id: "food", t: "Food", s: `${t.kcal.toLocaleString()} kcal`, ic: "food", href: "#/food", ok: done("protein") },
      { id: "photo", t: "Photo", s: photo ? "Taken today" : "Tap to take", ic: "camera", act: "photo", ok: !!photo, img: photo ? blobUrl(photo.blob) : null },
      { id: "mood", t: "Mood", s: mood ? mood.label : "Check in", ic: "mood", href: "#/you/mood", ok: !!mood, big: mood ? `<span class="tile-emoji">${mood.e}</span>` : "" },
      { id: "study", t: "Study", s: `${study} of ${s.studyGoal} min`, ic: "book", href: "#/you/canvas", ok: done("study") },
    ];
    const tileHtml = (x) => {
      const attrs = x.href ? `href="${x.href}"` : `role="button" tabindex="0" data-act="${x.act}"`;
      const tag = x.href ? "a" : "div";
      return `<${tag} class="plan-tile ${x.ok ? "ok" : ""} ${x.img ? "has-img" : ""} ${x.id}-tile" ${attrs}>
        ${x.img ? `<img class="tile-img" src="${x.img}" alt="Today's progress photo">` : ""}
        <p class="pt-t">${esc(x.t)}</p><p class="pt-s">${esc(x.s)}</p>
        ${x.img ? "" : x.big || `<span class="pt-ic">${icon(x.ic, 44)}</span>`}
        ${x.ok ? check : ""}${x.extra || ""}</${tag}>`;
    };

    el.innerHTML = `
      <header class="home-top">
        <button class="round-glass" data-act="nofeel" aria-label="Lock in mode">${icon("bolt", 20)}</button>
        <h1 class="home-title">My Tracker</h1>
        <a href="#/you" class="avatar-link" aria-label="You">${avatar}</a>
      </header>
      <section class="hello glass">
        <h2 class="hello-h">Hi ${esc(s.name)}!</h2>
        <p class="hello-s">${esc(line)}</p>
      </section>
      <div class="date-row">
        <a class="round-dark" href="#/you/trophies" aria-label="Streak calendar">${icon("cal", 20)}</a>
        <span class="date-pill">${esc(longDate(today))}</span>
        <a class="round-glass" href="#/habits" aria-label="Today's habits">${icon("chevDown", 20)}</a>
      </div>

      <div class="sec-h"><h3>My plan</h3><a class="dark-pill" href="#/you">Open all</a></div>
      <section class="plan-grid">${tiles.map(tileHtml).join("")}</section>

      <div class="sec-h"><h3>Nutrition tracking</h3><a class="dark-pill" href="#/food">change</a></div>
      <section class="nutri card">
        <a class="nutri-photo ${meal ? "" : "empty"}" href="#/food">${meal ? `<img src="${meal}" alt="Last meal photo">` : icon("food", 34)}</a>
        <a class="nutri-plus" href="#/food?add=1" aria-label="Log food">${icon("plus", 26)}</a>
        <a class="nutri-ring" href="#/food" aria-label="${t.kcal} of ${s.calGoal} calories">${ring(t.kcal / s.calGoal, { size: 92, stroke: 6, inner: `<text x="46" y="46" text-anchor="middle" class="ring-t">${t.kcal.toLocaleString()}</text><text x="46" y="62" text-anchor="middle" class="ring-s">kcal</text>` })}</a>
      </section>

      <div class="sec-h"><h3>Today's habits</h3><a class="dark-pill" href="#/habits">${doneCount}/${habits.length}</a></div>
      <section class="habit-circles habits-mini">${habits.map((h) => `<a class="hc ${cmap[h.id]?.has(today) ? "on" : ""}" href="#/habits">
        <span class="hc-c">${esc(h.emoji)}</span><span class="hc-name">${esc(h.name)}</span></a>`).join("")}</section>

      <section class="duo">
        <a class="glass mini streak-tile" href="#/you/trophies">${icon("flame", 22)}<p class="mini-big">${streak}</p><p class="mini-s">day streak</p></a>
        <a class="glass mini xp-tile" href="#/you/trophies">${icon("bolt", 22)}<p class="mini-big">Lv ${lv.level}</p><p class="mini-s">${esc(lv.title)} · ${lv.span - lv.cur} XP to go</p><div class="xpbar"><i style="width:${Math.round(lv.pct * 100)}%"></i></div></a>
      </section>

      <a class="promo card" href="#/you/confidence">
        <div class="promo-txt"><p class="promo-h">${dailyDone ? "Challenge done today" : "Take today's challenge"}</p><p class="promo-s">${esc(challenge)}</p></div>
        <span class="bubble">${dailyDone ? "Nice!" : "Let's go!"}</span>
      </a>

      <a class="card row-card canvas-tile" href="#/you/canvas">
        <span class="rc-ic">${icon("book", 20)}</span>
        <div class="flex1"><p class="rc-t">${next ? esc(next.title) : "Canvas"}</p>
        <p class="rc-s">${next ? `${esc(next.course || "Next due")} · <b class="due-when">${esc(relDue(next.due))}</b>` : canvas ? "Nothing due. Enjoy it." : "Add your Canvas calendar feed"}</p></div>${icon("chevRight", 18, "rc-chev")}
      </a>
      <section class="duo">
        <a class="glass mini sting-tile" href="#/you/heart">${icon("heart", 22)}<p class="mini-big">${sting ? `${sting.v}<small>/10</small>` : "–"}</p><p class="mini-s">${sting ? "stings today" : "Sting check-in"}</p></a>
        <a class="glass mini pause-tile" href="#/you/pause">${icon("pause", 22)}<p class="mini-big sm">Pause</p><p class="mini-s">Want to text her?</p></a>
      </section>`;
  };
  await draw();

  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "water") {
      e.stopPropagation();
      const g = await addWater(todayStr(), 1);
      toast(`Water: ${g} glass${g === 1 ? "" : "es"}`);
      await checkBadges();
      draw();
    } else if (act === "water-open") {
      location.hash = "#/you/water";
    } else if (act === "photo") {
      const blob = await takeProgressPhoto();
      if (!blob) return;
      await saveProgressPhoto(blob);
      draw();
    } else if (act === "nofeel") {
      showLockIn("nofeel");
    }
  });
  el.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches(".plan-tile[role=button]")) { e.preventDefault(); e.target.click(); }
  });
}

/** Save today's progress photo (replaces an existing one) and tick the habit. */
export async function saveProgressPhoto(blob, date = todayStr()) {
  await db.put("photos", { id: date, date, blob, ts: Date.now() });
  await award(`photo|${date}`, 15, "Progress photo", date);
  await autoComplete("photo", date, true);
  await checkBadges();
  toast("Photo saved. Future you says thanks.", "good");
}
