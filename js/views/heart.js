/* "How much it stings" meter + Pause button (10-minute calm timer + Unsent vault). */
import { esc, todayStr, addDays, fmtDay, fmtTime, toast, confirmDialog, uid, dayIndex, pick, fmtClock, vibrate, beep, unlockAudio, confetti, round1 } from "../util.js";
import { STING_COPY, PAUSE_RULES } from "../data/content.js";
import * as db from "../db.js";
import { settings, award, checkBadges } from "../store.js";
import { lineChart, movingAvg } from "../charts.js";
import { subHeader } from "./ui.js";

function stingCopy(v) {
  const i = dayIndex();
  return v >= 7 ? pick(STING_COPY.high, i) : v >= 4 ? pick(STING_COPY.mid, i) : pick(STING_COPY.low, i);
}

export async function renderStings(el) {
  const draw = async () => {
    const today = todayStr();
    const all = (await db.all("stings")).sort((a, b) => a.date.localeCompare(b.date));
    const cur = all.find((x) => x.date === today);
    const v = cur ? cur.v : 5;
    const recent = all.slice(-7), prev = all.slice(-14, -7);
    const avg = (a) => a.reduce((s, x) => s + x.v, 0) / (a.length || 1);
    let trend = "";
    if (recent.length >= 3 && prev.length >= 3) {
      const d = avg(recent) - avg(prev);
      trend = d < -0.4 ? STING_COPY.falling : d > 0.4 ? STING_COPY.rising : STING_COPY.flat;
    }
    const series = all.slice(-60);
    const ma = movingAvg(series.map((x) => x.v), 7);
    el.innerHTML = subHeader("How much it stings") + `
      <section class="card sting-card grad-pink">
        <p class="eyebrow">TODAY'S CHECK-IN</p>
        <div class="sting-big"><span id="sv">${v}</span><small>/10</small></div>
        <input type="range" min="0" max="10" step="1" value="${v}" id="sr" class="sting-range" aria-label="How much it stings, 0 to 10">
        <div class="row between small muted-light"><span>0 · barely</span><span>10 · a lot</span></div>
        <p class="sting-copy" id="sc">${esc(stingCopy(v))}</p>
        <button class="btn white block" data-act="save">${cur ? "Update check-in" : "Save check-in"}</button>
      </section>
      <section class="card"><div class="row between"><h3>Trend</h3><span class="muted small">7-day average</span></div>
        ${series.length >= 2 ? lineChart(series.map((x, i) => ({ x: fmtDay(x.date, { month: "numeric", day: "numeric" }), y: round1(ma[i]) })), { min: 0, max: 10, color: "#FF6B9D" }) : `<p class="muted small">Check in a few days and you'll see it fade.</p>`}
        ${trend ? `<p class="trend-copy">${esc(trend)}</p>` : ""}
      </section>
      <a class="card link-card" href="#/you/pause"><span class="menu-e">⏸️</span><div class="flex1"><b>Feel like texting her?</b><p class="muted small">Hit Pause first. 10 minutes, then decide.</p></div><span class="chev">›</span></a>`;
    const r = el.querySelector("#sr");
    r.addEventListener("input", () => {
      el.querySelector("#sv").textContent = r.value;
      el.querySelector("#sc").textContent = stingCopy(Number(r.value));
    });
  };
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act=save]");
    if (!b) return;
    const date = todayStr();
    await db.put("stings", { id: date, date, v: Number(el.querySelector("#sr").value) });
    await award(`stings|${date}`, 5, "Check-in", date);
    await checkBadges();
    toast("Checked in. Honest is strong.", "good");
    draw();
  });
  await draw();
}

const PAUSE_KEY = "glowup.pauseEnd";
const PAUSE_MS = 10 * 60 * 1000;

export async function renderPause(el) {
  let timer = null;
  const draw = async () => {
    const s = settings();
    const unsent = (await db.all("unsent")).sort((a, b) => b.ts - a.ts);
    const endAt = Number(localStorage.getItem(PAUSE_KEY)) || 0;
    const running = endAt > Date.now();
    el.innerHTML = subHeader("Pause") + `
      <section class="card pause-card">
        <p class="eyebrow">BREATHE FIRST</p>
        <h2>Want to text her, or want more than friendship right now?</h2>
        <p class="muted">That's a normal feeling. Give it 10 minutes before you act on it.</p>
        <div class="breath ${running ? "go" : ""}"><div class="breath-c"></div><span class="breath-t">${running ? "Breathe" : "Ready"}</span></div>
        <div class="pause-clock" id="pc">${fmtClock(running ? endAt - Date.now() : PAUSE_MS)}</div>
        ${running ? `<button class="btn ghost block" data-act="stop">Stop timer</button>` : `<button class="btn pink block big-btn" data-act="start">Start 10-minute pause</button>`}
      </section>
      ${s.why ? `<section class="card why-card"><p class="eyebrow">REMEMBER YOUR WHY</p><p>“${esc(s.why)}”</p></section>` : ""}
      <section class="card"><h3>Write the message you won't send</h3>
        <p class="muted small">Get it out of your head and into the vault. It stays here, private.</p>
        <textarea class="textarea" id="ut" rows="5" placeholder="Say everything here instead…"></textarea>
        <button class="btn violet block" data-act="vault">🔒 Lock it in the vault</button></section>
      <section class="card"><h3>Moving-on rules</h3><ul class="rules">${PAUSE_RULES.map((r) => `<li>${esc(r)}</li>`).join("")}</ul></section>
      <section class="card"><div class="row between"><h3>Unsent vault</h3><span class="muted small">${unsent.length}</span></div>
        ${unsent.length ? unsent.map((u) => `<details class="unsent"><summary>${esc(fmtDay(todayStr(new Date(u.ts)), { month: "short", day: "numeric" }))} · ${esc(fmtTime(u.ts))}</summary>
          <p>${esc(u.text)}</p><button class="link-btn danger-t" data-del="${u.id}">Delete</button></details>`).join("") : `<p class="muted small">Empty. That's okay too.</p>`}</section>`;
  };
  const tick = async () => {
    const endAt = Number(localStorage.getItem(PAUSE_KEY)) || 0;
    const pc = el.querySelector("#pc");
    if (!endAt) return;
    if (Date.now() >= endAt) {
      localStorage.removeItem(PAUSE_KEY);
      vibrate([300, 100, 300]); beep(2);
      await db.kvSet("pauseCount", ((await db.kvGet("pauseCount", 0)) || 0) + 1);
      await award(`pause|${Date.now()}`, 20, "You waited it out");
      await checkBadges();
      confetti();
      toast("10 minutes. You chose yourself. 💜", "good");
      draw();
    } else if (pc) pc.textContent = fmtClock(endAt - Date.now());
  };
  timer = setInterval(tick, 500);
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act],[data-del]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "start") { unlockAudio(); localStorage.setItem(PAUSE_KEY, String(Date.now() + PAUSE_MS)); draw(); }
    else if (act === "stop") { localStorage.removeItem(PAUSE_KEY); draw(); }
    else if (act === "vault") {
      const text = el.querySelector("#ut").value.trim();
      if (!text) { toast("Write it first"); return; }
      const id = uid();
      await db.put("unsent", { id, ts: Date.now(), text });
      await award(`unsent|${id}`, 15, "Self-respect");
      await checkBadges();
      toast("Locked in the vault 🔒", "good");
      draw();
    } else if (b.dataset.del) {
      if (await confirmDialog("Delete this unsent message?", { ok: "Delete", danger: true })) { await db.del("unsent", b.dataset.del); draw(); }
    }
  });
  await draw();
  return () => clearInterval(timer);
}
