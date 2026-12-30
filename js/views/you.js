/* "You" tab: menu of personal sections; dispatches to sub-screens. */
import { esc } from "../util.js";
import { settings, totalXp, levelInfo } from "../store.js";
import { tabHeader } from "./ui.js";
import * as journal from "./journal.js";
import * as photos from "./photos.js";
import * as body from "./body.js";
import * as heart from "./heart.js";
import * as confidence from "./confidence.js";
import * as canvas from "./canvas.js";
import * as goals from "./goals.js";
import * as trophies from "./trophies.js";
import * as wrapped from "./wrapped.js";
import * as settingsView from "./settings.js";

const SUBS = {
  journal: journal.render, photos: photos.render, weight: body.renderWeight, water: body.renderWater,
  heart: heart.renderStings, pause: heart.renderPause, confidence: confidence.render, canvas: canvas.render,
  goals: goals.renderGoals, wins: goals.renderWins, letter: goals.renderLetter, trophies: trophies.render,
  wrapped: wrapped.render, settings: settingsView.render,
};

const MENU = [
  { id: "journal", e: "📓", t: "Journal", s: "Prompts, moods, entries", c: "#BF5AF2" },
  { id: "photos", e: "📸", t: "Progress photos", s: "Grid, compare, collage", c: "#FF9F0A" },
  { id: "trophies", e: "🏆", t: "Streaks & trophies", s: "XP, level, badges", c: "#FF6B35" },
  { id: "heart", e: "💜", t: "How much it stings", s: "Daily meter + trend", c: "#FF375F" },
  { id: "pause", e: "⏸️", t: "Pause", s: "Before you text her", c: "#FF6B9D" },
  { id: "confidence", e: "🗣️", t: "Confidence", s: "Challenges + starters", c: "#30D158" },
  { id: "canvas", e: "📚", t: "Canvas & study", s: "Due dates, focus timer", c: "#0A84FF" },
  { id: "weight", e: "⚖️", t: "Weight", s: "Log + chart", c: "#64D2FF" },
  { id: "water", e: "💧", t: "Water", s: "History + reminders", c: "#5AC8FA" },
  { id: "goals", e: "🎯", t: "2027 goals", s: "Board + milestones", c: "#FFD60A" },
  { id: "wins", e: "🏅", t: "Wins wall", s: "Big and small", c: "#FF9F0A" },
  { id: "letter", e: "💌", t: "Letter to future you", s: "Opens Dec 31, 2027", c: "#FF6B9D" },
  { id: "wrapped", e: "🎁", t: "2027 Wrapped", s: "Your year in review", c: "#7D7AFF" },
  { id: "settings", e: "⚙️", t: "Settings", s: "Goals, PIN, backup", c: "#8E8E93" },
];

export async function render(el, route) {
  if (route.sub && SUBS[route.sub]) return SUBS[route.sub](el, route);
  const s = settings();
  const xp = await totalXp();
  const lv = levelInfo(xp);
  el.innerHTML = tabHeader("You") + `
    <a class="card profile-card grad-orange" href="#/you/trophies">
      <div class="avatar">${esc((s.name || "B")[0].toUpperCase())}</div>
      <div class="flex1"><h2>${esc(s.name)}</h2><p>Level ${lv.level} · ${esc(lv.title)} · ${xp} XP</p>
      <div class="xpbar light"><i style="width:${Math.round(lv.pct * 100)}%"></i></div></div></a>
    ${s.why ? `<div class="card why-card"><p class="eyebrow">YOUR WHY</p><p>“${esc(s.why)}”</p></div>` : ""}
    <section class="menu-grid">${MENU.map((m) => `<a class="menu-tile" href="#/you/${m.id}" style="--c:${m.c}">
      <span class="menu-e">${m.e}</span><span class="menu-t">${esc(m.t)}</span><span class="menu-s">${esc(m.s)}</span></a>`).join("")}</section>`;
}
