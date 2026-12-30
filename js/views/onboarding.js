/* Onboarding: soft, one question per screen. */
import { overlay, esc, todayStr } from "../util.js";
import { settings, saveSettings, award, fromDisp } from "../store.js";
import * as db from "../db.js";
import { setupPin } from "./lock.js";

export function runOnboarding() {
  return new Promise((resolve) => {
    const s = settings();
    const a = { name: s.name || "Bhavish", units: "lb", weight: "", goal: "", cal: s.calGoal, prot: s.protGoal, water: s.waterGoal, why: "", canvas: "" };
    const steps = [
      { key: "welcome", render: () => `<div class="ob-hero">🔥</div>
          <h1 class="ob-title">Glow Up <span>2027</span></h1>
          <p class="ob-text">Your year to get stronger, feel lighter, and lock in. Everything stays private on this phone.</p>`, cta: "Get started" },
      { key: "name", render: () => `<h1 class="ob-q">What should we call you?</h1>
          <input class="ob-input" id="ob-name" value="${esc(a.name)}" autocomplete="given-name" maxlength="30">`,
        save: (el) => { a.name = el.querySelector("#ob-name").value.trim() || "Bhavish"; } },
      { key: "weight", render: () => `<h1 class="ob-q">What do you weigh right now?</h1>
          <p class="ob-text">It's your starting point, not a judgment.</p>
          <div class="ob-seg"><button data-u="lb" class="${a.units === "lb" ? "on" : ""}">lb</button><button data-u="kg" class="${a.units === "kg" ? "on" : ""}">kg</button></div>
          <div class="ob-num"><input class="ob-input big" id="ob-w" type="number" inputmode="decimal" step="0.1" placeholder="e.g. 125" value="${esc(a.weight)}"><span class="ob-unit">${a.units}</span></div>`,
        save: (el) => { a.weight = el.querySelector("#ob-w").value; } },
      { key: "goal", render: () => `<h1 class="ob-q">And your goal weight?</h1>
          <p class="ob-text">Lean bulk tip: about 0.5 lb a week is a solid pace.</p>
          <div class="ob-num"><input class="ob-input big" id="ob-g" type="number" inputmode="decimal" step="0.1" placeholder="e.g. 145" value="${esc(a.goal)}"><span class="ob-unit">${a.units}</span></div>`,
        save: (el) => { a.goal = el.querySelector("#ob-g").value; } },
      { key: "cal", render: () => `<h1 class="ob-q">Daily calorie goal</h1>
          <p class="ob-text">2,900 is a good bulking start for a skinny, active 16-year-old. Adjust anytime.</p>
          <div class="ob-num"><input class="ob-input big" id="ob-c" type="number" inputmode="numeric" value="${esc(a.cal)}"><span class="ob-unit">kcal</span></div>`,
        save: (el) => { a.cal = Number(el.querySelector("#ob-c").value) || 2900; } },
      { key: "prot", render: () => `<h1 class="ob-q">Daily protein goal</h1>
          <p class="ob-text">Paneer, dal, soya chunks, curd, milk and whey all count.</p>
          <div class="ob-num"><input class="ob-input big" id="ob-p" type="number" inputmode="numeric" value="${esc(a.prot)}"><span class="ob-unit">g</span></div>`,
        save: (el) => { a.prot = Number(el.querySelector("#ob-p").value) || 110; } },
      { key: "water", render: () => `<h1 class="ob-q">How many glasses of water a day?</h1>
          <div class="ob-num"><input class="ob-input big" id="ob-wa" type="number" inputmode="numeric" value="${esc(a.water)}"><span class="ob-unit">glasses</span></div>`,
        save: (el) => { a.water = Number(el.querySelector("#ob-wa").value) || 10; } },
      { key: "why", render: () => `<h1 class="ob-q">What's your why?</h1>
          <p class="ob-text">The real reasons. You'll see these when you don't feel like it.</p>
          <textarea class="ob-input area" id="ob-why" rows="5" placeholder="Getting stronger. Proving to myself I changed. Feeling confident walking into school...">${esc(a.why)}</textarea>`,
        save: (el) => { a.why = el.querySelector("#ob-why").value.trim(); } },
      { key: "pin", render: () => `<h1 class="ob-q">Lock it with a PIN?</h1>
          <p class="ob-text">Your journal and photos stay private. The app asks for the PIN when you open it and after a minute away.</p>
          <button class="ob-btn ghost" id="ob-setpin">${settings().pinHash ? "✓ PIN set (tap to change)" : "Set a 4-digit PIN"}</button>`, cta: "Continue", skip: true },
      { key: "canvas", render: () => `<h1 class="ob-q">Canvas calendar feed</h1>
          <p class="ob-text">Optional. In Canvas: Calendar → Calendar Feed → copy the link. You can add it later in Settings.</p>
          <input class="ob-input" id="ob-cv" type="url" inputmode="url" placeholder="https://…/feeds/calendars/user_….ics" value="${esc(a.canvas)}">`,
        save: (el) => { a.canvas = el.querySelector("#ob-cv").value.trim(); }, skip: true },
      { key: "done", render: () => `<div class="ob-hero">🏁</div><h1 class="ob-q">You're locked in, ${esc(a.name)}.</h1>
          <p class="ob-text">Start with one thing today: drink a glass of water, take your day-one photo, or log breakfast.</p>`, cta: "Let's go" },
    ];
    let i = 0;
    const o = overlay(`<div class="ob"><div class="ob-top"><button class="ob-back" aria-label="Back">‹</button>
        <div class="ob-progress"><i></i></div><button class="ob-skip">Skip</button></div>
        <div class="ob-body"></div><button class="ob-btn ob-next">Continue</button></div>`, "ob-ov");
    const body = o.el.querySelector(".ob-body");

    function draw() {
      const st = steps[i];
      body.innerHTML = st.render();
      body.classList.remove("in"); void body.offsetWidth; body.classList.add("in");
      o.el.querySelector(".ob-progress i").style.width = `${(i / (steps.length - 1)) * 100}%`;
      o.el.querySelector(".ob-back").style.visibility = i ? "visible" : "hidden";
      o.el.querySelector(".ob-skip").style.visibility = st.skip ? "visible" : "hidden";
      o.el.querySelector(".ob-next").textContent = st.cta || "Continue";
      body.querySelectorAll("[data-u]").forEach((b) => b.addEventListener("click", () => {
        st.save && st.save(body); a.units = b.dataset.u; draw();
      }));
      const pinBtn = body.querySelector("#ob-setpin");
      if (pinBtn) pinBtn.addEventListener("click", async () => { await setupPin(); draw(); });
    }
    async function finish() {
      const units = a.units;
      await saveSettings({ units });
      const w = parseFloat(a.weight), g = parseFloat(a.goal);
      const wLb = isNaN(w) ? null : fromDisp(w), gLb = isNaN(g) ? null : fromDisp(g);
      await saveSettings({
        onboarded: true, name: a.name, weightStart: wLb, goalWeight: gLb, calGoal: a.cal, protGoal: a.prot,
        waterGoal: a.water, why: a.why, canvasUrl: a.canvas, startDate: todayStr(),
      });
      if (wLb) await db.put("weight", { id: todayStr(), date: todayStr(), lb: wLb });
      await award("onboarding", 50, "Welcome to Glow Up", todayStr(), true);
      o.close();
      resolve();
    }
    o.el.querySelector(".ob-next").addEventListener("click", () => {
      const st = steps[i];
      st.save && st.save(body);
      if (i === steps.length - 1) return finish();
      i++; draw();
    });
    o.el.querySelector(".ob-back").addEventListener("click", () => { steps[i].save && steps[i].save(body); if (i) { i--; draw(); } });
    o.el.querySelector(".ob-skip").addEventListener("click", () => { i++; draw(); });
    draw();
  });
}
