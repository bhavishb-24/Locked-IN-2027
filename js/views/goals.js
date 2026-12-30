/* 2027 goals board, Wins wall, Letter to future you. */
import { esc, todayStr, fmtDay, sheet, confirmDialog, toast, uid, blobUrl, pickPhoto, confetti, daysBetween } from "../util.js";
import * as db from "../db.js";
import { award, revoke, checkBadges } from "../store.js";
import { subHeader, empty } from "./ui.js";

/* ================= Goals ================= */
const goalPct = (g) => g.done ? 100 : g.milestones?.length ? Math.round((g.milestones.filter((m) => m.done).length / g.milestones.length) * 100) : g.progress || 0;

export async function renderGoals(el) {
  const draw = async () => {
    const goals = (await db.all("goals")).sort((a, b) => (a.done - b.done) || a.ts - b.ts);
    el.innerHTML = subHeader("2027 goals", "#/you", `<button class="pill-btn" data-act="add">+ Goal</button>`) +
      (goals.length ? goals.map((g) => `<section class="card goal ${g.done ? "done" : ""}">
        <div class="row between"><h3>${esc(g.emoji || "🎯")} ${esc(g.title)}</h3><button class="icon-btn sm" data-edit="${g.id}" aria-label="Edit goal">✎</button></div>
        <div class="gbar"><i style="width:${goalPct(g)}%"></i></div><p class="muted small">${goalPct(g)}%${g.done ? " · completed " + esc(fmtDay(g.doneDate)) + " 🏆" : ""}</p>
        ${(g.milestones || []).map((m, i) => `<button class="ms ${m.done ? "on" : ""}" data-ms="${g.id}" data-i="${i}"><span class="checkbox ${m.done ? "on" : ""}"></span><span class="flex1 left">${esc(m.t)}</span></button>`).join("")}
        ${g.done ? "" : `<button class="btn yellow block mt-s" data-done="${g.id}">Mark goal done</button>`}
      </section>`).join("") : empty("🎯", "What do you want to be true by December 2027? Add your first goal.") +
        `<div class="card"><p class="eyebrow">IDEAS</p><p class="muted small">Gain 15 lb · Bench my bodyweight · All A's and B's this semester · Make 3 new friends · Ship a hackathon project</p></div>`);
  };

  function form(g = null) {
    const cur = g || { title: "", emoji: "🎯", milestones: [], progress: 0 };
    const s = sheet(`<h2>${g ? "Edit goal" : "New goal"}</h2>
      <div class="row gap"><label class="field" style="width:80px"><span>Emoji</span><input id="g-e" class="emoji-in" maxlength="4" value="${esc(cur.emoji)}"></label>
      <label class="field flex1"><span>Goal</span><input id="g-t" maxlength="60" value="${esc(cur.title)}" placeholder="Gain 15 lb by summer"></label></div>
      <label class="field"><span>Milestones (one per line)</span><textarea id="g-m" class="textarea" rows="5" placeholder="+5 lb\n+10 lb\n+15 lb">${esc((cur.milestones || []).map((m) => m.t).join("\n"))}</textarea></label>
      <label class="field"><span>Progress without milestones: <b id="g-pv">${cur.progress || 0}%</b></span><input id="g-p" type="range" min="0" max="100" value="${cur.progress || 0}"></label>
      <div class="row gap">${g ? `<button class="btn danger flex1" id="g-del">Delete</button>` : ""}<button class="btn yellow flex1" id="g-save">Save</button></div>`, { cls: "tall" });
    s.el.querySelector("#g-p").addEventListener("input", (e) => { s.el.querySelector("#g-pv").textContent = e.target.value + "%"; });
    s.el.querySelector("#g-save").onclick = async () => {
      const title = s.el.querySelector("#g-t").value.trim();
      if (!title) { toast("Name your goal"); return; }
      const lines = s.el.querySelector("#g-m").value.split("\n").map((x) => x.trim()).filter(Boolean);
      const old = cur.milestones || [];
      const milestones = lines.map((t) => ({ t, done: !!old.find((m) => m.t === t && m.done) }));
      await db.put("goals", { ...cur, id: cur.id || uid(), ts: cur.ts || Date.now(), title, emoji: s.el.querySelector("#g-e").value.trim() || "🎯", milestones, progress: Number(s.el.querySelector("#g-p").value), done: cur.done || false });
      s.close(); draw();
    };
    const del = s.el.querySelector("#g-del");
    if (del) del.onclick = async () => {
      if (!(await confirmDialog("Delete this goal?", { ok: "Delete", danger: true }))) return;
      await db.del("goals", g.id); s.close(); draw();
    };
  }

  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act],[data-edit],[data-ms],[data-done]");
    if (!b) return;
    if (b.dataset.act === "add") return form();
    if (b.dataset.edit) return form(await db.get("goals", b.dataset.edit));
    if (b.dataset.ms) {
      const g = await db.get("goals", b.dataset.ms), i = Number(b.dataset.i);
      g.milestones[i].done = !g.milestones[i].done;
      const key = `goalms|${g.id}|${i}`;
      if (g.milestones[i].done) await award(key, 20, "Milestone"); else await revoke(key);
      await db.put("goals", g); return draw();
    }
    if (b.dataset.done) {
      const g = await db.get("goals", b.dataset.done);
      g.done = true; g.doneDate = todayStr();
      await db.put("goals", g);
      await award(`goal|${g.id}`, 100, "Goal complete");
      await checkBadges();
      confetti(); draw();
    }
  });
  await draw();
}

/* ================= Wins wall ================= */
export async function renderWins(el) {
  const draw = async () => {
    const wins = (await db.all("wins")).sort((a, b) => b.ts - a.ts);
    el.innerHTML = subHeader("Wins wall", "#/you", `<button class="pill-btn" data-act="add">+ Win</button>`) +
      `<p class="muted sub-line">Big or small. Hit a PR, aced a quiz, talked to someone new. Write it down.</p>` +
      (wins.length ? `<section class="wins-grid">${wins.map((w) => `<button class="win" data-id="${w.id}">
        ${w.photoId ? `<img data-photo="${w.photoId}" alt="">` : ""}<p class="win-t">${esc(w.text)}</p><span class="muted small">${esc(fmtDay(w.date))}</span></button>`).join("")}</section>`
        : empty("🏅", "Your first win can be tiny. You opened this app. That counts."));
    for (const img of el.querySelectorAll("[data-photo]")) {
      const b = await db.get("blobs", img.dataset.photo);
      if (b) img.src = blobUrl(b.blob); else img.remove();
    }
  };
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act],[data-id]");
    if (!b) return;
    if (b.dataset.act === "add") {
      let photo = null;
      const s = sheet(`<h2>Add a win</h2><textarea class="textarea" id="w-t" rows="4" maxlength="280" placeholder="What went right?"></textarea>
        <button class="btn ghost block" id="w-p">📷 Add a photo (optional)</button><button class="btn orange block" id="w-s">Add to wall</button>`);
      s.el.querySelector("#w-p").onclick = async (ev) => {
        const btn = ev.currentTarget;
        photo = await pickPhoto({ capture: null });
        if (photo) btn.textContent = "📷 Photo added ✓";
      };
      s.el.querySelector("#w-s").onclick = async () => {
        const text = s.el.querySelector("#w-t").value.trim();
        if (!text) { toast("Describe your win"); return; }
        const id = uid();
        let photoId = null;
        if (photo) { photoId = "win_" + id; await db.put("blobs", { id: photoId, blob: photo }); }
        await db.put("wins", { id, date: todayStr(), ts: Date.now(), text, photoId });
        await award(`win|${id}`, 10, "Win added");
        await checkBadges();
        s.close(); draw();
      };
    } else if (b.dataset.id) {
      const w = await db.get("wins", b.dataset.id);
      if (await confirmDialog(`Delete this win? “${w.text.slice(0, 60)}”`, { ok: "Delete", danger: true, cancel: "Keep" })) {
        await db.del("wins", w.id); if (w.photoId) await db.del("blobs", w.photoId); draw();
      }
    }
  });
  await draw();
}

/* ================= Letter to future you ================= */
export const LETTER_OPENS = "2027-12-31";

export async function renderLetter(el) {
  const draw = async () => {
    const L = (await db.kvGet("letter", null)) || { text: "", sealedAt: null };
    const today = todayStr();
    const canOpen = today >= LETTER_OPENS;
    const days = daysBetween(today, LETTER_OPENS);
    let body;
    if (!L.sealedAt) {
      body = `<section class="card letter-write"><p class="eyebrow">DEAR DECEMBER 2027 ME</p>
        <p class="muted small">Write to the guy who made it through 2027. What are you hoping he did? What are you scared of? What do you want him to remember about right now? Once sealed, it can't be read until ${esc(fmtDay(LETTER_OPENS, { month: "long", day: "numeric", year: "numeric" }))}.</p>
        <textarea class="textarea letter-ta" id="lt" rows="12" placeholder="Hey. It's me, from December 2026…">${esc(L.text)}</textarea>
        <div class="row gap"><button class="btn ghost flex1" data-act="draft">Save draft</button><button class="btn pink flex1" data-act="seal">💌 Seal it</button></div></section>`;
    } else if (!canOpen) {
      body = `<section class="card envelope"><div class="env">💌</div><h2>Sealed</h2>
        <p class="muted">Sealed on ${esc(fmtDay(todayStr(new Date(L.sealedAt)), { month: "long", day: "numeric", year: "numeric" }))}.</p>
        <div class="countdown"><b>${days}</b><span>days until you can open it</span></div>
        <p class="muted small">Opens ${esc(fmtDay(LETTER_OPENS, { weekday: "long", month: "long", day: "numeric", year: "numeric" }))}. Keep showing up so you have a good reply.</p></section>`;
    } else if (!L.openedAt) {
      body = `<section class="card envelope ready"><div class="env shake-soft">💌</div><h2>It's time.</h2><p class="muted">December 2026 you left you something.</p>
        <button class="btn pink block big-btn" data-act="open">Open my letter</button></section>`;
    } else {
      body = `<section class="card letter-open"><p class="eyebrow">FROM ${esc(fmtDay(todayStr(new Date(L.sealedAt)), { month: "long", year: "numeric" }).toUpperCase())}</p>
        <p class="letter-text">${esc(L.text).replace(/\n/g, "<br>")}</p></section>`;
    }
    el.innerHTML = subHeader("Letter to future you") + body;
  };
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "draft") {
      await db.kvSet("letter", { text: el.querySelector("#lt").value, sealedAt: null });
      toast("Draft saved");
    } else if (act === "seal") {
      const text = el.querySelector("#lt").value.trim();
      if (text.length < 20) { toast("Write a little more first"); return; }
      if (!(await confirmDialog("Seal your letter? You won't be able to read or edit it until Dec 31, 2027.", { ok: "Seal it" }))) return;
      await db.kvSet("letter", { text, sealedAt: Date.now() });
      await award("letter", 50, "Letter sealed");
      await checkBadges();
      confetti(); draw();
    } else if (act === "open") {
      const L = await db.kvGet("letter");
      L.openedAt = Date.now();
      await db.kvSet("letter", L);
      confetti(); draw();
    }
  });
  await draw();
}
