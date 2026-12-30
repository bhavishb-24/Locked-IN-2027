/* Domain logic shared by all screens: settings, habits & streaks, XP & levels,
   badges, nutrition math and the aggregate stats used by badges and Wrapped. */
import * as db from "./db.js";
import { DEFAULT_HABITS } from "./data/content.js";
import { todayStr, addDays, sum, toast, sheet, confetti, esc, uid, daysBetween, round1 } from "./util.js";

/* ================= Settings ================= */
export const DEFAULT_SETTINGS = {
  onboarded: false,
  name: "Bhavish",
  weightStart: null,     // lb
  goalWeight: null,      // lb
  calGoal: 2900,
  protGoal: 110,
  waterGoal: 10,
  why: "",
  units: "lb",
  canvasUrl: "",
  proxyUrl: "",
  studyGoal: 30,         // minutes per day for the Study habit
  restSecs: 90,
  trainingDays: [1, 3, 5], // Mon/Wed/Fri
  showEggs: false,
  startDate: null,
  pinHash: null,
  mirrorFront: true,     // save front-camera progress photos mirrored (Snapchat style)
  camGlow: false,        // last Glow filter choice on the camera screen
  camTimer: false,       // last 3-second timer choice
};
let S = { ...DEFAULT_SETTINGS };
export const settings = () => S;
export async function loadSettings() {
  S = { ...DEFAULT_SETTINGS, ...(await db.kvGet("settings", {})) };
  return S;
}
export async function saveSettings(patch) {
  S = { ...S, ...patch };
  await db.kvSet("settings", S);
  return S;
}

/* Units: everything is stored in lb; displayed in the chosen unit. */
export const toDisp = (lb) => (lb == null ? null : S.units === "kg" ? round1(lb * 0.45359237) : round1(lb));
export const fromDisp = (v) => (S.units === "kg" ? v / 0.45359237 : v);
export const unitLabel = () => S.units;

/* ================= Habits ================= */
export async function ensureDefaultHabits() {
  const existing = await db.all("habits");
  if (!existing.length) {
    await db.putMany("habits", DEFAULT_HABITS.map((h, i) => ({ ...h, order: i })));
    return;
  }
  // v1.1: the long-form Journal became a daily Mood check-in. Rename the habit only if
  // it still has its original name (a habit the user renamed is left alone).
  const j = existing.find((h) => h.auto === "journal" && h.name === "Journal");
  if (j) await db.put("habits", { ...j, name: "Mood check-in", emoji: j.emoji === "📓" ? "🙂" : j.emoji });
  // v1.1 redesign: move habit colors from the old neon palette to the warm one.
  const remap = { "#FF6B6B": "#E8634A", "#FF9F0A": "#F7901E", "#FFD60A": "#F2C14E", "#30D158": "#5FB98A", "#5AC8FA": "#7CC4E8", "#0A84FF": "#7CC4E8",
    "#7D7AFF": "#8A8494", "#BF5AF2": "#F2C14E", "#FF375F": "#E8634A", "#64D2FF": "#7CC4E8", "#A2845E": "#D9A066", "#E5E5EA": "#B3B0BA" };
  const fix = (await db.all("habits")).filter((h) => remap[(h.color || "").toUpperCase()]);
  if (fix.length) await db.putMany("habits", fix.map((h) => ({ ...h, color: remap[h.color.toUpperCase()] })));
}
export async function listHabits() {
  return (await db.all("habits")).sort((a, b) => a.order - b.order);
}
/** Map habitId -> Set(dates) of completions. */
export async function completionMap() {
  const map = {};
  for (const c of await db.all("completions")) (map[c.habitId] ||= new Set()).add(c.date);
  return map;
}
export async function isDone(habitId, date = todayStr()) {
  return !!(await db.get("completions", `${habitId}|${date}`));
}
/** Mark a habit done/undone for a date. auto=true when another feature triggered it. */
export async function setDone(habitId, date, done, { auto = false, silent = false } = {}) {
  const id = `${habitId}|${date}`;
  if (done) {
    if (await db.get("completions", id)) return;
    await db.put("completions", { id, habitId, date, auto });
    await award(`habit|${habitId}|${date}`, 10, "Habit complete", date, silent);
  } else {
    await db.del("completions", id);
    await revoke(`habit|${habitId}|${date}`);
  }
  if (!silent) await checkBadges();
}
/** Called by features (water, protein, photo, mood check-in, gym, study) to tick linked habits. */
export async function autoComplete(kind, date, done) {
  const h = (await db.all("habits")).find((x) => x.auto === kind);
  if (!h) return;
  const existing = await db.get("completions", `${h.id}|${date}`);
  if (done && !existing) {
    await setDone(h.id, date, true, { auto: true });
    toast(`${h.emoji} ${h.name} done`, "good");
  } else if (!done && existing && existing.auto) {
    await setDone(h.id, date, false);
  }
}

/** Current streak: consecutive days ending today (or yesterday if today isn't done yet). */
export function streakOf(set, today = todayStr()) {
  if (!set || !set.size) return 0;
  let d = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
export function longestStreak(set) {
  if (!set || !set.size) return 0;
  const days = [...set].sort();
  let best = 1, run = 1;
  for (let i = 1; i < days.length; i++) {
    run = daysBetween(days[i - 1], days[i]) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}
/** "Glow days": days with at least 3 habits done (or all of them if fewer than 3 habits). */
export async function glowDays() {
  const habits = await db.all("habits");
  const need = Math.max(1, Math.min(3, habits.length));
  const per = {};
  for (const c of await db.all("completions")) per[c.date] = (per[c.date] || 0) + 1;
  return new Set(Object.keys(per).filter((d) => per[d] >= need));
}

/* ================= XP & levels ================= */
let xpCache = null;
export async function totalXp() {
  if (xpCache == null) xpCache = sum(await db.all("xplog"), (x) => x.amt);
  return xpCache;
}
/** XP needed to reach level L (cumulative). L1 = 0, L2 = 100, L3 = 300, L4 = 600 ... */
export const xpForLevel = (L) => 50 * (L - 1) * L;
const TITLES = ["Rookie", "Starter", "Grinder", "Consistent", "Locked In", "Built Different", "Machine", "Unshakeable", "Elite", "Legend"];
export function levelInfo(xp) {
  let L = 1;
  while (xp >= xpForLevel(L + 1)) L++;
  const cur = xp - xpForLevel(L), span = xpForLevel(L + 1) - xpForLevel(L);
  return { level: L, cur, span, pct: cur / span, title: TITLES[Math.min(TITLES.length - 1, Math.floor(L / 2))] };
}
/** Award XP once per key. Returns true when newly awarded. */
export async function award(key, amt, reason, date = todayStr(), silent = false) {
  if (await db.get("xplog", key)) return false;
  const before = levelInfo(await totalXp()).level;
  await db.put("xplog", { id: key, date, amt, reason, ts: Date.now() });
  xpCache = (xpCache || 0) + amt;
  if (!silent) toast(`+${amt} XP · ${reason}`, "xp");
  const after = levelInfo(xpCache).level;
  if (after > before) queueCelebration({ emoji: "⚡", title: `Level ${after}!`, text: `Rank: ${levelInfo(xpCache).title}. Keep stacking days.` });
  return true;
}
export async function revoke(key) {
  const r = await db.get("xplog", key);
  if (!r) return;
  await db.del("xplog", key);
  xpCache = (xpCache || 0) - r.amt;
}
export function resetCaches() { xpCache = null; }

/* ================= Celebration modal queue ================= */
const queue = [];
let showing = false;
export function queueCelebration(item) {
  queue.push(item);
  if (!showing) nextCelebration();
}
function nextCelebration() {
  const it = queue.shift();
  if (!it) { showing = false; return; }
  showing = true;
  confetti();
  sheet(`<div class="celebrate">
      <div class="cele-flame">${esc(it.emoji)}</div>
      <h2>${esc(it.title)}</h2><p class="muted">${esc(it.text)}</p>
      <button class="btn orange block" data-close>Let's go</button></div>`,
    { cls: "orange-sheet", onClose: () => setTimeout(nextCelebration, 300) });
}

/* ================= Nutrition ================= */
/** Units available for a food. */
export function unitsFor(food) {
  const u = [{ id: "serving", label: food.s || "serving" }, { id: "g", label: "grams" }];
  if (food.pc) u.push({ id: "piece", label: "piece" });
  if (food.cup) u.push({ id: "cup", label: "cup" });
  if (food.tb) u.push({ id: "tbsp", label: "tbsp" });
  return u;
}
export function gramsFor(food, qty, unit) {
  const per = { serving: food.sg, g: 1, piece: food.pc, cup: food.cup, tbsp: food.tb }[unit] || food.sg;
  return qty * per;
}
export function calcFood(food, qty, unit) {
  const g = gramsFor(food, qty, unit), m = g / 100;
  return { grams: Math.round(g), kcal: Math.round(food.k * m), p: round1(food.p * m), c: round1(food.c * m), f: round1(food.f * m) };
}
export function macroGoals() {
  const fat = Math.round((S.calGoal * 0.27) / 9);
  const carbs = Math.max(0, Math.round((S.calGoal - S.protGoal * 4 - fat * 9) / 4));
  return { kcal: S.calGoal, p: S.protGoal, c: carbs, f: fat };
}
export async function dayFood(date) { return db.byDate("food", date); }
export function totals(entries) {
  return { kcal: sum(entries, (e) => e.kcal), p: round1(sum(entries, (e) => e.p)), c: round1(sum(entries, (e) => e.c)), f: round1(sum(entries, (e) => e.f)) };
}
export async function checkProtein(date) {
  const t = totals(await dayFood(date));
  await autoComplete("protein", date, t.p >= S.protGoal);
}

/* ================= Water ================= */
export async function getWater(date) { return (await db.get("water", date))?.glasses || 0; }
export async function addWater(date, delta) {
  const g = Math.max(0, (await getWater(date)) + delta);
  await db.put("water", { id: date, date, glasses: g });
  if (delta > 0) await award(`water|${date}|${g}`, 1, "Water", date, true);
  else await revoke(`water|${date}|${g + 1}`);
  await autoComplete("water", date, g >= S.waterGoal);
  return g;
}

/* ================= Mood check-in =================
   Lives in the "journal" store so old data and backups stay compatible.
   Check-in records: {id: "mood|YYYY-MM-DD", kind: "mood", date, ts, mood (1-5), note}.
   Older long-form entries ({id, date, ts, prompt, text, mood}) are kept untouched;
   their mood still counts for that day when there is no check-in record. */
export const MOOD_NOTE_MAX = 120;
export const moodId = (date) => `mood|${date}`;
/** Map date -> {mood, note, ts, legacy} from all rows of the journal store. */
export function moodDays(rows) {
  const out = {};
  for (const r of rows) {
    if (r.kind !== "mood" || !r.mood) continue;
    out[r.date] = { mood: r.mood, note: r.note || "", ts: r.ts, legacy: false };
  }
  for (const r of [...rows].filter((x) => x.kind !== "mood").sort((a, b) => a.ts - b.ts)) {
    if (out[r.date] && !out[r.date].legacy) continue;
    // a day with an old journal entry counts as checked in; its latest mood wins
    out[r.date] = { mood: r.mood || out[r.date]?.mood || null, note: "", ts: r.ts, legacy: true };
  }
  return out;
}
export async function allMoodDays() { return moodDays(await db.all("journal")); }
/** Save (or change) the mood for a date. Keeps an existing note unless one is passed. */
export async function setMood(date, mood, note) {
  const prev = await db.get("journal", moodId(date));
  const rec = { id: moodId(date), kind: "mood", date, ts: Date.now(), mood, note: (note ?? prev?.note ?? "").slice(0, MOOD_NOTE_MAX) };
  await db.put("journal", rec);
  await award(`journal|${date}`, 20, "Mood check-in", date); // same key as the old journal XP: once per day
  await autoComplete("journal", date, true);
  await checkBadges();
  return rec;
}
export async function setMoodNote(date, note) {
  const prev = await db.get("journal", moodId(date));
  if (!prev) return null;
  const rec = { ...prev, note: String(note || "").trim().slice(0, MOOD_NOTE_MAX) };
  await db.put("journal", rec);
  return rec;
}

/* ================= Study ================= */
export async function studyMinutes(date) { return sum(await db.byDate("study", date), (s) => s.minutes); }
export async function logStudy(minutes, uidLink = null, date = todayStr()) {
  if (minutes < 1) return;
  const id = uid();
  await db.put("study", { id, date, minutes: Math.round(minutes), uid: uidLink, ts: Date.now() });
  await award(`study|${id}`, Math.max(2, Math.round(minutes / 25) * 15), "Study session", date);
  await autoComplete("study", date, (await studyMinutes(date)) >= S.studyGoal);
  await checkBadges();
}

/* ================= Aggregate stats ================= */
const inRange = (d, from, to) => (!from || d >= from) && (!to || d <= to);
/** Epley estimated 1RM; bodyweight lifts compare reps instead. */
export const e1rm = (w, r) => (w > 0 ? w * (1 + r / 30) : r);

export async function computeStats({ from = null, to = null } = {}) {
  const f = (arr) => arr.filter((x) => inRange(x.date, from, to));
  const [workouts, stretches, photoKeys, journal, food, water, weight, stings, study, goals, wins, social, badges, habits, completions] = await Promise.all([
    db.all("workouts"), db.all("stretches"), db.keys("photos"), db.all("journal"), db.all("food"), db.all("water"),
    db.all("weight"), db.all("stings"), db.all("study"), db.all("goals"), db.all("wins"), db.all("social"),
    db.all("badges"), db.all("habits"), db.all("completions"),
  ]);
  const W = f(workouts).sort((a, b) => a.date.localeCompare(b.date));
  const comps = f(completions);
  const byHabit = {};
  for (const c of comps) (byHabit[c.habitId] ||= new Set()).add(c.date);
  const autoSet = (kind) => byHabit[(habits.find((h) => h.auto === kind) || {}).id] || new Set();
  const need = Math.max(1, Math.min(3, habits.length));
  const perDay = {};
  for (const c of comps) perDay[c.date] = (perDay[c.date] || 0) + 1;
  const glow = new Set(Object.keys(perDay).filter((d) => perDay[d] >= need));
  const perfectDays = Object.values(perDay).filter((n) => habits.length && n >= habits.length).length;

  const foodF = f(food);
  const foodByDay = {};
  for (const e of foodF) (foodByDay[e.date] ||= []).push(e);
  const foodDays = Object.keys(foodByDay);
  const dayTotals = foodDays.map((d) => totals(foodByDay[d]));

  const md = moodDays(journal);
  const moodDates = Object.keys(md).filter((d) => inRange(d, from, to));
  const moodCounts = {};
  for (const d of moodDates) { const m = md[d].mood; if (m) moodCounts[m] = (moodCounts[m] || 0) + 1; }
  // most common mood; ties go to the better mood
  const topMood = Object.entries(moodCounts).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];

  const wt = f(weight).sort((a, b) => a.date.localeCompare(b.date));
  const st = f(stings).sort((a, b) => a.date.localeCompare(b.date));
  const firstSt = st.slice(0, 7), lastSt = st.slice(-7);

  const socialF = f(social);
  const soc = await db.kvGet("social", { level: 1, progress: 0 });
  const xp = await totalXp();
  const photoDates = photoKeys.filter((d) => inRange(d, from, to)).sort();
  // longest run of days with stings <= 2
  let lowRun = 0, bestLow = 0, prevDay = null;
  for (const s of st) {
    if (s.v <= 2 && prevDay && daysBetween(prevDay, s.date) === 1 && lowRun) lowRun++;
    else lowRun = s.v <= 2 ? 1 : 0;
    bestLow = Math.max(bestLow, lowRun); prevDay = s.date;
  }

  return {
    workouts: W.length,
    totalVolume: Math.round(sum(W, (w) => w.volume || 0)),
    prs: sum(W, (w) => w.prs || 0),
    stretches: f(stretches).length,
    photos: photoDates.length, photoDates,
    currentStreak: streakOf(glow), longestStreak: longestStreak(glow), glowDays: glow.size, perfectDays,
    proteinStreak: longestStreak(autoSet("protein")), waterStreak: longestStreak(autoSet("water")),
    gymStreak: streakOf(autoSet("gym")),
    moodDays: moodDates.length, moodStreak: longestStreak(new Set(moodDates)), topMood: topMood ? Number(topMood[0]) : null,
    foodDays: foodDays.length, foodEntries: foodF.length,
    avgKcal: dayTotals.length ? Math.round(sum(dayTotals, (t) => t.kcal) / dayTotals.length) : 0,
    avgProtein: dayTotals.length ? Math.round(sum(dayTotals, (t) => t.p) / dayTotals.length) : 0,
    waterGlasses: sum(f(water), (w) => w.glasses), waterDays: f(water).filter((w) => w.glasses > 0).length,
    weightFirst: wt[0]?.lb ?? null, weightLast: wt[wt.length - 1]?.lb ?? null,
    weightChange: wt.length > 1 ? round1(wt[wt.length - 1].lb - wt[0].lb) : 0,
    weightGain: wt.length && S.weightStart ? round1(wt[wt.length - 1].lb - S.weightStart) : 0,
    weightGoalReached: !!(S.goalWeight && wt.length && wt[wt.length - 1].lb >= S.goalWeight),
    stingsFirst: firstSt.length ? round1(sum(firstSt, (s) => s.v) / firstSt.length) : null,
    stingsLast: lastSt.length ? round1(sum(lastSt, (s) => s.v) / lastSt.length) : null,
    stingsCount: st.length, stingsLowRun: bestLow,
    pauses: (await db.kvGet("pauseCount", 0)) || 0,
    unsent: (await db.all("unsent")).length,
    socialLevel: soc.level, socialDone: socialF.filter((s) => s.kind === "daily").length,
    weeklyDone: socialF.filter((s) => s.kind === "weekly").length,
    studyMinutes: sum(f(study), (s) => s.minutes),
    goalsDone: goals.filter((g) => g.done).length, goals: goals.length,
    wins: f(wins).length,
    letterSealed: !!(await db.kvGet("letter", null))?.sealedAt,
    xp, level: levelInfo(xp).level, badges: badges.length,
  };
}

/* ================= Badges ================= */
export const BADGES = [
  { id: "start", e: "🚀", name: "Day One", desc: "Set up Glow Up 2027", t: () => S.onboarded },
  { id: "w1", e: "🏋️", name: "First Rep", desc: "Finish your first workout", t: (s) => s.workouts >= 1 },
  { id: "w10", e: "💪", name: "Ten Down", desc: "Finish 10 workouts", t: (s) => s.workouts >= 10 },
  { id: "w50", e: "🦾", name: "Iron Habit", desc: "Finish 50 workouts", t: (s) => s.workouts >= 50 },
  { id: "w100", e: "🏛️", name: "Centurion", desc: "Finish 100 workouts", t: (s) => s.workouts >= 100 },
  { id: "pr1", e: "🏆", name: "New Best", desc: "Hit your first PR", t: (s) => s.prs >= 1 },
  { id: "pr10", e: "👑", name: "PR Machine", desc: "Hit 10 PRs", t: (s) => s.prs >= 10 },
  { id: "vol", e: "🧱", name: "10K Club", desc: "Lift 10,000 lb total volume", t: (s) => s.totalVolume >= 10000 },
  { id: "s3", e: "🔥", name: "Warming Up", desc: "3-day glow streak", t: (s) => s.longestStreak >= 3 },
  { id: "s7", e: "🔥", name: "One Week Strong", desc: "7-day glow streak", t: (s) => s.longestStreak >= 7 },
  { id: "s30", e: "☄️", name: "Monthly Monster", desc: "30-day glow streak", t: (s) => s.longestStreak >= 30 },
  { id: "s100", e: "🌋", name: "Triple Digits", desc: "100-day glow streak", t: (s) => s.longestStreak >= 100 },
  { id: "perfect", e: "💯", name: "Perfect Day", desc: "Complete every habit in one day", t: (s) => s.perfectDays >= 1 },
  { id: "ph1", e: "📸", name: "Day One Photo", desc: "Take your first progress photo", t: (s) => s.photos >= 1 },
  { id: "ph30", e: "🖼️", name: "30 Frames", desc: "Take 30 progress photos", t: (s) => s.photos >= 30 },
  { id: "ph100", e: "🎞️", name: "Timelapse Ready", desc: "Take 100 progress photos", t: (s) => s.photos >= 100 },
  { id: "prot7", e: "🥛", name: "Protein Pro", desc: "Hit your protein goal 7 days in a row", t: (s) => s.proteinStreak >= 7 },
  { id: "wat7", e: "💧", name: "Hydrated", desc: "Hit your water goal 7 days in a row", t: (s) => s.waterStreak >= 7 },
  { id: "food7", e: "🍛", name: "Food Logger", desc: "Log food on 7 different days", t: (s) => s.foodDays >= 7 },
  { id: "j1", e: "🙂", name: "Checked In", desc: "Log your first daily mood", t: (s) => s.moodDays >= 1 },
  { id: "j30", e: "🌈", name: "Know Yourself", desc: "Check in your mood on 30 days", t: (s) => s.moodDays >= 30 },
  { id: "light", e: "🌤️", name: "Lighter Days", desc: "Stings at 2 or less, 7 days straight", t: (s) => s.stingsLowRun >= 7 },
  { id: "pause", e: "🧘", name: "Self-Respect", desc: "Use the Pause button instead of texting", t: (s) => s.pauses >= 1 || s.unsent >= 1 },
  { id: "soc3", e: "🗣️", name: "Social Level 3", desc: "Reach level 3 on the social ladder", t: (s) => s.socialLevel >= 3 },
  { id: "soc5", e: "🎉", name: "The Host", desc: "Reach level 5 on the social ladder", t: (s) => s.socialLevel >= 5 },
  { id: "weekly", e: "🎯", name: "Challenge Accepted", desc: "Finish a weekly confidence challenge", t: (s) => s.weeklyDone >= 1 },
  { id: "study10", e: "📚", name: "Scholar", desc: "Log 10 hours of focused study", t: (s) => s.studyMinutes >= 600 },
  { id: "goal1", e: "🥇", name: "Goal Getter", desc: "Complete a 2027 goal", t: (s) => s.goalsDone >= 1 },
  { id: "wins5", e: "🏅", name: "Winning", desc: "Add 5 wins to your wall", t: (s) => s.wins >= 5 },
  { id: "letter", e: "💌", name: "Time Capsule", desc: "Seal your letter to future you", t: (s) => s.letterSealed },
  { id: "stretch5", e: "🤸", name: "Bendy", desc: "Finish 5 rest-day stretch routines", t: (s) => s.stretches >= 5 },
  { id: "gain5", e: "📈", name: "Bulking Up", desc: "Gain 5 lb from your start weight", t: (s) => s.weightGain >= 5 },
  { id: "goalw", e: "🎖️", name: "Goal Weight", desc: "Reach your goal weight", t: (s) => s.weightGoalReached },
  { id: "lvl10", e: "⚡", name: "Level 10", desc: "Reach level 10", t: (s) => s.level >= 10 },
];

let checking = false;
export async function checkBadges() {
  if (checking) return;
  checking = true;
  try {
    const have = new Set(await db.keys("badges"));
    const todo = BADGES.filter((b) => !have.has(b.id));
    if (!todo.length) return;
    const s = await computeStats();
    for (const b of todo) {
      if (b.t(s)) {
        await db.put("badges", { id: b.id, ts: Date.now() });
        await award(`badge|${b.id}`, 25, "Badge unlocked", todayStr(), true);
        queueCelebration({ emoji: b.e, title: `Badge unlocked: ${b.name}`, text: b.desc });
      }
    }
  } finally {
    checking = false;
  }
}
