// The small card that follows the pointer over the home globe: the most important figures for one
// country, for the year the globe shows. Numbers come straight from data/web/country/<ISO>.json
// (UNHCR and IDMC series as published). UNHCR and IDMC figures for people displaced inside the country
// are separate rows and are never added. A missing value says "no data", never 0.
import { getJSON } from "./data.js";
import { esc, numHTML, applyNumbers } from "./format.js";

const cache = new Map();
let card = null;
let showing = null;   // iso currently shown
let pinned = false;   // opened by a tap: stays until the next tap elsewhere

// the name inside a sentence ("from the United States"): names.json `p`, the situation titles' rule
let names = {};
const namesReady = getJSON("data/web/names.json").then((n) => { names = n || {}; }).catch(() => {});
/** The country's name for a sentence: "the United States" for "United States"; any other display name as it is. */
export function inSentence(iso, name) {
  const n = names[iso];
  return n && n.p && (n.n === name || n.p.replace(/^the /, "") === name) ? n.p : name;
}

export function loadCountry(iso) {
  if (!cache.has(iso)) cache.set(iso, Promise.all([getJSON(`data/web/country/${iso}.json`).catch(() => null), namesReady]).then(([c]) => c));
  return cache.get(iso);
}

const at = (series, year) => {
  if (!Array.isArray(series)) return undefined;
  const p = series.find((x) => x[0] === year);
  return p ? p[1] : undefined;
};
const val = (v) => (v === undefined || v === null ? '<span class="no-data">no data</span>' : numHTML(v));

function ensure() {
  if (card) return card;
  card = document.createElement("div");
  card.className = "globe-card";
  card.setAttribute("role", "status");          // read out politely when it changes
  card.setAttribute("aria-live", "polite");
  card.hidden = true;
  document.body.append(card);
  document.addEventListener("pointerdown", (e) => {
    if (pinned && !card.contains(e.target) && !e.target.closest?.(".gl-c")) hide();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
  window.addEventListener("scroll", () => { if (!pinned) hide(); }, { passive: true });
  return card;
}

function rows(c, year, name) {
  const from = c?.from || {};
  const hosted = c?.hosted || {};
  const internal = c?.internal || {};
  const out = [
    [`Refugees from ${name} living in other countries`, at(from.refugees, year), "UNHCR count"],
    [`Refugees from other countries living in ${name}`, at(hosted.refugees, year), "UNHCR count"],
    [`Forced from home by conflict, still inside ${name}`, at(internal.idps_idmc_conflict, year), "IDMC count"],
    [`Forced from home by conflict, still inside ${name}`, at(internal.idps_unhcr, year), "UNHCR count · people it protects or assists"],
  ];
  const dis = at(internal.idmc_disaster_new, year);
  if (dis) out.push([`Times people were forced to move by disasters in ${year}`, dis, "IDMC count · moves in the year, not people"]);
  return out;
}

function html(f, year, c) {
  const head = `<div class="globe-card__head"><strong>${esc(f.name)}</strong><span class="muted tabular">${year}</span></div>
    <div class="globe-card__main"><span class="globe-card__big">${val(f.value)}</span>
      <span class="globe-card__src">people from ${esc(inSentence(f.iso, f.name))} forced from home, living in other countries or still inside (UNHCR count)</span></div>`;
  if (c === undefined) return `${head}<p class="small muted globe-card__loading">Loading…</p>`;
  if (c === null) return `${head}<p class="small muted">No more figures for this country.</p>`;
  const r = rows(c, year, inSentence(f.iso, f.name));
  const idmc = r[2][1] !== undefined;
  const unhcr = r[3][1] !== undefined;
  return `${head}
    <dl class="globe-card__rows">${r.map(([k, v, src]) => `<div><dt>${esc(k)}<span class="globe-card__src">${esc(src)}</span></dt><dd>${val(v)}</dd></div>`).join("")}</dl>
    <p class="globe-card__foot">${idmc && unhcr ? "IDMC and UNHCR are never added. " : ""}Counted at the end of ${year}. ${f.touch ? `<a href="country.html?iso=${esc(f.iso)}">Open ${esc(f.name)} &rsaquo;</a>` : "Click for a preview."}</p>`;
}

function place(x, y) {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  if (vw < 600) {               // phones: a sheet at the bottom of the screen
    card.classList.add("globe-card--docked");
    card.style.left = card.style.top = "";
    return;
  }
  card.classList.remove("globe-card--docked");
  const w = card.offsetWidth;
  const h = card.offsetHeight;
  let left = x + 16;
  let top = y + 16;
  if (left + w > vw - 16) left = x - w - 16;
  if (top + h > vh - 16) top = y - h - 16;
  card.style.left = `${Math.round(Math.max(16, left))}px`;
  card.style.top = `${Math.round(Math.max(16, top))}px`;
}

/** Show (or move) the card for a country. `year` is the year the globe currently shows. */
export async function showCountryCard(f, year) {
  ensure();
  pinned = f.touch;
  if (showing !== `${f.iso}:${year}:${f.touch}`) {
    showing = `${f.iso}:${year}:${f.touch}`;
    card.innerHTML = html(f, year, undefined);
    card.hidden = false;
    applyNumbers(card);
    const c = await loadCountry(f.iso);
    if (showing !== `${f.iso}:${year}:${f.touch}`) return;     // the pointer moved on
    card.innerHTML = html(f, year, c);
    applyNumbers(card);
  }
  card.hidden = false;
  place(f.x, f.y);
}

export function hideCountryCard(force = false) {
  if (force || !pinned) hide();
}

function hide() {
  if (!card) return;
  card.hidden = true;
  showing = null;
  pinned = false;
}
