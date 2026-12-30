/* Habits: Atomic-style cards with dot-grid history, plus add/edit/delete/reorder. */
import { esc, todayStr, addDays, sheet, confirmDialog, uid, toast, confetti } from "../util.js";
import { HABIT_COLORS } from "../data/content.js";
import * as db from "../db.js";
import { listHabits, completionMap, setDone, streakOf } from "../store.js";
import { tabHeader } from "./ui.js";

const DAYS = 60; // dot-grid history length (15 x 4)

export async function render(el) {
  let editing = false;

  const draw = async () => {
    const habits = await listHabits();
    const cmap = await completionMap();
    const today = todayStr();
    const doneToday = habits.filter((h) => cmap[h.id]?.has(today)).length;
    el.innerHTML = tabHeader("Habits", `<button class="pill-btn" data-act="edit">${editing ? "Done" : "Edit"}</button>`,
        `${doneToday} of ${habits.length} done today${doneToday === habits.length && habits.length ? " · perfect day" : ""}`) +
      `<section class="habit-circles">${habits.map((h) => `<button class="hc ${cmap[h.id]?.has(today) ? "on" : ""}" data-act="toggle" data-id="${h.id}" aria-label="${esc(h.name)}">
        <span class="hc-c">${esc(h.emoji)}</span><span class="hc-name">${esc(h.name)}</span></button>`).join("")}</section>` +
      `<div class="sec-h"><h3>${editing ? "Edit habits" : "My habits"}</h3><button class="dark-pill" data-act="add">+ new</button></div>` +
      (editing ? editList(habits) : `<section class="habit-grid">${habits.map((h) => card(h, cmap[h.id] || new Set(), today)).join("")}</section>`);
  };

  function card(h, set, today) {
    const done = set.has(today);
    const dots = [];
    for (let i = DAYS - 1; i >= 0; i--) {
      const d = addDays(today, -i);
      dots.push(`<i class="${set.has(d) ? "on" : ""} ${i === 0 ? "today" : ""}"></i>`);
    }
    const autoNote = { water: "auto when water goal is hit", protein: "auto when protein goal is hit", photo: "auto when you take today's photo", journal: "auto when you check in your mood", gym: "auto: workout or stretch", study: "auto when study goal is hit" }[h.auto] || "";
    return `<article class="habit ${done ? "done" : ""}" style="--c:${h.color}">
      <div class="habit-head"><div class="habit-emoji">${esc(h.emoji)}</div>
        <div class="habit-meta"><h3>${esc(h.name)}</h3>
        <p class="habit-counts"><span class="ok">${set.size} done</span> · <span>${streakOf(set, today)} streak</span></p></div></div>
      <div class="dots" aria-label="Last ${DAYS} days">${dots.join("")}</div>
      <button class="complete-btn" data-act="toggle" data-id="${h.id}" title="${esc(autoNote)}">${done ? "Completed" : "Complete"}</button>
    </article>`;
  }

  function editList(habits) {
    return `<section class="card edit-list">${habits.map((h, i) => `
      <div class="edit-row" style="--c:${h.color}">
        <span class="habit-emoji sm">${esc(h.emoji)}</span><span class="flex1 ellipsis">${esc(h.name)}</span>
        <button class="icon-btn" data-act="up" data-i="${i}" aria-label="Move up" ${i === 0 ? "disabled" : ""}>↑</button>
        <button class="icon-btn" data-act="down" data-i="${i}" aria-label="Move down" ${i === habits.length - 1 ? "disabled" : ""}>↓</button>
        <button class="icon-btn" data-act="editone" data-id="${h.id}" aria-label="Edit">✎</button>
      </div>`).join("")}</section>`;
  }

  function habitForm(h = null) {
    const cur = h || { name: "", emoji: "⭐", color: HABIT_COLORS[(Math.random() * HABIT_COLORS.length) | 0] };
    const s = sheet(`<h2>${h ? "Edit habit" : "New habit"}</h2>
      <label class="field"><span>Name</span><input id="hf-name" maxlength="28" value="${esc(cur.name)}" placeholder="e.g. Skincare"></label>
      <label class="field"><span>Emoji</span><input id="hf-emoji" maxlength="4" value="${esc(cur.emoji)}" class="emoji-in"></label>
      <div class="field"><span>Color</span><div class="swatches">${HABIT_COLORS.map((c) => `<button type="button" class="swatch ${c === cur.color ? "on" : ""}" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join("")}</div></div>
      ${h && h.auto ? `<p class="muted small">This habit also completes automatically from another feature.</p>` : ""}
      <div class="row gap">${h ? `<button class="btn danger flex1" id="hf-del">Delete</button>` : ""}<button class="btn primary flex1" id="hf-save">Save</button></div>`);
    let color = cur.color;
    s.el.querySelectorAll(".swatch").forEach((b) => b.addEventListener("click", () => {
      color = b.dataset.c; s.el.querySelectorAll(".swatch").forEach((x) => x.classList.toggle("on", x === b));
    }));
    s.el.querySelector("#hf-save").addEventListener("click", async () => {
      const name = s.el.querySelector("#hf-name").value.trim();
      if (!name) { toast("Give it a name"); return; }
      const emoji = s.el.querySelector("#hf-emoji").value.trim() || "⭐";
      if (h) await db.put("habits", { ...h, name, emoji, color });
      else {
        const all = await listHabits();
        await db.put("habits", { id: uid(), name, emoji, color, auto: null, order: all.length });
      }
      s.close(); draw();
    });
    const del = s.el.querySelector("#hf-del");
    if (del) del.addEventListener("click", async () => {
      if (!(await confirmDialog(`Delete "${h.name}" and its history?`, { ok: "Delete", danger: true }))) return;
      await db.del("habits", h.id);
      for (const c of await db.all("completions")) if (c.habitId === h.id) await db.del("completions", c.id);
      s.close(); draw();
    });
  }

  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "toggle") {
      const today = todayStr();
      const done = !!(await db.get("completions", `${b.dataset.id}|${today}`));
      await setDone(b.dataset.id, today, !done);
      const habits = await listHabits(), cmap = await completionMap();
      if (!done && habits.every((h) => cmap[h.id]?.has(today))) { confetti(); toast("Perfect day", "good"); }
      draw();
    } else if (act === "edit") { editing = !editing; draw(); }
    else if (act === "add") habitForm();
    else if (act === "editone") habitForm((await listHabits()).find((h) => h.id === b.dataset.id));
    else if (act === "up" || act === "down") {
      const list = await listHabits();
      const i = Number(b.dataset.i), j = act === "up" ? i - 1 : i + 1;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      await db.putMany("habits", list.map((h, k) => ({ ...h, order: k })));
      draw();
    }
  });
  await draw();
}
