/* Mood: one-tap daily mood check-in, optional one-line note, 30-day graph, past days.
   The long-form journal now lives in Apple Notes; old journal entries stay in the database
   (and in backups) and their moods still show up here. */
import { esc, todayStr, addDays, fmtDay, toast } from "../util.js";
import { MOODS } from "../data/content.js";
import { allMoodDays, setMood, setMoodNote, MOOD_NOTE_MAX } from "../store.js";
import { lineChart } from "../charts.js";
import { subHeader, empty } from "./ui.js";

const moodOf = (v) => MOODS.find((m) => m.v === v);

export async function render(el) {
  const draw = async () => {
    const days = await allMoodDays();
    const today = todayStr();
    const t = days[today];
    const cur = t?.mood || null;
    const pts = [];
    for (let i = 29; i >= 0; i--) {
      const d = addDays(today, -i);
      if (days[d]?.mood) pts.push({ x: fmtDay(d, { month: "numeric", day: "numeric" }), y: days[d].mood });
    }
    const past = Object.keys(days).filter((d) => d < today && days[d].mood).sort().reverse().slice(0, 30);
    const m = moodOf(cur);
    el.innerHTML = subHeader("Mood") + `
      <section class="card mood-today">
        <div class="row between"><p class="eyebrow">HOW'S TODAY?</p>${m ? `<span class="pill mood-pill" id="mood-saved">${m.e} ${esc(m.label)} · saved</span>` : ""}</div>
        <div class="moods" role="radiogroup" aria-label="Today's mood">${MOODS.map((x) => `<button class="mood ${cur === x.v ? "on" : ""}" data-mood="${x.v}" role="radio" aria-checked="${cur === x.v}" aria-label="${x.label}"><span>${x.e}</span><small>${x.label}</small></button>`).join("")}</div>
        <div class="note-row">
          <input id="mood-note" class="input" type="text" maxlength="${MOOD_NOTE_MAX}" enterkeyhint="done" autocomplete="off"
            placeholder="${cur ? "One line about today (optional)" : "Tap a mood, then add a line if you want"}" value="${esc(t && !t.legacy ? t.note : "")}">
          <button class="btn violet note-save" data-act="note">Save</button>
        </div>
        <p class="muted small mood-hint">${cur ? "You can change it any time today." : "One tap. That's the whole check-in."}</p>
      </section>
      <p class="notes-line">🔒 Write the full story in Notes. Lock it with Face ID.</p>
      <section class="card"><div class="row between"><h3>Mood · last 30 days</h3><span class="muted small">1 rough → 5 great</span></div>
        ${pts.length >= 2 ? lineChart(pts, { min: 1, max: 5, yFmt: (v) => moodOf(Math.round(v))?.e || v }) : `<p class="muted small">Check in on a couple of days to see your graph.</p>`}</section>
      <section class="card"><h3>Past days</h3>
        ${past.length ? `<ul class="mood-list">${past.map((d) => {
          const x = moodOf(days[d].mood);
          return `<li class="mood-row"><span class="mood-row-e" aria-hidden="true">${x?.e || ""}</span>
            <div class="flex1"><b>${esc(fmtDay(d, { weekday: "short", month: "short", day: "numeric" }))}</b> <span class="muted small">${esc(x?.label || "")}</span>
            ${days[d].note ? `<p class="mood-row-n">${esc(days[d].note)}</p>` : ""}</div></li>`;
        }).join("")}</ul>` : empty("🙂", "Your past check-ins will show up here.")}
      </section>`;
    const input = el.querySelector("#mood-note");
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); saveNote(); } });
  };

  const saveNote = async () => {
    const input = el.querySelector("#mood-note");
    const note = input.value.trim();
    const today = todayStr();
    const days = await allMoodDays();
    if (!days[today]?.mood || days[today].legacy) {
      // no check-in yet today (or only an old journal entry): need a mood first
      if (days[today]?.mood && days[today].legacy) await setMood(today, days[today].mood, note);
      else { toast("Tap a mood first"); return; }
    } else {
      await setMoodNote(today, note);
    }
    input.blur();
    toast(note ? "Note saved" : "Note cleared", "good");
    draw();
  };

  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act],[data-mood]");
    if (!b) return;
    if (b.dataset.mood) {
      const v = Number(b.dataset.mood);
      const typed = el.querySelector("#mood-note")?.value.trim();
      await setMood(todayStr(), v, typed || undefined);
      toast(`${moodOf(v).e} Mood saved`, "good");
      await draw();
    } else if (b.dataset.act === "note") {
      saveNote();
    }
  });
  await draw();
}
