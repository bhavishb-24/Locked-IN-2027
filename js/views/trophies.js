/* Streaks, XP level, streak calendar and trophy (badge) grid — orange flame screens. */
import { esc, todayStr, parseDay, sheet, fmtDay, toast } from "../util.js";
import * as db from "../db.js";
import { glowDays, streakOf, longestStreak, totalXp, levelInfo, BADGES, settings } from "../store.js";
import { subHeader } from "./ui.js";
import { icon } from "../icons.js";

export async function render(el) {
  const now = new Date();
  let ym = [now.getFullYear(), now.getMonth()];

  const draw = async () => {
    const glow = await glowDays();
    const streak = streakOf(glow), best = longestStreak(glow);
    const xp = await totalXp(), lv = levelInfo(xp);
    const unlocked = Object.fromEntries((await db.all("badges")).map((b) => [b.id, b]));
    const [y, m] = ym;
    const first = new Date(y, m, 1), daysIn = new Date(y, m + 1, 0).getDate();
    const lead = (first.getDay() + 6) % 7; // Monday-first
    const today = todayStr();
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push(`<span></span>`);
    for (let d = 1; d <= daysIn; d++) {
      const ds = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push(`<span class="cal-d ${glow.has(ds) ? "lit" : ""} ${ds === today ? "today" : ""} ${ds > today ? "future" : ""}">${d}</span>`);
    }
    el.innerHTML = subHeader("Streaks & trophies") + `
      <section class="card flame-hero">
        <div class="big-flame ${streak ? "lit" : ""}">${icon("flame", 56)}</div>
        <h2>${streak} day streak</h2>
        <p>${streak ? "Keep the streak alive. Show up tomorrow too." : "Complete 3 habits today to light your flame."}</p>
        <div class="fh-stats"><div><b>${best}</b><span>longest</span></div><div><b>${glow.size}</b><span>glow days</span></div><div><b>${Object.keys(unlocked).length}/${BADGES.length}</b><span>trophies</span></div></div>
        <button class="btn white block" data-act="share">Share my streak</button>
      </section>
      <section class="card"><div class="row between"><h3>Level ${lv.level} · ${esc(lv.title)}</h3><span class="muted small">${xp} XP</span></div>
        <div class="xpbar orange"><i style="width:${Math.round(lv.pct * 100)}%"></i></div><p class="muted small">${lv.span - lv.cur} XP to level ${lv.level + 1}. Every habit, set, meal, and mood check-in earns XP.</p></section>
      <section class="card cal-card">
        <div class="row between"><button class="icon-btn" data-act="pm" aria-label="Previous month">‹</button>
          <h3>${esc(first.toLocaleDateString(undefined, { month: "long", year: "numeric" }))}</h3>
          <button class="icon-btn" data-act="nm" aria-label="Next month">›</button></div>
        <div class="cal-grid head">${["M", "T", "W", "T", "F", "S", "S"].map((d) => `<span>${d}</span>`).join("")}</div>
        <div class="cal-grid">${cells.join("")}</div>
        <p class="muted small center">A glow day = at least 3 habits done.</p>
      </section>
      <h3 class="section-h">Trophies</h3>
      <section class="trophy-grid">${BADGES.map((b) => `<button class="trophy ${unlocked[b.id] ? "on" : ""}" data-b="${b.id}">
        <span class="t-e">${unlocked[b.id] ? b.e : icon("lock", 20)}</span><span class="t-n">${esc(b.name)}</span></button>`).join("")}</section>`;
    el.dataset.unlocked = JSON.stringify(Object.keys(unlocked));
  };

  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act],[data-b]");
    if (!b) return;
    if (b.dataset.b) {
      const badge = BADGES.find((x) => x.id === b.dataset.b);
      const u = await db.get("badges", badge.id);
      sheet(`<div class="celebrate"><div class="cele-flame ${u ? "" : "locked"}">${u ? badge.e : icon("lock", 40)}</div><h2>${esc(badge.name)}</h2>
        <p class="muted">${esc(badge.desc)}</p><p class="small">${u ? "Unlocked " + esc(fmtDay(todayStr(new Date(u.ts)), { month: "long", day: "numeric", year: "numeric" })) : "Locked. You'll get there."}</p>
        <button class="btn orange block" data-close>Close</button></div>`, { cls: "orange-sheet" });
      return;
    }
    const act = b.dataset.act;
    if (act === "pm") { ym = ym[1] === 0 ? [ym[0] - 1, 11] : [ym[0], ym[1] - 1]; draw(); }
    if (act === "nm") { ym = ym[1] === 11 ? [ym[0] + 1, 0] : [ym[0], ym[1] + 1]; draw(); }
    if (act === "share") {
      const glow = await glowDays();
      const text = `🔥 ${streakOf(glow)}-day glow streak on my Glow Up 2027. Locked in.`;
      try {
        if (navigator.share) await navigator.share({ text });
        else { await navigator.clipboard.writeText(text); toast("Copied to clipboard"); }
      } catch (err) { /* cancelled */ }
    }
  });
  await draw();
}
