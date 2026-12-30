/* Food tracker: offline food database search, quantity + unit, custom foods, recents/favorites,
   meal photos, daily calorie ring + macro bars, weekly chart. */
import { esc, todayStr, addDays, fmtDay, sheet, confirmDialog, toast, uid, blobUrl, pickPhoto, round1, $ } from "../util.js";
import { FOODS } from "../data/foods.js";
import * as db from "../db.js";
import { settings, unitsFor, calcFood, macroGoals, dayFood, totals, checkProtein, award, checkBadges } from "../store.js";
import { ring, barChart } from "../charts.js";

const MEALS = [
  { id: "breakfast", name: "Breakfast", e: "🍳" },
  { id: "lunch", name: "Lunch", e: "🍛" },
  { id: "snacks", name: "Snacks", e: "🥜" },
  { id: "dinner", name: "Dinner", e: "🍽️" },
];
function defaultMeal() {
  const h = new Date().getHours() + new Date().getMinutes() / 60;
  return h < 10.5 ? "breakfast" : h < 15 ? "lunch" : h < 18 ? "snacks" : "dinner";
}

async function allFoods() {
  const custom = await db.all("customFoods");
  const showEggs = settings().showEggs;
  return custom.concat(FOODS.filter((f) => showEggs || !f.egg));
}
function search(foods, q) {
  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const scored = [];
  for (const f of foods) {
    const hay = (f.n + " " + f.cat).toLowerCase();
    if (!tokens.every((t) => hay.includes(t))) continue;
    const name = f.n.toLowerCase();
    let score = 0;
    if (name.startsWith(tokens[0])) score += 3;
    if (name.split(/[\s/(),-]+/).some((w) => w.startsWith(tokens[0]))) score += 2;
    if (f.custom) score += 1;
    scored.push([score, f]);
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].n.length - b[1].n.length).slice(0, 60).map((x) => x[1]);
}

export async function render(el, route) {
  let date = route.query.get("d") || todayStr();

  const draw = async () => {
    const s = settings();
    const goals = macroGoals();
    const entries = (await dayFood(date)).sort((a, b) => a.ts - b.ts);
    const t = totals(entries);
    const left = goals.kcal - t.kcal;
    // last 7 days for the weekly chart
    const from = addDays(date, -6);
    const week = await db.range("food", from, date);
    const byDay = {};
    for (const e of week) byDay[e.date] = (byDay[e.date] || 0) + e.kcal;
    const protByDay = {};
    for (const e of week) protByDay[e.date] = (protByDay[e.date] || 0) + e.p;
    const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
    const isToday = date === todayStr();

    el.innerHTML = `
      <header class="top"><h1>Food</h1><div class="date-nav">
        <button class="icon-btn" data-act="prev" aria-label="Previous day">‹</button>
        <span>${isToday ? "Today" : esc(fmtDay(date, { weekday: "short", month: "short", day: "numeric" }))}</span>
        <button class="icon-btn" data-act="next" aria-label="Next day" ${isToday ? "disabled" : ""}>›</button></div></header>
      <section class="food-hero">
        <div class="fh-top">
          <div><p class="fh-l">Daily intake</p><p class="fh-big">${t.kcal.toLocaleString()}<span> kcal</span></p>
            <p class="fh-s">${left >= 0 ? `${left.toLocaleString()} kcal to go` : `${(-left).toLocaleString()} over goal, bulk mode`}</p></div>
          <div class="fh-ring">${ring(t.kcal / goals.kcal, { size: 112, stroke: 12, inner: `<text x="56" y="54" text-anchor="middle" class="ring-t">${Math.round((t.kcal / goals.kcal) * 100)}%</text><text x="56" y="72" text-anchor="middle" class="ring-s">of ${goals.kcal}</text>` })}</div>
        </div>
        ${macroBar("Protein", t.p, goals.p, "prot")}
        ${macroBar("Carbs", t.c, goals.c, "carb")}
        ${macroBar("Fat", t.f, goals.f, "fat")}
      </section>
      <button class="btn food block big-btn" data-act="add">+ Log food</button>
      ${MEALS.map((m) => {
        const list = entries.filter((e) => e.meal === m.id);
        return `<section class="card meal">
          <div class="row between"><h3>${m.name}</h3><div class="row gap-s"><span class="muted small">${Math.round(list.reduce((a, e) => a + e.kcal, 0))} kcal</span>
          <button class="add-btn" data-act="add" data-meal="${m.id}" aria-label="Add to ${m.name}">+</button></div></div>
          ${list.map((e) => `<button class="food-row" data-act="entry" data-id="${e.id}">
            ${e.photoId ? `<img class="food-thumb" data-photo="${e.photoId}" alt="">` : ""}
            <div class="flex1 left"><p class="food-name">${esc(e.name)}</p><p class="muted small">${round1(e.qty)} ${esc(e.unitLabel)} · ${round1(e.p)} g protein</p></div>
            <span class="food-kcal">${e.kcal}</span></button>`).join("") || `<p class="muted small">Nothing logged</p>`}
        </section>`;
      }).join("")}
      <section class="card"><div class="row between"><h3>This week</h3><span class="muted small">calories vs goal</span></div>
        ${barChart(days.map((d) => ({ x: fmtDay(d, { weekday: "narrow" }), y: Math.round(byDay[d] || 0), dim: d !== date })), { goal: goals.kcal, colors: ["#FF8A65", "#BA68C8"] })}
        <div class="row between mt"><h3>Protein</h3><span class="muted small">grams vs ${goals.p} g</span></div>
        ${barChart(days.map((d) => ({ x: fmtDay(d, { weekday: "narrow" }), y: Math.round(protByDay[d] || 0), dim: d !== date })), { goal: goals.p, colors: ["#FF6B6B", "#FF9F0A"], height: 120 })}
      </section>
      <p class="muted small center">Values are standard estimates per serving. Home cooking varies, especially oil and ghee.</p>`;

    // meal photo thumbnails
    for (const img of el.querySelectorAll("[data-photo]")) {
      const b = await db.get("blobs", img.dataset.photo);
      if (b) img.src = blobUrl(b.blob); else img.remove();
    }
  };

  function macroBar(label, v, goal, cls) {
    const pct = Math.min(100, goal ? (v / goal) * 100 : 0);
    return `<div class="macro"><div class="row between"><span>${label}</span><span><b>${Math.round(v)}</b> / ${goal} g</span></div>
      <div class="mbar ${cls}"><i style="width:${pct}%"></i></div></div>`;
  }

  /* ---------- Add food sheet ---------- */
  async function addSheet(meal) {
    const foods = await allFoods();
    const recents = await db.kvGet("foodRecents", []);
    const favs = new Set(await db.kvGet("foodFavs", []));
    const byId = Object.fromEntries(foods.map((f) => [f.id, f]));
    let tab = recents.length ? "recent" : "fav";
    const s = sheet(`<h2>Add to ${esc(MEALS.find((m) => m.id === meal).name)}</h2>
      <input class="search" id="fs-q" type="search" placeholder="Search ${FOODS.length}+ foods: paneer, dal, roti…" autocomplete="off" enterkeyhint="search">
      <div class="seg small" id="fs-tabs"><button data-t="recent">Recent</button><button data-t="fav">Favorites</button><button data-t="custom">+ Custom food</button></div>
      <div id="fs-list" class="fs-list"></div>`, { cls: "tall" });
    const list = s.el.querySelector("#fs-list"), q = s.el.querySelector("#fs-q");
    const row = (f, extra = "") => `<button class="food-row" data-fid="${esc(f.id)}"><div class="flex1 left"><p class="food-name">${esc(f.n)}${favs.has(f.id) ? " ⭐" : ""}</p>
      <p class="muted small">${esc(f.s)} · ${Math.round((f.k * f.sg) / 100)} kcal · ${round1((f.p * f.sg) / 100)} g P${extra}</p></div><span class="chev">›</span></button>`;
    const drawList = () => {
      s.el.querySelectorAll("#fs-tabs button").forEach((b) => b.classList.toggle("on", !q.value && b.dataset.t === tab));
      if (q.value.trim()) {
        const res = search(foods, q.value);
        list.innerHTML = res.map((f) => row(f)).join("") || `<p class="muted">No match. Try another word or add a custom food.</p>`;
      } else if (tab === "recent") {
        list.innerHTML = recents.filter((r) => byId[r.id]).map((r) => row(byId[r.id])).join("") || `<p class="muted">Foods you log show up here.</p>`;
      } else if (tab === "fav") {
        list.innerHTML = [...favs].filter((id) => byId[id]).map((id) => row(byId[id])).join("") || `<p class="muted">Tap ☆ on a food to favorite it.</p>`;
      }
    };
    q.addEventListener("input", drawList);
    s.el.querySelector("#fs-tabs").addEventListener("click", (e) => {
      const b = e.target.closest("[data-t]");
      if (!b) return;
      if (b.dataset.t === "custom") { s.close(); customFoodSheet(meal); return; }
      tab = b.dataset.t; q.value = ""; drawList();
    });
    list.addEventListener("click", (e) => {
      const b = e.target.closest("[data-fid]");
      if (!b) return;
      const f = byId[b.dataset.fid];
      const r = recents.find((x) => x.id === f.id);
      s.close();
      detailSheet(f, { meal, qty: r?.qty ?? 1, unit: r?.unit ?? "serving" });
    });
    drawList();
  }

  /** Quantity/unit/meal picker for one food. For an existing entry pass entry. */
  async function detailSheet(f, { meal, qty = 1, unit = "serving", entry = null }) {
    const favs = new Set(await db.kvGet("foodFavs", []));
    let photo = null, photoId = entry?.photoId || null;
    const units = unitsFor(f).filter((u) => !(f.noGrams && u.id === "g"));
    if (!units.find((u) => u.id === unit)) unit = "serving";
    const s = sheet(`<div class="row between"><h2 class="flex1">${esc(f.n)}</h2>
        <button class="icon-btn fav ${favs.has(f.id) ? "on" : ""}" id="fd-fav" aria-label="Favorite">${favs.has(f.id) ? "★" : "☆"}</button></div>
      <p class="muted small">${esc(f.cat)} · per 100 g: ${Math.round(f.k)} kcal, ${f.p} P / ${f.c} C / ${f.f} F</p>
      <div class="qty-row"><div class="stepper"><button class="st-btn" data-q="-1" aria-label="Less">−</button>
        <input class="st-val" id="fd-qty" type="number" inputmode="decimal" step="any" value="${qty}" aria-label="Quantity">
        <button class="st-btn" data-q="1" aria-label="More">+</button></div>
        <select id="fd-unit" class="select" aria-label="Unit">${units.map((u) => `<option value="${u.id}" ${u.id === unit ? "selected" : ""}>${esc(u.label)}</option>`).join("")}</select></div>
      <div class="macro-grid" id="fd-macros"></div>
      <div class="field"><span>Meal</span><div class="seg small" id="fd-meal">${MEALS.map((m) => `<button data-m="${m.id}" class="${m.id === meal ? "on" : ""}">${m.name}</button>`).join("")}</div></div>
      <button class="btn ghost block" id="fd-photo">${photoId ? "📷 Photo attached (tap to replace)" : "📷 Attach meal photo (optional)"}</button>
      <div class="row gap mt">${entry ? `<button class="btn danger flex1" id="fd-del">Delete</button>` : ""}
      <button class="btn food flex1" id="fd-save">${entry ? "Save" : "Add"}</button></div>`);
    const qEl = s.el.querySelector("#fd-qty"), uEl = s.el.querySelector("#fd-unit");
    const upd = () => {
      const n = calcFood(f, Number(qEl.value) || 0, uEl.value);
      s.el.querySelector("#fd-macros").innerHTML = `<div><b>${n.kcal}</b><span>kcal</span></div><div><b>${n.p}</b><span>protein g</span></div><div><b>${n.c}</b><span>carbs g</span></div><div><b>${n.f}</b><span>fat g</span></div>`;
    };
    s.el.querySelectorAll("[data-q]").forEach((b) => b.addEventListener("click", () => {
      const stepSize = uEl.value === "g" ? 10 : 0.5;
      qEl.value = Math.max(0, round1((Number(qEl.value) || 0) + stepSize * Number(b.dataset.q))); upd();
    }));
    qEl.addEventListener("input", upd);
    uEl.addEventListener("change", () => {
      if (uEl.value === "g" && Number(qEl.value) < 10) qEl.value = Math.round(f.sg);
      else if (uEl.value !== "g" && Number(qEl.value) > 20) qEl.value = 1;
      upd();
    });
    s.el.querySelector("#fd-meal").addEventListener("click", (e) => {
      const b = e.target.closest("[data-m]"); if (!b) return;
      meal = b.dataset.m; s.el.querySelectorAll("#fd-meal button").forEach((x) => x.classList.toggle("on", x === b));
    });
    s.el.querySelector("#fd-fav").addEventListener("click", async (e) => {
      const list = new Set(await db.kvGet("foodFavs", []));
      list.has(f.id) ? list.delete(f.id) : list.add(f.id);
      await db.kvSet("foodFavs", [...list]);
      e.currentTarget.classList.toggle("on", list.has(f.id));
      e.currentTarget.textContent = list.has(f.id) ? "★" : "☆";
    });
    s.el.querySelector("#fd-photo").addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      const b = await pickPhoto({ capture: "environment" });
      if (b) { photo = b; btn.textContent = "📷 Photo attached ✓"; }
    });
    s.el.querySelector("#fd-save").addEventListener("click", async () => {
      const q = Number(qEl.value) || 0;
      if (q <= 0) { toast("Enter a quantity"); return; }
      const n = calcFood(f, q, uEl.value);
      if (photo) { photoId = photoId || uid(); await db.put("blobs", { id: photoId, blob: photo }); }
      const unitLabel = uEl.value === "serving" ? `× ${f.s}` : uEl.options[uEl.selectedIndex].text;
      const id = entry?.id || uid();
      await db.put("food", { id, date, meal, foodId: f.id, name: f.n, qty: q, unit: uEl.value, unitLabel, ...n, photoId, ts: entry?.ts || Date.now() });
      // recents (most recent first, unique)
      const rec = (await db.kvGet("foodRecents", [])).filter((r) => r.id !== f.id);
      rec.unshift({ id: f.id, qty: q, unit: uEl.value });
      await db.kvSet("foodRecents", rec.slice(0, 25));
      if (!entry) await award(`food|${id}`, 2, "Food logged", date, true);
      await checkProtein(date);
      await checkBadges();
      toast(entry ? "Updated" : `Added ${n.kcal} kcal · ${n.p} g protein`, "good");
      s.close(); draw();
    });
    const del = s.el.querySelector("#fd-del");
    if (del) del.addEventListener("click", async () => {
      await db.del("food", entry.id);
      if (entry.photoId) await db.del("blobs", entry.photoId);
      await checkProtein(date);
      s.close(); draw();
    });
    upd();
  }

  function customFoodSheet(meal) {
    const s = sheet(`<h2>Custom food</h2><p class="muted small">Enter values for one serving. It's saved for reuse in search.</p>
      <label class="field"><span>Name</span><input id="cf-n" maxlength="60" placeholder="e.g. Mom's rajma"></label>
      <div class="row gap"><label class="field flex1"><span>Serving</span><input id="cf-s" placeholder="1 bowl" maxlength="24"></label>
      <label class="field flex1"><span>Grams (optional)</span><input id="cf-g" type="number" inputmode="decimal" placeholder="200"></label></div>
      <div class="row gap"><label class="field flex1"><span>Calories</span><input id="cf-k" type="number" inputmode="decimal"></label>
      <label class="field flex1"><span>Protein g</span><input id="cf-p" type="number" inputmode="decimal"></label></div>
      <div class="row gap"><label class="field flex1"><span>Carbs g</span><input id="cf-c" type="number" inputmode="decimal"></label>
      <label class="field flex1"><span>Fat g</span><input id="cf-f" type="number" inputmode="decimal"></label></div>
      <button class="btn food block" id="cf-save">Save & continue</button>`, { cls: "tall" });
    s.el.querySelector("#cf-save").addEventListener("click", async () => {
      const v = (id) => s.el.querySelector(id).value.trim();
      const n = v("#cf-n"), k = Number(v("#cf-k"));
      if (!n || !k) { toast("Name and calories are required"); return; }
      const g = Number(v("#cf-g")) || 0, sg = g || 100, m = 100 / sg;
      const f = { id: "c_" + uid(), n, cat: "Custom", custom: true, s: v("#cf-s") || "1 serving", sg, noGrams: !g,
        k: round1(k * m), p: round1((Number(v("#cf-p")) || 0) * m), c: round1((Number(v("#cf-c")) || 0) * m), f: round1((Number(v("#cf-f")) || 0) * m) };
      await db.put("customFoods", f);
      s.close();
      detailSheet(f, { meal });
    });
  }

  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "prev") { date = addDays(date, -1); draw(); }
    else if (act === "next" && date < todayStr()) { date = addDays(date, 1); draw(); }
    else if (act === "add") addSheet(b.dataset.meal || defaultMeal());
    else if (act === "entry") {
      const entry = await db.get("food", b.dataset.id);
      const foods = await allFoods();
      const f = foods.find((x) => x.id === entry.foodId) || FOODS.find((x) => x.id === entry.foodId) || await db.get("customFoods", entry.foodId);
      if (!f) {
        if (await confirmDialog(`"${entry.name}" is no longer in your food list. Delete this entry?`, { ok: "Delete", danger: true })) { await db.del("food", entry.id); await checkProtein(date); draw(); }
        return;
      }
      detailSheet(f, { meal: entry.meal, qty: entry.qty, unit: entry.unit, entry });
    }
  });
  await draw();
  if (route.query.get("add") === "1") { history.replaceState(null, "", "#/food"); addSheet(defaultMeal()); }
}
