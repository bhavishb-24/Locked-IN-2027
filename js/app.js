/* Glow Up 2027: app shell, router, lifecycle (lock, lock-in), service worker. */
import { $, revokeUrls, todayStr, toast } from "./util.js";
import * as db from "./db.js";
import { loadSettings, settings, ensureDefaultHabits, checkBadges } from "./store.js";
import { initTimers } from "./timers.js";
import { showLock, maybeAutoLockIn } from "./views/lock.js";
import { runOnboarding } from "./views/onboarding.js";

import * as home from "./views/home.js";
import * as habits from "./views/habits.js";
import * as gym from "./views/gym.js";
import * as food from "./views/food.js";
import * as you from "./views/you.js";

const TABS = { home, habits, gym, food, you };
const view = () => $("#view");
let cleanup = null;
let lastDay = todayStr();

/** Parse "#/you/journal?x=1" -> {tab:"you", sub:"journal", query:URLSearchParams} */
function parseHash() {
  const raw = location.hash.replace(/^#\/?/, "") || "home";
  const [path, qs] = raw.split("?");
  const [tab, sub] = path.split("/");
  return { tab: TABS[tab] ? tab : "home", sub: sub || "", query: new URLSearchParams(qs || "") };
}

export async function route() {
  const r = parseHash();
  if (cleanup) { try { cleanup(); } catch (e) { console.warn(e); } cleanup = null; }
  revokeUrls();
  document.querySelectorAll("#tabs a").forEach((a) => a.classList.toggle("active", a.dataset.tab === r.tab));
  // Fresh element each route so screen-level event listeners never pile up.
  const old = view();
  const el = old.cloneNode(false);
  old.replaceWith(el);
  el.className = `view view-${r.tab}${r.sub ? " sub" : ""}`;
  try {
    cleanup = (await TABS[r.tab].render(el, r)) || null;
  } catch (e) {
    console.error(e);
    el.innerHTML = `<div class="card"><h3>Something went wrong</h3><p class="muted">${String(e.message || e)}</p></div>`;
  }
  window.scrollTo(0, 0);
}
/** Re-render the current screen in place (keeps scroll position). */
export async function refresh() {
  const y = window.scrollY;
  await route();
  window.scrollTo(0, y);
}
window.glowRefresh = refresh;

/* Lock the app after one minute in the background. */
function lifecycle() {
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      document.body.classList.add("privacy");
    } else {
      document.body.classList.remove("privacy");
      if (settings().pinHash && hiddenAt && Date.now() - hiddenAt > 60000) await showLock();
      if (todayStr() !== lastDay) { lastDay = todayStr(); refresh(); }
      maybeAutoLockIn();
    }
  });
}

async function registerSW() {
  if (!("serviceWorker" in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    reg.addEventListener("updatefound", () => {
      const nw = reg.installing;
      nw && nw.addEventListener("statechange", () => {
        if (nw.state === "installed" && navigator.serviceWorker.controller) toast("Update ready. Reopen the app to use it.");
      });
    });
  } catch (e) {
    console.warn("SW registration failed", e);
  }
}

async function boot() {
  await db.openDB();
  await loadSettings();
  await ensureDefaultHabits();
  initTimers();
  lifecycle();
  registerSW();
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persisted().then((p) => { if (!p) navigator.storage.persist().catch(() => {}); }).catch(() => {});
  }
  if (!settings().onboarded) {
    await runOnboarding();
    await checkBadges();
  } else {
    await showLock();
  }
  document.body.classList.add("ready");
  window.addEventListener("hashchange", route);
  await route();
  maybeAutoLockIn();
}

boot().catch((e) => {
  console.warn("Boot failed", e);
  document.body.classList.add("ready");
  $("#view").innerHTML = `<div class="card" style="margin-top:60px"><h2>Can't open storage</h2>
    <p class="muted">Glow Up keeps everything on this phone, but the browser blocked storage (Private Browsing, or the phone is out of space). Open it from your Home Screen icon in normal mode and try again.</p>
    <button class="btn primary block" onclick="location.reload()">Try again</button></div>`;
});
