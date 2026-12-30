/* "You" tab: menu of personal sections; dispatches to sub-screens. */
import { esc } from "../util.js";
import { settings, totalXp, levelInfo } from "../store.js";
import { tabHeader } from "./ui.js";
import { icon } from "../icons.js";
import { avatarHtml } from "./home.js";
import * as mood from "./mood.js";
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
  mood: mood.render, journal: mood.render, photos: photos.render, weight: body.renderWeight, water: body.renderWater,
  heart: heart.renderStings, pause: heart.renderPause, confidence: confidence.render, canvas: canvas.render,
  goals: goals.renderGoals, wins: goals.renderWins, letter: goals.renderLetter, trophies: trophies.render,
  wrapped: wrapped.render, settings: settingsView.render,
};

const MENU = [
  { id: "mood", ic: "mood", t: "Mood", s: "Daily check-in + graph" },
  { id: "photos", ic: "photos", t: "Progress photos", s: "Grid, compare, collage" },
  { id: "trophies", ic: "trophy", t: "Streaks & trophies", s: "XP, level, badges" },
  { id: "heart", ic: "heart", t: "How much it stings", s: "Daily meter + trend" },
  { id: "pause", ic: "pause", t: "Pause", s: "Before you text her" },
  { id: "confidence", ic: "chat", t: "Confidence", s: "Challenges + starters" },
  { id: "canvas", ic: "book", t: "Canvas & study", s: "Due dates, focus timer" },
  { id: "weight", ic: "scale", t: "Weight", s: "Log + chart" },
  { id: "water", ic: "water", t: "Water", s: "History + reminders" },
  { id: "goals", ic: "target", t: "2027 goals", s: "Board + milestones" },
  { id: "wins", ic: "medal", t: "Wins wall", s: "Big and small" },
  { id: "letter", ic: "mail", t: "Letter to future you", s: "Opens Dec 31, 2027" },
  { id: "wrapped", ic: "gift", t: "2027 Wrapped", s: "Your year in review" },
  { id: "settings", ic: "gear", t: "Settings", s: "Goals, PIN, backup" },
];

export async function render(el, route) {
  if (route.sub && SUBS[route.sub]) return SUBS[route.sub](el, route);
  const s = settings();
  const xp = await totalXp();
  const lv = levelInfo(xp);
  const av = await avatarHtml("avatar");
  el.innerHTML = tabHeader("You", "", "Everything that's yours") + `
    <a class="card profile-card glass" href="#/you/trophies">
      ${av}
      <div class="flex1"><h2>${esc(s.name)}</h2><p>Level ${lv.level} · ${esc(lv.title)} · ${xp} XP</p>
      <div class="xpbar"><i style="width:${Math.round(lv.pct * 100)}%"></i></div></div></a>
    ${s.why ? `<div class="card why-card"><p class="eyebrow">Your why</p><p>“${esc(s.why)}”</p></div>` : ""}
    <section class="menu-grid">${MENU.map((m) => `<a class="menu-tile" href="#/you/${m.id}">
      <span class="menu-e">${icon(m.ic, 22)}</span><span class="menu-t">${esc(m.t)}</span><span class="menu-s">${esc(m.s)}</span></a>`).join("")}</section>`;
}
