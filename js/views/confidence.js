/* Confidence: weekly challenge, daily social challenge ladder (levels up), conversation starters deck. */
import { esc, todayStr, weekKey, dayIndex, pick, toast, confetti } from "../util.js";
import { WEEKLY_CHALLENGES, SOCIAL_LADDER, SOCIAL_PER_LEVEL, STARTERS } from "../data/content.js";
import * as db from "../db.js";
import { award, checkBadges, queueCelebration } from "../store.js";
import { subHeader } from "./ui.js";

export async function render(el) {
  let card = dayIndex() % STARTERS.length;
  let skip = 0;

  const draw = async () => {
    const today = todayStr(), wk = weekKey(today);
    const weekNum = Number(wk.split("W")[1]);
    const weekly = pick(WEEKLY_CHALLENGES, weekNum + Number(wk.slice(0, 4)));
    const weeklyDone = await db.get("social", `weekly|${wk}`);
    const soc = await db.kvGet("social", { level: 1, progress: 0 });
    const lvl = SOCIAL_LADDER[Math.min(soc.level, 5) - 1];
    const dailyDone = await db.get("social", `daily|${today}`);
    const daily = dailyDone ? dailyDone.text : pick(lvl.items, dayIndex() + skip);
    el.innerHTML = subHeader("Confidence") + `
      <section class="card glass weekly">
        <p class="eyebrow">THIS WEEK'S CHALLENGE</p><h2>${esc(weekly)}</h2>
        ${weeklyDone ? `<p class="done-t">✓ Done this week. Proud of you.</p>` : `<button class="btn white block" data-act="weekly">I did it (+50 XP)</button>`}
      </section>
      <section class="card ladder">
        <div class="row between"><div><p class="eyebrow">SOCIAL LADDER</p><h3>Level ${soc.level} · ${esc(lvl.name)}</h3></div>
          <span class="pill green">${soc.level >= 5 ? "Max level" : `${soc.progress}/${SOCIAL_PER_LEVEL} to level ${soc.level + 1}`}</span></div>
        <div class="ladder-steps">${SOCIAL_LADDER.map((l) => `<i class="${l.level <= soc.level ? "on" : ""}">${l.level}</i>`).join("")}</div>
        <div class="daily-ch promo-in"><div class="promo-txt"><p class="muted small">Take today's challenge</p><p class="daily-t">${esc(daily)}</p></div><span class="bubble">${dailyDone ? "Nice!" : "Let's go!"}</span></div>
        ${dailyDone ? `<p class="done-t green">✓ Done today. Small reps, big confidence.</p>`
          : `<div class="row gap"><button class="btn ghost flex1" data-act="swap">Different one</button><button class="btn green flex1" data-act="daily">Did it</button></div>`}
      </section>
      <section class="card"><div class="row between"><h3>Conversation starters</h3><span class="muted small">${card + 1}/${STARTERS.length}</span></div>
        <div class="deck" id="deck"><div class="deck-card back2"></div><div class="deck-card back1"></div>
          <div class="deck-card front" id="front"><span class="deck-q">“${esc(STARTERS[card])}”</span><span class="muted small">Swipe for the next one</span></div></div>
        <div class="row gap"><button class="btn ghost flex1" data-act="prev">‹ Back</button><button class="btn ghost flex1" data-act="shuffle">Shuffle</button><button class="btn ghost flex1" data-act="next">Next ›</button></div>
      </section>`;
    wireSwipe();
  };

  function wireSwipe() {
    const front = el.querySelector("#front");
    let x0 = null, dx = 0;
    front.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; front.style.transition = "none"; }, { passive: true });
    front.addEventListener("touchmove", (e) => {
      if (x0 == null) return;
      dx = e.touches[0].clientX - x0;
      front.style.transform = `translateX(${dx}px) rotate(${dx / 20}deg)`;
    }, { passive: true });
    front.addEventListener("touchend", () => {
      front.style.transition = "";
      if (Math.abs(dx) > 70) flip(dx < 0 ? 1 : -1, dx < 0 ? -1 : 1);
      else front.style.transform = "";
      x0 = null; dx = 0;
    });
  }
  function flip(step, dir = -1) {
    const front = el.querySelector("#front");
    front.style.transform = `translateX(${dir * 420}px) rotate(${dir * 18}deg)`;
    front.style.opacity = "0";
    setTimeout(() => { card = (card + step + STARTERS.length) % STARTERS.length; draw(); }, 220);
  }

  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act, today = todayStr();
    if (act === "next") flip(1, -1);
    else if (act === "prev") flip(-1, 1);
    else if (act === "shuffle") { card = Math.floor(Math.random() * STARTERS.length); draw(); }
    else if (act === "swap") { skip++; draw(); }
    else if (act === "weekly") {
      const wk = weekKey(today);
      await db.put("social", { id: `weekly|${wk}`, date: today, kind: "weekly" });
      await award(`weekly|${wk}`, 50, "Weekly challenge", today);
      await checkBadges(); confetti(); draw();
    } else if (act === "daily") {
      const soc = await db.kvGet("social", { level: 1, progress: 0 });
      const lvl = SOCIAL_LADDER[Math.min(soc.level, 5) - 1];
      const text = pick(lvl.items, dayIndex() + skip);
      await db.put("social", { id: `daily|${today}`, date: today, kind: "daily", level: soc.level, text });
      if (soc.level < 5) {
        soc.progress++;
        if (soc.progress >= SOCIAL_PER_LEVEL) {
          soc.level++; soc.progress = 0;
          queueCelebration({ emoji: "🗣️", title: `Social level ${soc.level}!`, text: `Unlocked: ${SOCIAL_LADDER[soc.level - 1].name}. The challenges get bolder. So are you.` });
        }
      }
      await db.kvSet("social", soc);
      await award(`social|${today}`, 20, "Social challenge", today);
      await checkBadges();
      toast("That took guts. +20 XP", "good");
      draw();
    }
  });
  await draw();
}
