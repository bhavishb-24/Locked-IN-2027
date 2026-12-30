/* Small shared view fragments. */
import { esc } from "../util.js";
import { icon } from "../icons.js";
const BACK = icon("back", 22);

/** Top-of-screen header for tab roots. */
export function tabHeader(title, right = "", sub = "") {
  return `<header class="top tab-top"><div class="flex1"><h1>${esc(title)}</h1>${sub ? `<p class="top-sub">${esc(sub)}</p>` : ""}</div><div class="top-right">${right}</div></header>`;
}
/** Header for sub-screens with a back button. */
export function subHeader(title, back = "#/you", right = "") {
  return `<header class="top sub-top"><a class="back" href="${back}" aria-label="Back">${BACK}</a><h1>${esc(title)}</h1><div class="top-right">${right}</div></header>`;
}
export const empty = (emoji, text) => `<div class="empty"><div class="empty-e">${emoji}</div><p>${esc(text)}</p></div>`;

/** Number stepper markup; data-step on the buttons. */
export function stepper(name, value, step, { min = 0, unit = "" } = {}) {
  return `<div class="stepper" data-stepper="${name}" data-step="${step}" data-min="${min}">
    <button type="button" class="st-btn" data-d="-1" aria-label="Decrease">−</button>
    <input class="st-val" inputmode="decimal" type="number" step="any" value="${value}" aria-label="${esc(name)}">
    ${unit ? `<span class="st-unit">${esc(unit)}</span>` : ""}
    <button type="button" class="st-btn" data-d="1" aria-label="Increase">+</button></div>`;
}
/** Wire all steppers inside root; onChange(name, value, el). */
export function wireSteppers(root, onChange = () => {}) {
  root.querySelectorAll("[data-stepper]").forEach((st) => {
    const input = st.querySelector(".st-val");
    const step = Number(st.dataset.step), min = Number(st.dataset.min);
    st.querySelectorAll(".st-btn").forEach((b) => b.addEventListener("click", () => {
      const v = Math.max(min, Math.round(((Number(input.value) || 0) + step * Number(b.dataset.d)) * 100) / 100);
      input.value = v;
      onChange(st.dataset.stepper, v, st);
    }));
    input.addEventListener("input", () => onChange(st.dataset.stepper, Number(input.value) || 0, st));
  });
}
