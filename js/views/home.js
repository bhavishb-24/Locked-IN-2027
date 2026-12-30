/* Home: bento grid of today's tiles + daily motivation line. */
import { esc, todayStr, greeting, dayIndex, pick, blobUrl, relDue, fmtDay, toast } from "../util.js";
import { takeProgressPhoto } from "./camera.js";
import { MOTIVATION } from "../data/content.js";
import * as db from "../db.js";
import { settings, glowDays, streakOf, getWater, addWater, dayFood, totals, totalXp, levelInfo, listHabits, completionMap, award, autoComplete, checkBadges } from "../store.js";
import { ring } from "../charts.js";
import { showLockIn } from "./lock.js";

export async function render(el) {
  const draw = async () => {
    const s = settings();
    const today = todayStr();
    const [glow, water, food, photo, canvas, canvasDone, sting, xp, habits, cmap] = await Promise.all([
      glowDays(), getWater(today), dayFood(today), db.get("photos", today), db.kvGet("canvas", null),
      db.kvGet("canvasDone", []), db.get("stings", today), totalXp(), listHabits(), completionMap(),
    ]);
    const streak = streakOf(glow);
    const t = totals(food);
    const lv = levelInfo(xp);
    const doneCount = habits.filter((h) => cmap[h.id]?.has(today)).length;
    const next = (canvas?.events || []).filter((e) => e.due > Date.now() && !canvasDone.includes(e.uid)).sort((a, b) => a.due - b.due)[0];
    const kcalPct = t.kcal / s.calGoal;
    const line = pick(MOTIVATION, dayIndex());

    el.innerHTML = `
      <header class="home-top">
        <div><p class="muted small">${esc(fmtDay(today, { weekday: "long", month: "long", day: "numeric" }))}</p>
        <h1>${esc(greeting())}, ${esc(s.name)}</h1></div>
        <a class="lvl-chip" href="#/you/trophies" aria-label="Level ${lv.level}">
          ${ring(lv.pct, { size: 50, stroke: 5, colors: ["#FFD60A", "#FF9F0A"], inner: `<text x="25" y="30" text-anchor="middle" class="ring-t sm">${lv.level}</text>` })}
        </a>
      </header>
      <section class="motd card grad-purple"><p class="eyebrow">TODAY'S LINE</p><p class="motd-t">${esc(line)}</p></section>
      <section class="bento">
        <a class="tile tall grad-orange streak-tile" href="#/you/trophies">
          <p class="tile-l">Glow streak</p>
          <div class="flame ${streak ? "lit" : ""}">🔥</div>
          <div class="tile-big">${streak}</div><p class="tile-s">${streak === 1 ? "day" : "days"} · ${doneCount}/${habits.length} habits today</p>
        </a>
        <a class="tile cal-tile" href="#/food">
          <p class="tile-l">Calories</p>
          <div class="cal-ring">${ring(kcalPct, { size: 96, stroke: 10, colors: ["#FF9F0A", "#FF375F"], inner: `<text x="48" y="48" text-anchor="middle" class="ring-t">${t.kcal}</text><text x="48" y="64" text-anchor="middle" class="ring-s">of ${s.calGoal}</text>` })}</div>
          <p class="tile-s">${Math.round(t.p)} / ${s.protGoal} g protein</p>
        </a>
        <div class="tile water-tile grad-blue">
          <p class="tile-l">Water</p>
          <div class="row between"><div><span class="tile-big">${water}</span><span class="tile-s"> / ${s.waterGoal}</span></div>
          <button class="round-btn" data-act="water" aria-label="Add a glass">+1</button></div>
          <div class="water-dots">${Array.from({ length: s.waterGoal }, (_, i) => `<i class="${i < water ? "on" : ""}"></i>`).join("")}</div>
        </div>
        <button class="tile photo-tile ${photo ? "has" : ""}" data-act="photo" aria-label="Today's progress photo">
          ${photo ? `<img src="${blobUrl(photo.blob)}" alt="Today's photo"><span class="photo-badge">Today ✓</span>` : `<div class="cam">📸</div><p class="tile-l">Today's photo</p><p class="tile-s">Tap to take it</p>`}
        </button>
        <a class="tile sting-tile" href="#/you/heart">
          <p class="tile-l">How much it stings</p>
          ${sting ? `<div class="tile-big">${sting.v}<span class="tile-s">/10</span></div><div class="meter"><i style="width:${sting.v * 10}%"></i></div>` : `<div class="tile-big dim">–</div><p class="tile-s">Daily check-in</p>`}
        </a>
        <a class="tile span2 canvas-tile" href="#/you/canvas">
          <div class="row between"><p class="tile-l">Canvas · next due</p><span class="tile-s">${canvas?.syncedAt ? "synced " + esc(fmtDay(todayStr(new Date(canvas.syncedAt)))) : ""}</span></div>
          ${next ? `<p class="due-title">${esc(next.title)}</p><p class="tile-s">${esc(next.course || "")} · <b class="due-when">${esc(relDue(next.due))}</b></p>`
            : `<p class="tile-s">${canvas ? "Nothing due. Enjoy it." : "Add your Canvas calendar feed to see due dates."}</p>`}
        </a>
        <a class="tile span2 xp-tile" href="#/you/trophies">
          <div class="row between"><p class="tile-l">Level ${lv.level} · ${esc(lv.title)}</p><span class="tile-s">${xp} XP</span></div>
          <div class="xpbar"><i style="width:${Math.round(lv.pct * 100)}%"></i></div>
          <p class="tile-s">${lv.span - lv.cur} XP to level ${lv.level + 1}</p>
        </a>
        <a class="tile span2 habits-mini" href="#/habits">
          <p class="tile-l">Today's habits</p>
          <div class="chips">${habits.map((h) => `<span class="chip ${cmap[h.id]?.has(today) ? "on" : ""}" style="--c:${h.color}">${esc(h.emoji)} ${esc(h.name)}</span>`).join("")}</div>
        </a>
        <a class="tile pause-tile grad-pink" href="#/you/pause"><div class="tile-e">⏸️</div><p class="tile-l">Pause</p><p class="tile-s">Want to text her?</p></a>
        <button class="tile nofeel-tile" data-act="nofeel"><div class="tile-e">😮‍💨</div><p class="tile-l">I don't feel like it</p><p class="tile-s">Lock in mode</p></button>
      </section>`;
  };
  await draw();

  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "water") {
      const g = await addWater(todayStr(), 1);
      toast(`💧 ${g} glass${g === 1 ? "" : "es"}`);
      await checkBadges();
      draw();
    } else if (act === "photo") {
      const blob = await takeProgressPhoto();
      if (!blob) return;
      await saveProgressPhoto(blob);
      draw();
    } else if (act === "nofeel") {
      showLockIn("nofeel");
    }
  });
}

/** Save today's progress photo (replaces an existing one) and tick the habit. */
export async function saveProgressPhoto(blob, date = todayStr()) {
  await db.put("photos", { id: date, date, blob, ts: Date.now() });
  await award(`photo|${date}`, 15, "Progress photo", date);
  await autoComplete("photo", date, true);
  await checkBadges();
  toast("📸 Saved. Future you says thanks.", "good");
}
