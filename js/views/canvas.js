/* Canvas due dates (iCal feed, cached offline) + study focus timer. */
import { esc, todayStr, fmtDay, relDue, toast, pickFile, fmtClock, unlockAudio, sheet, sum } from "../util.js";
import * as db from "../db.js";
import { settings, saveSettings, studyMinutes } from "../store.js";
import { focusState, startFocus, pauseFocus, stopFocus, setFocusDurations, linkAssignment, focusRemaining } from "../timers.js";
import { subHeader } from "./ui.js";

/* ---------------- iCal parsing ---------------- */
function unescapeIcs(v) {
  return v.replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\");
}
/** Parse an iCal DATE / DATE-TIME value into a timestamp (ms). */
export function parseIcsDate(value, params = "") {
  const v = value.trim();
  if (/^\d{8}$/.test(v) || /VALUE=DATE(?!-)/i.test(params)) {
    // all-day: treat as due at 11:59 PM local
    return new Date(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8), 23, 59).getTime();
  }
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
  if (!m) return NaN;
  const [, y, mo, d, h, mi, s = "0", z] = m;
  return z ? Date.UTC(+y, +mo - 1, +d, +h, +mi, +s) : new Date(+y, +mo - 1, +d, +h, +mi, +s).getTime();
}
/** Parse VEVENTs from iCal text into assignments. */
export function parseIcs(text) {
  const lines = text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const events = [];
  let cur = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") { cur = {}; continue; }
    if (line === "END:VEVENT") { if (cur) events.push(cur); cur = null; continue; }
    if (!cur) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const left = line.slice(0, idx), value = line.slice(idx + 1);
    const [name, ...params] = left.split(";");
    cur[name.toUpperCase()] = { value, params: params.join(";") };
  }
  return events.map((e) => {
    const summary = unescapeIcs(e.SUMMARY?.value || "Untitled");
    const m = summary.match(/^(.*)\s\[([^\]]+)\]\s*$/); // Canvas: "Title [Course]"
    const dt = e.DTSTART || e.DTEND;
    return {
      uid: e.UID?.value || summary + (dt?.value || ""),
      title: m ? m[1] : summary,
      course: m ? m[2] : "",
      due: dt ? parseIcsDate(dt.value, dt.params) : NaN,
      url: e.URL?.value || "",
    };
  }).filter((e) => !isNaN(e.due));
}

async function fetchIcs(url, proxy) {
  const target = url.trim().replace(/^webcal:\/\//i, "https://");
  const tryUrl = async (u) => {
    const r = await fetch(u, { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const t = await r.text();
    if (!t.includes("BEGIN:VCALENDAR")) throw new Error("Not a calendar feed");
    return t;
  };
  try { return await tryUrl(target); } catch (e) { /* likely CORS; try proxy */ }
  if (proxy) {
    const pu = proxy.includes("{url}") ? proxy.replace("{url}", encodeURIComponent(target)) : proxy + encodeURIComponent(target);
    return tryUrl(pu);
  }
  throw new Error("blocked");
}
async function saveEvents(events) {
  await db.kvSet("canvas", { events, syncedAt: Date.now() });
}

export async function render(el) {
  let error = "";
  const draw = async () => {
    const s = settings();
    const canvas = await db.kvGet("canvas", null);
    const done = new Set(await db.kvGet("canvasDone", []));
    const now = Date.now();
    const events = (canvas?.events || []).filter((e) => e.due > now - 3 * 86400000).sort((a, b) => a.due - b.due);
    const open = events.filter((e) => !done.has(e.uid));
    const f = focusState();
    const running = !!f.endAt;
    const todayMin = await studyMinutes(todayStr());
    const sessions = (await db.all("study")).sort((a, b) => b.ts - a.ts).slice(0, 6);
    el.innerHTML = subHeader("Canvas & study") + `
      <section class="card focus-card grad-blue-deep">
        <div class="row between"><p class="eyebrow"><span data-focus-mode>${f.mode === "focus" ? "Focus" : "Break"}</span> TIMER</p><span class="pill light">${todayMin}/${s.studyGoal} min today</span></div>
        <div class="focus-clock" data-focus-clock>${fmtClock(focusRemaining())}</div>
        <p class="focus-link">${f.title ? `📌 ${esc(f.title)} <button class="link-btn light" data-act="unlink">clear</button>` : "Not linked to an assignment"}</p>
        <div class="row gap">${running ? `<button class="btn white flex1" data-act="pause">Pause</button>` : `<button class="btn white flex1" data-act="start">${f.remain < (f.mode === "focus" ? f.focusMin : f.breakMin) * 60000 ? "Resume" : "Start"}</button>`}
          <button class="btn ghost-light flex1" data-act="stop">Stop & log</button></div>
        <div class="seg small light">${[[25, 5], [50, 10], [15, 3]].map(([a, b]) => `<button class="${f.focusMin === a && f.breakMin === b ? "on" : ""}" data-act="dur" data-f="${a}" data-b="${b}">${a}/${b}</button>`).join("")}
          <button data-act="custom" class="${[[25, 5], [50, 10], [15, 3]].some(([a, b]) => f.focusMin === a && f.breakMin === b) ? "" : "on"}">Custom</button></div>
      </section>
      <section class="card">
        <div class="row between"><h3>Due soon</h3><span class="muted small">${canvas?.syncedAt ? "Last synced " + esc(fmtDay(todayStr(new Date(canvas.syncedAt)))) + " " + new Date(canvas.syncedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "Never synced"}</span></div>
        ${s.canvasUrl ? "" : `<p class="muted small">Paste your Canvas calendar feed link (Canvas → Calendar → <b>Calendar Feed</b> at the bottom right).</p>`}
        <div class="row gap"><input class="input flex1" id="cv-url" type="url" inputmode="url" placeholder="https://…/feeds/calendars/user_….ics" value="${esc(s.canvasUrl)}" aria-label="Canvas feed URL"></div>
        <div class="row gap mt-s"><button class="btn blue flex1" data-act="sync">↻ Sync now</button><button class="btn ghost flex1" data-act="import">Import .ics file</button></div>
        ${error ? `<div class="warn">${error}</div>` : ""}
        <div class="due-list">${open.length ? open.map((e) => `<div class="due-row ${e.due < now ? "overdue" : ""}">
            <button class="checkbox" data-done="${esc(e.uid)}" aria-label="Mark done"></button>
            <div class="flex1"><p class="due-title">${esc(e.title)}</p><p class="muted small">${esc(e.course)}${e.course ? " · " : ""}<b>${esc(relDue(e.due))}</b></p></div>
            <button class="pill-btn" data-focus="${esc(e.uid)}">Focus</button></div>`).join("")
          : `<p class="muted small">${canvas ? "Nothing due. Nice." : "No assignments loaded yet."}</p>`}</div>
        ${events.length - open.length ? `<p class="muted small">${events.length - open.length} marked done · <button class="link-btn" data-act="undone">show again</button></p>` : ""}
      </section>
      <section class="card"><h3>Recent study sessions</h3>
        ${sessions.length ? sessions.map((x) => `<div class="list-row static"><span class="flex1">${esc(fmtDay(x.date, { weekday: "short", month: "short", day: "numeric" }))}${x.uid ? " · " + esc((canvas?.events || []).find((e) => e.uid === x.uid)?.title || "") : ""}</span><b>${x.minutes} min</b></div>`).join("")
          : `<p class="muted small">Finish a focus round to log study time. It feeds your Study habit and your Wrapped.</p>`}
        <p class="muted small">Total: ${sum(await db.all("study"), (x) => x.minutes)} min</p></section>`;
  };

  async function sync() {
    const url = el.querySelector("#cv-url").value.trim();
    if (!url) { toast("Paste your feed URL first"); return; }
    await saveSettings({ canvasUrl: url });
    if (!navigator.onLine) { error = "You're offline. Showing your cached due dates."; return draw(); }
    toast("Syncing…");
    try {
      const text = await fetchIcs(url, settings().proxyUrl);
      const events = parseIcs(text);
      await saveEvents(events);
      error = "";
      toast(`Synced ${events.length} items`, "good");
    } catch (e) {
      error = `Canvas blocked the direct download (browsers block cross-site calendar fetches, called CORS). Two fixes:
        <ol><li>Open the feed link in Safari, let it download the .ics file, then tap <b>Import .ics file</b> here.</li>
        <li>Or add a CORS proxy URL in Settings → Canvas (only one you trust: the link contains your private calendar token).</li></ol>`;
    }
    draw();
  }

  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act],[data-done],[data-focus]");
    if (!b) return;
    if (b.dataset.done) {
      const done = new Set(await db.kvGet("canvasDone", []));
      done.add(b.dataset.done);
      await db.kvSet("canvasDone", [...done]);
      toast("Nice. One less thing.", "good");
      return draw();
    }
    if (b.dataset.focus) {
      const ev = ((await db.kvGet("canvas", null))?.events || []).find((x) => x.uid === b.dataset.focus);
      linkAssignment(ev.uid, ev.title);
      unlockAudio(); startFocus();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return draw();
    }
    const act = b.dataset.act;
    if (act === "sync") sync();
    else if (act === "import") {
      const file = await pickFile(".ics,text/calendar");
      if (!file) return;
      const text = await file.text();
      const events = parseIcs(text);
      if (!events.length) { toast("No events found in that file", "bad"); return; }
      await saveEvents(events);
      error = "";
      toast(`Imported ${events.length} items`, "good");
      draw();
    } else if (act === "start") { unlockAudio(); startFocus(); draw(); }
    else if (act === "pause") { pauseFocus(); draw(); }
    else if (act === "stop") { await stopFocus(); draw(); }
    else if (act === "unlink") { linkAssignment(null, ""); draw(); }
    else if (act === "dur") { if (focusState().endAt) { toast("Stop the timer to change length"); return; } setFocusDurations(Number(b.dataset.f), Number(b.dataset.b)); draw(); }
    else if (act === "custom") {
      if (focusState().endAt) { toast("Stop the timer to change length"); return; }
      const f = focusState();
      const s = sheet(`<h2>Custom timer</h2><div class="row gap"><label class="field flex1"><span>Focus (min)</span><input id="cf" type="number" inputmode="numeric" value="${f.focusMin}"></label>
        <label class="field flex1"><span>Break (min)</span><input id="cb" type="number" inputmode="numeric" value="${f.breakMin}"></label></div>
        <button class="btn blue block" id="cs">Save</button>`);
      s.el.querySelector("#cs").onclick = () => {
        const a = Math.min(180, Math.max(1, Number(s.el.querySelector("#cf").value) || 25));
        const c = Math.min(60, Math.max(1, Number(s.el.querySelector("#cb").value) || 5));
        setFocusDurations(a, c); s.close(); draw();
      };
    } else if (act === "undone") { await db.kvSet("canvasDone", []); draw(); }
  });
  await draw();
}
