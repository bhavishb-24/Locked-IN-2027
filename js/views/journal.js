/* Journal: rotating prompts, 5-mood picker, searchable entries, mood graph. */
import { esc, todayStr, addDays, fmtDay, fmtTime, dayIndex, pick, sheet, confirmDialog, toast, uid } from "../util.js";
import { JOURNAL_PROMPTS, MOODS } from "../data/content.js";
import * as db from "../db.js";
import { award, autoComplete, checkBadges } from "../store.js";
import { lineChart } from "../charts.js";
import { subHeader, empty } from "./ui.js";

const moodE = (v) => MOODS.find((m) => m.v === v)?.e || "";

export async function render(el) {
  let promptIdx = dayIndex();
  let mood = null, query = "";

  const draw = async () => {
    const entries = (await db.all("journal")).sort((a, b) => b.ts - a.ts);
    const prompt = pick(JOURNAL_PROMPTS, promptIdx);
    // mood per day, last 30 days
    const today = todayStr();
    const pts = [];
    for (let i = 29; i >= 0; i--) {
      const d = addDays(today, -i);
      const ms = entries.filter((e) => e.date === d && e.mood).map((e) => e.mood);
      if (ms.length) pts.push({ x: fmtDay(d, { month: "numeric", day: "numeric" }), y: ms.reduce((a, b) => a + b, 0) / ms.length });
    }
    const draft = el.querySelector("#j-text")?.value || "";
    el.innerHTML = subHeader("Journal") + `
      <section class="card journal-new">
        <div class="row between"><p class="eyebrow">TODAY'S PROMPT</p><button class="link-btn" data-act="shuffle">↻ New prompt</button></div>
        <p class="prompt">${esc(prompt)}</p>
        <div class="moods">${MOODS.map((m) => `<button class="mood ${mood === m.v ? "on" : ""}" data-mood="${m.v}" aria-label="${m.label}"><span>${m.e}</span><small>${m.label}</small></button>`).join("")}</div>
        <textarea id="j-text" class="textarea" rows="6" placeholder="Write it out. Nobody sees this but you.">${esc(draft)}</textarea>
        <button class="btn violet block" data-act="save">Save entry</button>
      </section>
      <section class="card"><div class="row between"><h3>Mood · last 30 days</h3><span class="muted small">1 rough → 5 great</span></div>
        ${pts.length >= 2 ? lineChart(pts, { min: 1, max: 5, color: "#BF5AF2", yFmt: (v) => moodE(Math.round(v)) || v }) : `<p class="muted small">Pick a mood on a few entries to see your graph.</p>`}</section>
      <input class="search" id="j-q" type="search" placeholder="Search entries" value="${esc(query)}">
      <section id="j-list"></section>`;
    const list = el.querySelector("#j-list");
    const drawList = () => {
      const q = query.toLowerCase();
      const res = entries.filter((e) => !q || e.text.toLowerCase().includes(q) || (e.prompt || "").toLowerCase().includes(q));
      list.innerHTML = res.length ? res.map((e) => `<button class="card entry" data-id="${e.id}">
        <div class="row between"><b>${esc(fmtDay(e.date, { weekday: "short", month: "short", day: "numeric" }))}</b><span>${moodE(e.mood)}</span></div>
        <p class="entry-t">${esc(e.text.slice(0, 160))}${e.text.length > 160 ? "…" : ""}</p></button>`).join("")
        : empty("📓", entries.length ? "No entries match." : "Your first entry is waiting. Even two sentences count.");
    };
    el.querySelector("#j-q").addEventListener("input", (e) => { query = e.target.value; drawList(); });
    drawList();
  };

  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act],[data-mood],.entry");
    if (!b) return;
    if (b.dataset.mood) {
      mood = Number(b.dataset.mood);
      el.querySelectorAll(".mood").forEach((m) => m.classList.toggle("on", Number(m.dataset.mood) === mood));
    } else if (b.dataset.act === "shuffle") {
      promptIdx += 1 + Math.floor(Math.random() * 5);
      el.querySelector(".prompt").textContent = pick(JOURNAL_PROMPTS, promptIdx);
    } else if (b.dataset.act === "save") {
      const text = el.querySelector("#j-text").value.trim();
      if (!text) { toast("Write something first"); return; }
      const date = todayStr();
      await db.put("journal", { id: uid(), date, ts: Date.now(), prompt: pick(JOURNAL_PROMPTS, promptIdx), text, mood });
      await award(`journal|${date}`, 20, "Journal entry", date);
      await autoComplete("journal", date, true);
      await checkBadges();
      el.querySelector("#j-text").value = "";
      mood = null;
      toast("Saved 📓", "good");
      draw();
    } else if (b.classList.contains("entry")) {
      const entry = await db.get("journal", b.dataset.id);
      const s = sheet(`<p class="muted">${esc(fmtDay(entry.date, { weekday: "long", month: "long", day: "numeric" }))} · ${esc(fmtTime(entry.ts))} ${moodE(entry.mood)}</p>
        ${entry.prompt ? `<p class="prompt small">${esc(entry.prompt)}</p>` : ""}
        <textarea class="textarea" id="je-text" rows="10">${esc(entry.text)}</textarea>
        <div class="row gap"><button class="btn danger flex1" id="je-del">Delete</button><button class="btn violet flex1" id="je-save">Save</button></div>`, { cls: "tall" });
      s.el.querySelector("#je-save").onclick = async () => {
        await db.put("journal", { ...entry, text: s.el.querySelector("#je-text").value });
        s.close(); draw();
      };
      s.el.querySelector("#je-del").onclick = async () => {
        if (!(await confirmDialog("Delete this entry?", { ok: "Delete", danger: true }))) return;
        await db.del("journal", entry.id); s.close(); draw();
      };
    }
  });
  await draw();
}
