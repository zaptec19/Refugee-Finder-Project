// Situation page: header, step rail, mini globe and the ten steps (walkthrough screens 3 to 12).
import { MAP_SOURCE, NOT_SEPARATE, PART_OF, NO_SHAPE } from "./config.js";
import { initPage, setTopic } from "./layout.js";
import { buildAuto, retarget } from "./auto-situation.js";
import { getJSON, getOptionalJSON, sources as loadSources, glossary as loadGlossary, measures as loadMeasures } from "./data.js";
import { esc, fmt, fmtPct, numHTML, pctHTML, fillTemplate, applyNumbers } from "./format.js";
import { reducedMotion } from "./motion.js";
import { arriveMorph } from "./morph.js";
import { icon, pinButton } from "./icons.js";
import { renderMiniGlobe } from "./minimap.js";
import { figuresFor } from "./map-figures.js";
import { chartBlock, Plot, base, C, MEASURE_COLOR, yearAt, MARGIN, inkOf, isolatedMarks, gapped } from "./charts.js";
import { openPopover, openPanel, bindGlossary } from "./popouts.js";
import { openSide } from "./popout.js";
import { ageSexBlock } from "./agesex.js";
import { traceContext, openTrace as openTraceIn, linkNumbers, LABEL } from "./trace.js";
import { pin, syncPins } from "./collection.js";
import { cite, referenceList, loadCiteEngine } from "./cite.js";
import { REVIEW, reviewNote, unverifiedTag } from "./review.js";
import { citeNumbering, markerHTML, citedListHTML, fillCitations, wireCitations, jumpTo } from "./citations.js";

export const STEPS = [
  ["brief", "Brief"], ["key_numbers", "Key numbers"], ["over_time", "Over time"],
  ["where_people_are", "Where people are"], ["inside_outside", "Inside the country or abroad"],
  ["compare", "Compare sources"], ["context", "Context"], ["other_angles", "Other angles"],
  ["limitations", "Limitations"], ["sources", "Sources & reading"],
];
const anchor = (k) => k.replace(/_/g, "-");
const TYPE_LABEL = { pair: "Situation", named: "Situation", origin: "Group", idp: "Internal displacement" };
const CORRELATION = "Shows timing and patterns, not proven causes.";

let S;            // situation
let SRC = {};     // sources by id
let MEAS = {};    // measures by id
let GLOSS = [];
let REFS = {};    // readings by id
let CITES = null; // the page's one source numbering (from the brief), see citations.js
let CTX;          // trace helpers for this situation (js/trace.js)

initPage({ page: "situation" });
document.body.classList.add("page-situation");
// Coming from the home page, stand-ins of the clicked title and the globe morph into the real ones (js/morph.js).
const morph = arriveMorph();
const ready = main().catch((e) => {
  if (e.status !== 404) console.error(e);        // an id we don't know is a message on the page, not an error
  document.getElementById("main").innerHTML = `<div class="page"><div class="empty-state" style="margin-top:48px">
    <h3>We couldn't open this situation</h3><p class="muted">${esc(e.status === 404 ? "There is no situation with this id." : e.message)}</p>
    <p><a href="index.html">Back to search</a> · <a href="request.html">Request data</a></p></div></div>`;
});
ready.then(() => morph.land());

async function main() {
  const params = new URLSearchParams(location.search);
  const id = (params.get("id") || "lka-ind").toLowerCase();
  const askedMeasure = params.get("m");
  const [briefIds, index] = await Promise.all([
    getOptionalJSON("data/briefs/index.json").then((x) => x || []), getJSON("data/web/situations.json")]);
  const isBuilt = index.some((x) => x.id === id);     // only built pages have a file (no 404 for the others)
  const [built, srcList, glossary, measures, refs, brief] = await Promise.all([
    isBuilt ? getOptionalJSON(`data/web/situation/${encodeURIComponent(id)}.json`) : null, loadSources(), loadGlossary(), loadMeasures(),
    getJSON("data/web/references.json"),
    briefIds.includes(id) ? getOptionalJSON(`data/briefs/${encodeURIComponent(id)}.json`) : null,
  ]);
  MEAS = Object.fromEntries(measures.map((x) => [x.id, x]));
  // every origin-host pair and every <country>-idp has a page: the built one, or one built here from UNHCR's rows
  let s = built;
  if (!s) s = await buildAuto(id, { MEAS, measure: askedMeasure });
  else if (askedMeasure && askedMeasure !== s.main_measure) await retarget(s, askedMeasure, MEAS);   // at the people type asked about
  S = s;
  SRC = Object.fromEntries(srcList.map((x) => [x.id, x]));
  REFS = Object.fromEntries(refs.map((x) => [x.id, x]));
  CITES = citeNumbering({ brief, S, SRC, REFS });
  GLOSS = glossary;
  CTX = traceContext(S, SRC, MEAS, GLOSS);
  document.title = `${s.title} · Refugee Finder`;
  const steps = STEPS.filter(([k]) => s.steps?.[k] !== false);

  const mainEl = document.getElementById("main");
  mainEl.innerHTML = `
    <div class="page">
      <div class="sit">
        <nav class="sit__rail rail" aria-label="Steps on this page">
          <p class="rail__title">On this page</p>
          <ol>${steps.map(([k, l]) => `<li><a href="#${anchor(k)}" data-step="${k}">${l}</a></li>`).join("")}</ol>
        </nav>
        <header class="sit__head">${headHTML()}</header>
        <aside class="sit__side">
          <figure class="mini-globe" id="mini-globe" aria-busy="true" style="margin:0"><div style="aspect-ratio:1"></div></figure>
        </aside>
        <div class="sit__main">
          ${steps.map(([k, l], i) => `<section class="step" id="${anchor(k)}" aria-labelledby="h-${k}">
              <div class="step__head"><h2 class="step__title" id="h-${k}" tabindex="-1">${l}</h2></div>
              <div class="step__body" data-body="${k}"></div></section>`).join("")}
        </div>
      </div>
    </div>`;

  // the top bar's search box shows this page's title (a built pair page is tagged "Pair")
  setTopic({ title: document.getElementById("sit-title")?.textContent.trim() || S.title, type: S.auto ? "Pair" : "Situation",
    heading: document.getElementById("sit-title") });
  const render = {
    brief: () => briefHTML(brief), key_numbers: keyNumbers, over_time: overTime, where_people_are: wherePeople,
    inside_outside: insideOutside, compare: compareSources, context, other_angles: otherAngles,
    limitations: limitationsHTML, sources: sourcesHTML,
  };
  for (const [k] of steps) {
    const body = mainEl.querySelector(`[data-body="${k}"]`);
    try {
      const out = render[k](body);
      if (typeof out === "string") body.innerHTML = out;
    } catch (e) {
      console.error(k, e);
      body.innerHTML = `<p class="muted">This step could not be shown.</p>`;
    }
  }
  applyNumbers(mainEl);
  // numbers in the brief, chart titles and summaries open their source trace too
  mainEl.querySelectorAll("#brief-body, .chart__title, .step__lede, .split, .cbar__parts, .lim__detail")
    .forEach((el) => linkNumbers(el, CTX, openTrace));
  bindGlossary(mainEl, GLOSS);
  wirePins(mainEl);
  syncPins(mainEl);
  wireCitations(mainEl, CITES);
  wireLimitLinks(mainEl);
  setupRail();

  const hosts = s.type === "named" ? s.hosts : s.host_iso3 ? [s.host_iso3] : [];
  // Western Sahara and Kosovo are not separate areas on India's official map: say so, with whose figures these are
  const figSrc = SRC[s.series?.[s.main_measure]?.[0]?.source_id]?.short || "UNHCR";
  // France's overseas regions and Svalbard have no shape of their own: France (Norway) is highlighted, with a note
  const partIso = [s.origin_iso3, ...hosts].find((i) => PART_OF[i]);
  const partName = partIso === s.origin_iso3 ? s.origin_name : (s.hosts_latest || []).find((x) => x.host_iso3 === partIso)?.name || s.host_name || partIso;
  const missingNote = NOT_SEPARATE[s.origin_iso3] ? MAP_SOURCE.notSeparate(NOT_SEPARATE[s.origin_iso3], figSrc)
    : partIso ? MAP_SOURCE.partOf(partName, PART_OF[partIso].name, figSrc)
    : NO_SHAPE[s.origin_iso3] ? MAP_SOURCE.noShape(NO_SHAPE[s.origin_iso3], figSrc) : "";
  const mini = renderMiniGlobe(document.getElementById("mini-globe"), {
    origin: s.origin_iso3, hosts, originName: NOT_SEPARATE[s.origin_iso3] || s.origin_name, missingNote,
    figures: figuresFor(s, MEAS, SRC),         // the hover tooltips: role and figure for the origin and hosts
    // click (or Enter/Space) opens the larger map in a pop-out; the module loads only when asked for
    onExpand: (btn) => import("./map-dialog.js").then((m) => m.openMapDialog({ S: s, MEAS, SRC, trigger: btn, pinItem: mapItem(), missingNote })),
    hostNames: s.type === "named" ? hosts.map((h) => s.hosts_latest.find((x) => x.host_iso3 === h)?.name || h) : [s.host_name].filter(Boolean),
  }).then(() => {
    const fig = document.getElementById("mini-globe");
    fig.removeAttribute("aria-busy");
    if (!fig.querySelector("svg")) return;          // no map drawn (only the note): nothing to pin
    // the map can be pinned: its citation is Natural Earth (the borders), plus the source of its figures
    fig.insertAdjacentHTML("beforeend", `<div class="mini-globe__pin">${pinButton({ key: mapItem().key, label: `the map of ${s.title}` })}</div>`);
    const pb = fig.querySelector(".mini-globe__pin .pin-btn");
    pb.addEventListener("click", () => pin(mapItem(), pb));
    syncPins(fig);
  })
    .catch((e) => { console.error(e); document.getElementById("mini-globe").innerHTML = '<p class="small muted">Map could not load.</p>'; });
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
  else if (askedMeasure && !S.not_recorded) document.getElementById("key-numbers")?.scrollIntoView();
  requestAnimationFrame(() => { revealSteps(); countUp(mainEl.querySelector('[data-body="key_numbers"]')); });
  // get citations ready in the background: load citation-js, then build the APA engine once while the page is idle
  // (the first citation in a style is several hundred ms of blocking work; after that it is instant)
  setTimeout(() => {
    const warm = () => cite(SRC["unhcr-pop-2026"]?.csl, "apa").catch(() => {});
    loadCiteEngine().then(() => (window.requestIdleCallback ? requestIdleCallback(warm, { timeout: 5000 }) : setTimeout(warm, 500)));
  }, 2000);
  await Promise.race([mini, new Promise((r) => setTimeout(r, 1200))]);   // the morph lands on the drawn mini globe
}

// =================================================================== helpers
const place = () => CTX.place();

/** The situation's map as a collection item: cited as Natural Earth (the borders), with the figures' source too. */
function mapItem() {
  const figId = S.type === "idp" ? S.series?.[S.main_measure]?.[0]?.source_id || "idmc-conflict-2026" : "unhcr-pop-2026";
  const ne = SRC["natural-earth"];
  return {
    kind: "map", key: `map:${S.id}`, label: `Map: ${S.title}`, what: `Map: ${S.title} (origin and host countries)`,
    place: place(), year: S.years?.[1], source_short: `Natural Earth; ${SRC[figId]?.short || ""}`.replace(/; $/, ""),
    source_label: `${MAP_SOURCE.credit}; figures: ${SRC[figId]?.short || ""}`, release: `Natural Earth ${MAP_SOURCE.release}, India point of view`,
    csl: ne?.csl, csls: [SRC[figId]?.csl].filter(Boolean),
    situation_id: S.id, situation_title: S.title, url: `situation.html?id=${S.id}`,
  };
}
const hostName = (iso) => CTX.hostName(iso);
const srcShort = (id) => SRC[id]?.short || id;
const series = (k) => S.series?.[k] || [];
const yearsRange = (pts) => (pts.length ? [pts[0].year, pts[pts.length - 1].year] : null);
const plainTitle = (t) => fillTemplate(t, { plain: true });

function sourceLine(ids, extra = "") {
  const uniq = [...new Set(ids)].filter(Boolean);
  return `Source: ${uniq.map((id) => `${esc(SRC[id]?.organisation?.split(" (")[0] || id)}, ${esc(SRC[id]?.dataset?.split(":")[0] || "")} (${esc(SRC[id]?.release?.split(" (")[0] || "")})`).join("; ")}${extra ? `. ${extra}` : ""}`;
}

// Labels, collection items and the source trace live in js/trace.js (the collection page uses them too).
const point = (...a) => CTX.point(...a);
const pointLabel = (...a) => CTX.pointLabel(...a);
const itemFromPoint = (pt) => CTX.itemFromPoint(pt);
/** Open "Where this number comes from". `origin` is where it opens from: { el, flyFrom, focusEl, rect }. */
function openTrace(pt, origin = {}) {
  return openTraceIn(pt, origin, CTX);
}

// =================================================================== header
function headHTML() {
  const shorts = [];
  for (const d of S.datasets) {
    const sh = SRC[d]?.short;
    if (sh && !shorts.includes(sh) && sh !== "UN M49") shorts.push(sh);
  }
  const nRead = S.reading?.length || 0;
  const years = S.years ? `${S.years[0]} to ${S.years[1]}` : "years not known";
  return `
    <h1 class="sit-title" id="sit-title">${esc(S.title)}</h1>
    <p class="sit-meta"><span>${TYPE_LABEL[S.type] || "Situation"}</span><span class="sep" aria-hidden="true">·</span>
      <span class="tabular">${years}</span><span class="sep" aria-hidden="true">·</span><span>${esc(S.region || "")}</span>
    </p>
    <div class="sit-badges" aria-label="Sources used">
      ${shorts.map((sh) => `<a class="badge" href="#sources">${esc(sh)}</a>`).join("")}
      ${nRead ? `<a class="badge" href="#sources">+ readings (${nRead})</a>` : ""}
    </div>
    ${S.note ? `<p class="sit-note small muted">${esc(S.note)}</p>` : ""}
    ${S.auto ? `<p class="auto-label small">${icon("info", { size: 14 })}<span>Built straight from UNHCR's data. No written summary yet.</span></p>` : ""}
    ${S.not_recorded ? `<p class="zero-note small">${esc(S.series?.[S.main_measure]?.[0]?.note || S.key_numbers?.[0]?.note || "")}</p>` : ""}`;
}

// =================================================================== 3 brief
function briefHTML(brief) {
  // every brief that passed the automatic checks is live; one that failed them (or was held back) is "coming soon"
  if (!brief || brief.status === "failed_check" || brief.status === "needs_rewrite") {
    return `<div class="empty-state">
      <h3>Brief coming soon</h3>
      <p class="muted" style="margin:0">A plain-language summary (what happened, why people moved, when and how) has not been written for this situation yet.
      The numbers below still work, and every one of them links to its source.</p></div>`;
  }
  const srcs = brief.sources || [];
  const marker = (ids) => (ids || []).map((id) => markerHTML(CITES, id)).join("");
  const part = (p) => {
    const v = brief[p];
    if (!v) return "";
    const sentences = Array.isArray(v) ? v : [{ text: v, source_ids: brief.part_sources?.[p] || srcs.slice(0, 1) }];
    // each sentence has an id, so "Cited in" in Sources & reading can jump back to it
    const one = (x, i) => `<span class="brief__s" id="brief-${p}-${i}">${liveNumbers(x.text, brief.numbers)}${marker(x.source_ids)}</span>`;
    const rest = sentences.slice(1);
    return `<div class="brief__k">${p.toUpperCase()}</div><div class="brief__v">${one(sentences[0], 0)}${rest.length
      ? ` <span class="brief__rest" hidden>${rest.map((x, i) => one(x, i + 1)).join(" ")}</span>` : ""}</div>`;
  };
  const srcNames = [...new Set(srcs.map((id) => (SRC[id]?.short || REFS[id]?.authors || id).replace(/^Government of /, "Govt. of ")))];
  // rule 11: only ever "Written with AI from [sources]", whatever the brief file holds (never a model name, a
  // writer, a checking status or a checking notice)
  const label = `Written with AI from ${esc(srcNames.join(", ") || "the data")}`;
  const more = brief.more ? `<details class="brief__more"><summary>Read more</summary><div class="brief__v">${esc(brief.more)}</div></details>` : "";
  const anyRest = ["what", "why", "when", "how"].some((p) => Array.isArray(brief[p]) && brief[p].length > 1);
  return `<div class="brief" id="brief-body">${["what", "why", "when", "how"].map(part).join("")}</div>${more}
    ${anyRest ? `<button class="linklike brief__toggle" type="button" aria-expanded="false" aria-controls="brief-body"
      onclick="const open=this.getAttribute('aria-expanded')!=='true';this.setAttribute('aria-expanded',open);this.textContent=open?'Show less ⌃':'Read more ⌄';document.querySelectorAll('#brief-body .brief__rest').forEach(e=>e.hidden=!open)">Read more ⌄</button>` : ""}
    <p style="margin-top:16px"><span class="brief-label" data-brief-label>${icon("info", { size: 14 })}${label}</span></p>
    <p class="small muted brief__sources">Sources: ${CITES.order.map((id) => markerHTML(CITES, id, { withName: true })).join(" · ")}</p>`;
}

/** Brief text with its counts turned into live numbers (so the Indian / international switch reaches them).
 *  Years (1900-2099 without separators) and decimals are left as written. */
function liveNumbers(text, counts = []) {
  const known = new Set(counts);
  return String(text).split(/(\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?)/).map((part, i) => {
    if (i % 2 === 0) return esc(part);
    if (part.includes(".")) return esc(part);
    const n = Number(part.replace(/,/g, ""));
    if (known.has(n)) return numHTML(n);
    const isYear = !part.includes(",") && /^(19|20)\d{2}$/.test(part);
    return isYear || n < 1000 ? esc(part) : numHTML(n);
  }).join("");
}

// =================================================================== 4-5 key numbers + explainer
function termFor(label) {
  for (const g of GLOSS) {
    const w = g.term.split(" (")[0];
    for (const cand of [w + "s", w]) {
      const re = new RegExp(`\\b${cand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (re.test(label)) return esc(label).replace(re, (x) => `<span class="term" tabindex="0" data-term="${g.id}">${x}</span>`);
    }
  }
  return esc(label);
}

/** "Refugees from Sri Lanka in India, 2025: 89,507. See where this number comes from" (value in the selected format). */
const knAria = (kn) => `${kn.label}: ${kn.unit === "percent" ? fmtPct(kn.value) : fmt(kn.value)}. See where this number comes from`;

function keyNumbers(el) {
  if (!S.key_numbers.length) return `<p class="muted">No key numbers for this situation.</p>`;
  const pts = S.key_numbers.map((kn) => ({ ...kn, label: kn.label, unit: kn.unit, value: kn.value }));
  el.innerHTML = `<div class="card-grid">${pts.map((kn, i) => {
    const value = kn.unit === "percent" ? pctHTML(kn.value) : numHTML(kn.value);
    const item = itemFromPoint({ ...kn, label: `${kn.label}${kn.label.includes(String(kn.year)) ? "" : ` (${kn.year})`}` });
    return `<article class="card kn" aria-labelledby="kn-${i}">
      <div class="kn__label" id="kn-${i}">${termFor(kn.label)}</div>
      <span class="kn__help"><button class="help-btn" type="button" data-explain="${i}" aria-label="What does this number mean?" aria-haspopup="dialog">?</button></span>
      <button class="kn__value" type="button" data-trace="${i}" aria-label="${esc(knAria(kn))}">${value}<span class="kn__trace" aria-hidden="true">${icon("trace", { size: 16 })}</span></button>
      <div class="kn__sub">${esc(kn.sub)}${kn.unit === "movements" ? " · counts movements, not people" : ""}</div>
      <div class="kn__foot">
        ${pinButton({ key: item.key, label: `${kn.label}${kn.label.includes(String(kn.year)) ? "" : ` (${kn.year})`}`, attrs: `data-pin-idx="${i}"` })}
      </div>
    </article>`;
  }).join("")}</div>`;
  el._items = pts.map((kn) => ({ ...itemFromPoint({ ...kn, label: `${kn.label}${kn.label.includes(String(kn.year)) ? "" : ` (${kn.year})`}` }), what: whatOf(kn) }));
  el.querySelectorAll("[data-trace]").forEach((b) => b.addEventListener("click", (e) => {
    e.preventDefault();
    const kn = pts[+b.dataset.trace];
    const card = b.closest(".kn").querySelector(".kn__value");
    openTrace(CTX.keyNumberPoint(kn), { el: card, flyFrom: card.querySelector("[data-num], [data-pct]"), focusEl: b });
  }));
  // the number's name says the value in the selected format, so it is re-made when the format changes
  if (!el._ariaSync) {
    el._ariaSync = true;
    document.addEventListener("numfmt-change", () => el.querySelectorAll(".kn__value[data-trace]").forEach((b) => {
      const kn = el._pts?.[+b.dataset.trace]; if (kn) b.setAttribute("aria-label", knAria(kn));
    }));
  }
  el._pts = pts;
  el.querySelectorAll("[data-explain]").forEach((b) => b.addEventListener("click", () => openExplainer(pts[+b.dataset.explain], b)));
  el.querySelectorAll("[data-pin-idx]").forEach((b) => b.addEventListener("click", () => pin(el._items[+b.dataset.pinIdx], b)));
}

/** "What it measures" for the collection table (the year has its own column). */
function whatOf(kn) {
  const subject = S.type === "pair" || S.type === "origin" ? S.title : S.type === "named" ? S.title : `People displaced inside ${S.origin_name}`;
  if (kn.unit === "percent") return kn.label.startsWith("Share of all") ? kn.label : `${kn.label}: share of ${S.title.split(",")[0]}`;
  if (kn.label.startsWith("Highest on record")) return `Highest on record, ${subject}`;
  if (kn.label.startsWith("In ")) return `${subject}, first year in the data`;
  if (S.type === "named" || S.type === "idp") return kn.label.replace(/, \d{4}$/, "");
  return subject;
}

function openExplainer(kn, anchorEl) {
  const e = kn.explainer || {};
  const fillN = (t) => fillTemplate({ text: t || "", nums: kn.nums || [] });
  const html = `<div class="explain explain--side">
      <h3 class="explain__h">${esc(kn.label)}</h3>
      <h4>What is counted</h4><p>${fillN(e.counted)}</p>
      <h4>Type of figure</h4><p>${esc(e.type)}</p>
      <h4>Not included</h4><p>${esc(e.not_included || "Not stated.")}</p>
      <h4>How reliable</h4><p>${esc(e.reliability || "Not stated.")}</p>
      ${e.reliability_sources?.length ? `<p class="small muted">Source: ${esc(e.reliability_sources.map(srcLabel).join("; "))}</p>` : ""}
      ${reviewNote(e.to_check)}
      <p><a href="learn.html#stocks-flows">Learn: stocks vs flows &rsaquo;</a></p></div>`;
  openSide({
    kind: "explain", title: "What this number means", announce: "Explanation opened beside the page", key: `explain:${kn.label}`,
    origin: { el: anchorEl },
    render: (body) => { body.innerHTML = html; applyNumbers(body); },
  });
}

// =================================================================== 6 over time
function mainLines() {
  if (S.type === "idp") {
    return [["idps_idmc_conflict", "IDMC count"], ["idps_unhcr", "UNHCR count"]]
      .filter(([k]) => series(k).length).map(([k, lab]) => ({ key: k, label: lab, color: C.idp, dash: k === "idps_unhcr" ? "4,3" : null, pts: series(k) }));
  }
  if (S.type === "named") {
    return Object.entries(S.series.by_host || {}).map(([h, pts], i) => ({ key: `host:${h}`, measure: S.main_measure, label: hostName(h), color: i ? C.oip : C.refugees, pts }));
  }
  return [{ key: S.main_measure, measure: S.main_measure, label: LABEL[S.main_measure], color: MEASURE_COLOR[S.main_measure] || C.refugees, pts: series(S.main_measure) }];
}

function overTime(el) {
  const lines = mainLines().filter((l) => l.pts.length);
  if (!lines.length) return `<p class="muted">No yearly figures for this situation.</p>`;
  const all = lines.flatMap((l) => l.pts.map((p) => ({ ...p, line: l.label, key: l.key })));
  const yrs = all.map((p) => p.year);
  const domain = [Math.min(...yrs, ...eventYears()), Math.max(...yrs)];
  const conflictYears = [...new Set(S.conflict.map((c) => c.year))].filter((y) => y >= domain[0] - 0 && y <= domain[1]);
  const conf = conflictBands(conflictYears, domain);
  const single = lines.length === 1;
  const title = S.headlines?.over_time ? fillTemplate(S.headlines.over_time) : esc(S.title);
  const gapNote = S.headlines?.over_time?.gap_note;
  const zeroNote = S.headlines?.over_time?.zero_note;    // UNHCR 0s the title passes over ("0 or no report")
  const counts = countChanges(domain);
  // the title is at its point or length limit and leaves out a big swing: say so (the chart shows it)
  const swingsNote = S.headlines?.over_time?.more_swings ? MORE_SWINGS : "";
  const host = document.createElement("div");
  el.append(host);
  chartBlock(host, {
    id: `${S.id}-over-time`, filename: `${S.id}_over_time`, title,
    titleNote: [gapNote, ...(zeroNote ? [{ cls: "chart__title-note--zero", html: esc(zeroNote) }] : []), ...counts.map((c) => ({ cls: "chart__title-note--count",
      html: `Who is counted changed in ${c.year}. <a href="#${c.id}" class="lim-link" data-lim="${c.id}">See Limitations</a>.` })),
      ...(swingsNote ? [{ cls: "chart__title-note--swings", html: esc(swingsNote) }] : [])],
    summary: `${plainTitle(S.headlines?.over_time || S.title)}.${gapNote ? ` ${gapNote}` : ""}${zeroNote ? ` ${zeroNote}` : ""}${counts.map((c) => ` Who is counted changed in ${c.year}.`).join("")}${swingsNote ? ` ${swingsNote}` : ""} Line chart of ${lines.map((l) => l.label).join(" and ")}, ${domain[0]} to ${domain[1]}.`,
    source: sourceLine(lines.flatMap((l) => l.pts.map((p) => p.source_id)), conflictYears.length ? "Conflict years: UCDP/PRIO Armed Conflict Dataset v26.1" : ""),
    pin: { key: `chart:${S.id}:over_time` },
    draw: (w) => {
      const wrap = document.createElement("div");
      const evs = S.events.map((e, i) => ({ i, y: parseInt(e.date, 10) })).filter((e) => e.y >= domain[0] && e.y <= domain[1]);
      const marks = [
        // UCDP conflict years: soft bands behind everything, darker for war years (1,000+ deaths)
        ...(conf.bands.length ? [Plot.rect(conf.bands, { x1: "x1", x2: "x2", fill: (d) => (d.war ? "var(--conf-war)" : "var(--conf-minor)"), title: "title", className: "conf-bands" })] : []),
        // each event's year: a faint dotted line through the chart, down to its marker under the axis
        ...evs.map((e) => Plot.ruleX([e.y], { stroke: "var(--line-strong)", strokeOpacity: 0.5, strokeDasharray: "2,3", insetBottom: -MARGIN.bottom, className: `ev-rule-${e.i}` })),
        // a change in who is counted (a team limitation with explains_change): a thin dotted line at the year, labelled
        ...counts.flatMap((c) => [
          Plot.ruleX([c.year], { stroke: "var(--muted)", strokeWidth: 1, strokeDasharray: "1,3", className: "count-rule" }),
          Plot.text([c.year], { x: (d) => d, frameAnchor: "top", text: () => "Counting change", textAnchor: "end", dx: -4, dy: 2,
            lineAnchor: "top", fill: "var(--muted)", fontSize: 11, className: "count-label" })]),
        Plot.ruleY([0], { stroke: "var(--line-strong)" }),
        ...(single ? [Plot.areaY(gapped(lines[0].pts), { x: "year", y1: 0, y2: "value", fill: lines[0].color, fillOpacity: 0.14, curve: "linear" })] : []),
        ...lines.map((l) => Plot.lineY(gapped(l.pts), { x: "year", y: "value", stroke: l.color, strokeWidth: 2, strokeDasharray: l.dash || null })),
        ...isolatedMarks(lines),                // a one-year series (or a lone year) shows as a labelled dot
        ...lines.map((l) => Plot.text([l.pts[l.pts.length - 1]], { x: "year", y: "value", text: () => l.label, dx: 8, textAnchor: "start", fill: inkOf(l.color), fontWeight: 500, lineWidth: w < 520 ? 6 : 16, className: "end-label" })),
        Plot.ruleX(all, Plot.pointerX({ x: "year", className: "crosshair" })),
        Plot.dot(all, Plot.pointerX({ x: "year", y: "value", r: 5, fill: (d) => lines.find((l) => l.key === d.key).color, className: "pt-hover" })),
        Plot.tip(all, Plot.pointerX({ x: "year", y: "value", title: (d) => `${d.line}, ${d.year}\n${fmt(d.value)}${d.note ? `\n${d.note}` : ""}\nClick for the source` })),
      ];
      const p = Plot.plot({ ...base(w, 300), x: { ...base(w).x, domain }, y: { ...base(w).y, domain: [0, Math.max(...all.map((d) => d.value)) * 1.08] }, marks });
      p.style.cursor = "pointer";
      p.addEventListener("click", (e) => {
        const y = yearAt(p, e);
        // the highlighted dot under the pointer (Plot draws it for the hovered year)
        const dot = [...p.querySelectorAll("circle")].map((c) => c.getBoundingClientRect())
          .sort((r1, r2) => Math.hypot(r1.x - e.clientX, r1.y - e.clientY) - Math.hypot(r2.x - e.clientX, r2.y - e.clientY))[0];
        const at = dot?.width ? dot : { left: e.clientX - 5, top: e.clientY - 5, width: 10, height: 10, right: e.clientX + 5, bottom: e.clientY + 5 };
        const fig = p.closest(".chart");
        fig?.setAttribute("tabindex", "-1");
        const line = lines.length === 1 ? lines[0] : null;
        const target = (line ? [line] : lines).map((l) => l.pts.find((q) => q.year === y)).find(Boolean);
        if (target) {
          const l = lines.find((x) => x.pts.includes(target));
          const hostIso = l.key.startsWith("host:") ? l.key.slice(5) : null;
          const host = fig?.querySelector(".chart__body");
          const at2 = () => {
            const pl = [...(host?.querySelectorAll("svg, figure") || [])].find((x) => typeof x.scale === "function");
            if (!pl) return null;
            const sx = pl.scale("x"), sy = pl.scale("y");
            const svg = pl.tagName.toLowerCase() === "svg" ? pl : pl.querySelector("svg");
            const hr = host.getBoundingClientRect(), sr = svg.getBoundingClientRect();
            return { x: sr.left - hr.left + sx.apply(y), y: sr.top - hr.top + sy.apply(target.value) };
          };
          openTrace(point(target, l.measure || l.key, pointLabel(l.measure || l.key, y, hostIso), { place: hostIso ? l.label : undefined, hostIso: hostIso || undefined }),
            { rect: at, focusEl: fig, flyFrom: { rect: at, fontSize: 12, text: fmt(target.value) }, hl: host ? { host, at: at2 } : undefined });
        }
      });
      wrap.append(p, eventsStrip(w, domain));
      if (conf.bands.length) wrap.insertAdjacentHTML("beforeend", conf.key);
      return wrap;
    },
    table: {
      columns: [{ key: "year", label: "Year", type: "year" }, ...lines.map((l) => ({ key: l.key, label: l.label, type: "num" })),
        { key: "ucdp", label: "UCDP armed conflict", type: "text" }, { key: "source", label: "Source", type: "text" }],
      rows: [...new Set(yrs)].sort((a, b) => a - b).map((y) => {
        const r = { year: y, ucdp: conf.of(y), source: srcShort(lines[0].pts[0].source_id) };
        for (const l of lines) r[l.key] = l.pts.find((q) => q.year === y)?.value ?? null;
        r.raw_ref = lines[0].pts.find((q) => q.year === y)?.raw_ref ?? null;
        return r;
      }),
    },
    onTrace: (row, t) => {
      const l = lines[0];
      const p = l.pts.find((q) => q.year === row.year);
      if (p) openTrace(point(p, l.measure || l.key, pointLabel(l.measure || l.key, row.year)), { el: t, flyFrom: t.querySelector("[data-num]") });
    },
  });
  // the correlation note only where the chart puts conflict years or events next to displacement
  const showsContext = conflictYears.length > 0 || S.events.some((e) => { const y = parseInt(e.date, 10); return y >= domain[0] && y <= domain[1]; });
  if (showsContext) el.insertAdjacentHTML("beforeend", `<p class="note">${icon("info", { size: 16 })}<span>${CORRELATION} Displacement (${esc(srcShort(lines[0].pts[0].source_id))}) and events come from separate sources. <a href="learn.html#correlation">Why?</a></span></p>`);
  el.addEventListener("click", (e) => { if (e.target.closest?.(".ev")) onEventClick(e); });
  el.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.closest?.(".ev")) { e.preventDefault(); onEventClick(e); } });
  el.addEventListener("pointerover", (e) => { const g = e.target.closest?.(".ev"); if (g && e.pointerType !== "touch") showEventTip(g); });
  el.addEventListener("pointerout", (e) => { const g = e.target.closest?.(".ev"); if (g && !g.contains(e.relatedTarget)) hideEventTip(); });
  el.addEventListener("focusin", (e) => { const g = e.target.closest?.(".ev"); if (g) showEventTip(g); });
  el.addEventListener("focusout", (e) => { if (e.target.closest?.(".ev")) hideEventTip(); });
  addEventListener("scroll", hideEventTip, { passive: true });
}

function eventYears() {
  return S.events.map((e) => parseInt(e.date, 10)).filter(Boolean);
}

/** UCDP conflict years as bands: runs of the same intensity (war = 1,000+ battle deaths in a year, else minor),
 *  a tooltip per run of consecutive conflict years, the legend chip, and each year's kind for the Data view. */
function conflictBands(years, domain) {
  const war = new Set(S.conflict.filter((c) => c.intensity === 2).map((c) => c.year));
  const ys = [...years].sort((a, b) => a - b);
  const runs = [];
  for (const y of ys) {
    const last = runs[runs.length - 1];
    if (last && y === last[1] + 1) last[1] = y; else runs.push([y, y]);
  }
  const span = (a, b) => (a === b ? `${a}` : `${a}–${String(a).slice(0, 2) === String(b).slice(0, 2) ? String(b).slice(2) : b}`);
  const spans = (list) => {
    const out = [];
    for (const y of list) { const l = out[out.length - 1]; if (l && y === l[1] + 1) l[1] = y; else out.push([y, y]); }
    return out.map(([a, b]) => span(a, b)).join(", ");
  };
  const bands = [];
  for (const [a, b] of runs) {
    const inRun = ys.filter((y) => y >= a && y <= b);
    const wars = inRun.filter((y) => war.has(y));
    const title = `Armed conflict, ${a === b ? a : `${a}–${b}`} (${wars.length === inRun.length ? "war years" : wars.length ? `war in ${spans(wars)}` : "minor conflict"}) · UCDP/PRIO v26.1`;
    let start = a;
    for (let y = a; y <= b; y++) {
      if (y === b || war.has(y) !== war.has(y + 1)) {
        bands.push({ x1: Math.max(domain[0], start - 0.5), x2: Math.min(domain[1], y + 0.5), war: war.has(y), title });
        start = y + 1;
      }
    }
  }
  const hasWar = bands.some((d) => d.war);
  const hasMinor = bands.some((d) => !d.war);
  const key = `<p class="conf-key"><span>Armed conflict in ${esc(S.origin_name)} (UCDP):</span>
    ${hasWar ? `<span class="conf-key__item"><i class="conf-sw conf-sw--war" aria-hidden="true"></i>war years</span>` : ""}
    ${hasMinor ? `<span class="conf-key__item"><i class="conf-sw conf-sw--minor" aria-hidden="true"></i>other conflict years</span>` : ""}</p>`;
  return { bands, key, of: (y) => (war.has(y) ? "war" : years.includes(y) ? "minor" : "none") };
}

/** Year ticks the way the chart's x-axis picks them (d3's nice steps). */
function yearTicks(domain, count) {
  const step0 = Math.abs(domain[1] - domain[0]) / Math.max(1, count);
  let step = 10 ** Math.floor(Math.log10(step0));
  const e = step0 / step;
  if (e >= Math.sqrt(50)) step *= 10; else if (e >= Math.sqrt(10)) step *= 5; else if (e >= Math.sqrt(2)) step *= 2;
  step = Math.max(1, step);
  const out = [];
  for (let y = Math.ceil(domain[0] / step) * step; y <= domain[1]; y += step) out.push(y);
  return out;
}

function eventsStrip(w, domain) {
  const right = w < 520 ? 64 : MARGIN.right;
  const x = (y) => MARGIN.left + ((y - domain[0]) / Math.max(1, domain[1] - domain[0])) * (w - MARGIN.left - right);
  const evs = S.events.map((e, i) => ({ ...e, i, y: parseInt(e.date, 10) })).filter((e) => e.y);
  if (!evs.length) return document.createElement("div");
  const evY = 10;                                               // right under the x-axis labels
  const narrow = w < 520;                                       // phones: markers only (the list is under Context)
  const placed = narrow ? evs.map((e) => ({ e, row: 0 })) : placeEventLabels(evs, x, MARGIN.left, w);
  const maxRow = Math.max(0, ...placed.map((p) => p.row));
  const nRows = Math.max(3, maxRow + 1);
  const repeatAxis = !narrow && maxRow >= 2;                   // labels on several rows: a light copy of the year axis
  const axisY = evY + 24 + nRows * 16;
  const h = narrow ? evY + 40 : repeatAxis ? axisY + 18 : evY + 24 + (nRows - 1) * 16 + 10;
  const div = document.createElement("div");
  div.className = "events";
  div.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="group" aria-label="Events">
    <text x="0" y="${evY + 4}" class="ev-axis">Events</text>
    ${narrow ? `<text x="${MARGIN.left}" y="${evY + 26}" class="ev-axis">Tap a marker to read about the event</text>` : ""}
    <line x1="${MARGIN.left}" x2="${w - right}" y1="${evY}" y2="${evY}" stroke="var(--line-strong)"/>
    <g class="ev-stems" aria-hidden="true">${evs.map((e) => `<line class="ev-stem ev-stem-${e.i}" x1="${x(e.y).toFixed(1)}" x2="${x(e.y).toFixed(1)}" y1="0" y2="${evY - 7}"/>`).join("")}</g>
    <g class="ev-leads" aria-hidden="true">${narrow ? "" : placed.filter((q) => q.row).map(({ e, row }) =>
      `<line x1="${x(e.y).toFixed(1)}" x2="${x(e.y).toFixed(1)}" y1="${evY + 8}" y2="${evY + 24 + row * 16 - 11}" stroke="var(--line-strong)"/>`).join("")}</g>
    ${placed.map(({ e, row, label, anchorX, wLabel }) => {
        const ty = 24 + row * 16;
        const bx = anchorX === "start" ? -3 : anchorX === "end" ? -wLabel - 3 : -wLabel / 2 - 3;
        return `<g class="ev" tabindex="0" role="button" data-ev="${e.i}" aria-label="${esc(formatDate(e.date))}: ${esc(e.title)}" transform="translate(${x(e.y).toFixed(1)},${evY})">
          <rect x="-6" y="-6" width="12" height="12" transform="rotate(45)" fill="var(--ink)"/>
          ${narrow ? "" : `<rect class="ev-label-bg" x="${bx.toFixed(1)}" y="${ty - 11}" width="${(wLabel + 6).toFixed(1)}" height="15" rx="2"/><text y="${ty}" text-anchor="${anchorX}" class="ev-label">${esc(label)}</text>`}</g>`;
      }).join("")}
    ${repeatAxis ? `<g class="ev-axis2" aria-hidden="true"><line x1="${MARGIN.left}" x2="${w - right}" y1="${axisY}" y2="${axisY}"/>
      ${yearTicks(domain, w < 520 ? 4 : 7).map((y) => `<line x1="${x(y).toFixed(1)}" x2="${x(y).toFixed(1)}" y1="${axisY}" y2="${axisY + 4}"/><text x="${x(y).toFixed(1)}" y="${axisY + 14}" text-anchor="middle">${y}</text>`).join("")}</g>` : ""}
  </svg>`;
  return div;
}
/** B3: event labels as long as they fit. Each label tries its full first clause, then shorter word cuts with "…",
 *  in the first row where it doesn't touch its neighbours (real text widths). Three rows, up to five where
 *  events crowd together; only if even that fails does the shortest form share the emptiest row. */
function placeEventLabels(evs, x, lo, hi) {
  const MAX_ROWS = 5;
  const rowsEnd = [];
  const geom = (label, cx) => {
    const wLabel = textWidth(label);
    const anchorX = cx - wLabel / 2 < lo ? "start" : cx + wLabel / 2 > hi ? "end" : "middle";
    return { wLabel, anchorX, left: anchorX === "start" ? cx : anchorX === "end" ? cx - wLabel : cx - wLabel / 2 };
  };
  return [...evs].sort((a, b) => a.y - b.y).map((e) => {
    const cx = x(e.y);
    const forms = labelForms(e.title);
    let pick = null;
    // the full title in a fourth or fifth row beats a cut one in the first three
    for (const label of forms) {
      const g = geom(label, cx);
      while (rowsEnd.length < MAX_ROWS) rowsEnd.push(-Infinity);
      const row = rowsEnd.findIndex((r) => g.left > r + 10);
      if (row >= 0) { pick = { label, row, ...g }; break; }
    }
    if (!pick) {
      const label = forms[forms.length - 1];
      const row = rowsEnd.indexOf(Math.min(...rowsEnd));
      pick = { label, row, ...geom(label, cx) };
    }
    rowsEnd[pick.row] = pick.left + pick.wLabel;
    return { e, ...pick };
  });
}
/** Label forms for an event, longest first: the title up to its first ":" or "," (skipping a date-only lead-in),
 *  then cut at words with "…". */
const DATE_ONLY = /^(\d{1,2}\s)?([A-Z][a-z]+\s)?\d{4}(\s(to|–)\s\d{4})?$/;
function labelForms(t) {
  // "1978: first large exodus" -> "First large exodus" (the marker and the tooltip already give the date)
  const [pre, ...rest] = t.split(":");
  const body = rest.length && DATE_ONLY.test(pre.trim()) ? rest.join(":").trim() : t;
  let h = body.split(/[:,]/)[0].trim();
  h = h.charAt(0).toUpperCase() + h.slice(1);
  const words = h.split(/\s+/);
  const out = [h];
  for (let n = words.length - 1; n >= 1; n--) out.push(`${words.slice(0, n).join(" ").replace(/[\s'’–-]+$/, "")}…`);
  return out;
}
let measureCtx = null;
/** Width of an event label in px (12 px, the page's sans font). */
function textWidth(t) {
  try {
    measureCtx ||= document.createElement("canvas").getContext("2d");
    const fam = getComputedStyle(document.body).getPropertyValue("--font-sans") || getComputedStyle(document.body).fontFamily;
    measureCtx.font = `12px ${fam}`;
    return Math.ceil(measureCtx.measureText(t).width);
  } catch { return t.length * 6.6; }
}

/** B3: the full title (and date) in a small tooltip while an event marker is hovered or focused. */
let evTip = null;
function showEventTip(g) {
  const ev = S.events[+g.dataset.ev];
  if (!ev) return;
  if (!evTip) {
    evTip = document.createElement("div");
    evTip.className = "ev-tip";
    evTip.setAttribute("role", "tooltip");
    evTip.id = "ev-tip";
    document.body.append(evTip);
  }
  const fig = g.closest(".chart");
  fig?.querySelectorAll(".is-on").forEach((x) => x.classList.remove("is-on"));
  fig?.querySelectorAll(`.ev-rule-${g.dataset.ev}, .ev-stem-${g.dataset.ev}`).forEach((x) => x.classList.add("is-on"));
  // the event's year, written on the x-axis while it is hovered or focused (drawn now, removed on leave)
  fig?.querySelectorAll(".ev-year").forEach((t) => t.remove());
  const pl = [...(fig?.querySelectorAll(".chart__body svg, .chart__body figure") || [])].find((x) => typeof x.scale === "function");
  const yr = parseInt(ev.date, 10);
  if (pl && yr) {
    const svg = pl.tagName.toLowerCase() === "svg" ? pl : pl.querySelector("svg");
    const t = document.createElementNS("http://www.w3.org/2000/svg", "text");
    t.setAttribute("class", "ev-year");
    t.setAttribute("x", pl.scale("x").apply(yr).toFixed(1));
    t.setAttribute("y", String(+svg.getAttribute("height") - MARGIN.bottom + 18));
    t.setAttribute("text-anchor", "middle");
    t.textContent = String(yr);
    svg.append(t);
  }
  evTip.innerHTML = `<span class="ev-tip__date">${esc(formatDate(ev.date))}</span><span class="ev-tip__title">${esc(ev.title)}</span><span class="ev-tip__hint">Click for the full note</span>`;
  evTip.hidden = false;
  g.setAttribute("aria-describedby", "ev-tip");
  const r = g.querySelector("rect").getBoundingClientRect();
  const t = evTip.getBoundingClientRect();
  const left = Math.min(Math.max(8, r.left + r.width / 2 - t.width / 2), innerWidth - t.width - 8);
  const top = r.top - t.height - 10 < 8 ? r.bottom + 10 : r.top - t.height - 10;
  evTip.style.left = `${left + scrollX}px`;
  evTip.style.top = `${top + scrollY}px`;
}
function hideEventTip() { if (evTip) evTip.hidden = true; document.querySelectorAll('[class*="ev-rule-"].is-on, .ev-stem.is-on').forEach((x) => x.classList.remove("is-on")); document.querySelectorAll(".ev-year").forEach((t) => t.remove()); }

function onEventClick(e) {
  const g = e.target.closest?.(".ev");
  if (!g) return;
  hideEventTip();
  const ev = S.events[+g.dataset.ev];
  const srcIds = ev.source_ids || [ev.source_id];
  const srcTxt = srcIds.map((id) => (SRC[id] ? `${SRC[id].short}: ${SRC[id].dataset.split(":")[0]}` : REFS[id] ? `${REFS[id].authors} (${REFS[id].year})` : id)).join("; ");
  openPopover(`<div class="evpop"><p class="eyebrow">${esc(formatDate(ev.date))}${ev.date_end ? ` to ${esc(ev.date_end)}` : ""}</p>
    <h3>${esc(ev.title)}</h3><p>${esc(ev.note || "")}</p><p class="small muted">Source: ${esc(srcTxt)}</p>
    ${reviewNote(ev.to_check)}</div>`, g, { label: ev.title });
}
function formatDate(d) {
  const [y, m, day] = d.split("-");
  const mon = m ? new Date(2000, +m - 1, 1).toLocaleString("en-GB", { month: "long" }) : "";
  return [day ? +day : "", mon, y].filter(Boolean).join(" ");
}

// =================================================================== 9 where people are
function wherePeople(el) {
  const host = document.createElement("div");
  el.append(host);
  if (S.type === "origin") {
    const rows = S.hosts_latest;
    const y = rows[0]?.year;
    chartBlock(host, {
      id: `${S.id}-hosts`, filename: `${S.id}_hosts_${y}`,
      title: `Where ${esc(S.title.replace(/ in other countries$/, "").split(",")[0])} lived in ${y}: the ${Math.min(10, rows.length)} countries with the most`,
      summary: `Bar chart of the countries they lived in, ${y}.`, source: sourceLine(["unhcr-pop-2026"]), pin: { key: `chart:${S.id}:hosts` },
      draw: (w) => Plot.plot({ ...base(w, 34 * rows.length + 40), marginLeft: Math.min(180, w * 0.35), marginRight: 80,
        x: { label: null, tickFormat: (d) => fmt(d), ticks: 3, axis: null }, y: { label: null, domain: rows.map((r) => r.name) },
        marks: [Plot.barX(rows, { y: "name", x: "value", fill: C.refugees, fillOpacity: 0.85 }),
          Plot.text(rows, { y: "name", x: "value", text: (d) => fmt(d.value), dx: 6, textAnchor: "start", fill: "var(--ink)" })] }),
      table: { columns: [{ key: "name", label: "Country where they live", type: "text" }, { key: "value", label: `People, ${y}`, type: "num" }], rows },
    });
    return;
  }
  const sh = S.share || [];
  if (!sh.length) return `<p class="muted">No data.</p>`;
  const last = sh[sh.length - 1];
  const big = Math.max(...sh.map((p) => p.value));
  const first = sh.find((p) => p.value >= 0.01 * big) || sh[0];
  const minP = sh.filter((p) => p.year >= first.year).reduce((a, b) => (b.pct < a.pct ? b : a));
  const labelled = [first, minP, last].filter((p, i, arr) => arr.findIndex((q) => q.year === p.year) === i);
  const where = S.type === "named" ? S.hosts.map(hostName).join(" and ") : S.host_name;
  const group = S.title.replace(/ in .*$/, "");
  chartBlock(host, {
    id: `${S.id}-share`, filename: `${S.id}_share`,
    title: S.headlines?.where_people_are ? fillTemplate(S.headlines.where_people_are) : esc(S.title),
    summary: `${plainTitle(S.headlines?.where_people_are || "")}. Area chart of the share in ${where}, ${sh[0].year} to ${last.year}, with a 50% line.`,
    source: sourceLine(["unhcr-pop-2026"], "Share = people living in this country ÷ all people from the same country living in any other country, both counted at the end of the year"),
    pin: { key: `chart:${S.id}:share` },
    draw: (w) => Plot.plot({ ...base(w, 280), y: { label: null, domain: [0, 100], ticks: [0, 50, 100], tickFormat: (d) => `${d}%` },
      x: { ...base(w).x, domain: [sh[0].year, last.year] },
      marks: [
        Plot.areaY(gapped(sh, "pct"), { x: "year", y1: "pct", y2: 100, fill: "var(--surface-2)" }),
        Plot.areaY(gapped(sh, "pct"), { x: "year", y1: 0, y2: "pct", fill: C.refFill }),
        Plot.lineY(gapped(sh, "pct"), { x: "year", y: "pct", stroke: C.refugees, strokeWidth: 2 }),
        Plot.ruleY([50], { stroke: "var(--muted)", strokeDasharray: "5,4", strokeOpacity: 0.7 }),
        Plot.dot(labelled, { x: "year", y: "pct", r: 4, fill: C.refugees }),
        ...labelled.map((d) => Plot.text([d], { x: "year", y: "pct", text: (q) => `${fmt(q.pct, { decimals: 1 })}%`, dy: -12,
          dx: d.year === sh[0].year ? 16 : d.year === last.year ? -12 : 0, fill: "var(--ink)", fontWeight: 500 })),
        Plot.text([sh[Math.floor(sh.length / 6)]], { x: "year", y: 8, text: () => `in ${where}`, fill: C.refugees, textAnchor: "start", fontWeight: 500 }),
        Plot.text([sh[Math.floor(sh.length / 2)]], { x: "year", y: 94, text: () => "everywhere else", fill: "var(--muted)" }),
        Plot.ruleX(sh, Plot.pointerX({ x: "year", className: "crosshair" })),
        Plot.dot(sh, Plot.pointerX({ x: "year", y: "pct", r: 5, fill: C.refugees, className: "pt-hover" })),
        Plot.tip(sh, Plot.pointerX({ x: "year", y: "pct", title: (d) => `${d.year}: ${fmt(d.pct, { decimals: 1 })}%\n${fmt(d.value)} of ${fmt(d.total)}` })),
      ] }),
    table: { columns: [{ key: "year", label: "Year", type: "year" }, { key: "value", label: `In ${where}`, type: "num" },
      { key: "total", label: "All other countries", type: "num" }, { key: "pct", label: "Share", type: "pct" }], rows: sh },
  });
  el.insertAdjacentHTML("beforeend", `<p class="tabular split"><strong>${last.year}:</strong> ${esc(where)} ${numHTML(last.value, { year: last.year })}
      <span class="muted" aria-hidden="true">·</span> everywhere else ${numHTML(last.total - last.value)}
      <span class="muted" aria-hidden="true">·</span> total ${numHTML(last.total, { year: last.year })}</p>
    <p><a href="situation.html?id=${esc(S.origin_iso3.toLowerCase())}-all">Follow ${esc(group)} across all countries over time (onward movement) &rsaquo;</a></p>`);
}

// =================================================================== inside vs outside
function insideOutside(el) {
  const out = S.type === "idp" ? series("refugees") : S.origin_total;
  const lines = [
    { key: "abroad", label: `Refugees from ${S.origin_name} in other countries`, color: C.refugees, pts: out, measure: "refugees" },
    { key: "idps_idmc_conflict", label: `Displaced inside ${S.origin_name}, IDMC count`, color: C.idp, pts: series("idps_idmc_conflict"), measure: "idps_idmc_conflict" },
    { key: "idps_unhcr", label: `Displaced inside ${S.origin_name}, UNHCR count`, color: C.idp, dash: "4,3", pts: series("idps_unhcr"), measure: "idps_unhcr" },
  ].filter((l) => l.pts.length && l.pts.some((p) => p.value));
  const ly = Math.max(...lines.map((l) => l.pts[l.pts.length - 1].year));
  const at = (l) => l.pts.find((p) => p.year === ly);
  const parts = lines.filter(at).map((l) => `${numHTML(at(l).value, { year: ly })} ${l.key === "abroad" ? `refugees from ${esc(S.origin_name)} lived in other countries` : `people were displaced inside the country (${l.key === "idps_unhcr" ? "UNHCR" : "IDMC"} count)`}`);
  const host = document.createElement("div");
  el.append(host);
  chartBlock(host, {
    id: `${S.id}-inside-outside`, filename: `${S.id}_inside_outside`,
    title: `In ${ly}: ${parts.join("; ")}`,
    summary: `Line chart: people who left ${S.origin_name} and people displaced inside it. UNHCR and IDMC IDP figures are separate lines and are never added.`,
    source: sourceLine(lines.flatMap((l) => l.pts.map((p) => p.source_id))),
    note: `${icon("info", { size: 14 })} UNHCR and IDMC IDP figures overlap, so they are two separate lines and are never added. All three are counted at the end of each year.`,
    pin: { key: `chart:${S.id}:inside_outside` },
    draw: (w) => {
      const all = lines.flatMap((l) => l.pts.map((p) => ({ ...p, line: l.label, key: l.key })));
      return Plot.plot({ ...base(w, 280), marginRight: w < 520 ? 70 : 150,
        marks: [Plot.ruleY([0], { stroke: "var(--line-strong)" }),
          ...lines.map((l) => Plot.lineY(gapped(l.pts), { x: "year", y: "value", stroke: l.color, strokeWidth: 2, strokeDasharray: l.dash || null })),
          ...isolatedMarks(lines),                // a one-year series (or a lone year) shows as a labelled dot
          ...lines.map((l) => Plot.text([l.pts[l.pts.length - 1]], { x: "year", y: "value", text: () => l.label, dx: 8, textAnchor: "start", fill: inkOf(l.color), fontWeight: 500, lineWidth: w < 520 ? 6 : 12, className: "end-label" })),
          Plot.ruleX(all, Plot.pointerX({ x: "year", className: "crosshair" })),
          Plot.tip(all, Plot.pointer({ x: "year", y: "value", title: (d) => `${d.line}, ${d.year}\n${fmt(d.value)}` }))] });
    },
    table: {
      columns: [{ key: "year", label: "Year", type: "year" }, ...lines.map((l) => ({ key: l.key, label: l.label, type: "num" }))],
      rows: [...new Set(lines.flatMap((l) => l.pts.map((p) => p.year)))].sort((a, b) => a - b).map((y) => {
        const r = { year: y };
        for (const l of lines) r[l.key] = l.pts.find((p) => p.year === y)?.value ?? null;
        return r;
      }),
    },
  });
}

// =================================================================== 8 compare sources
function compareSources(el) {
  const cmp = S.compare;
  const max = Math.max(...cmp.map((c) => c.value));
  const bars = cmp.map((c, i) => {
    const src = SRC[c.source_id] || {};
    const isUnhcr = c.source_id.startsWith("unhcr");
    const color = isUnhcr ? C.refugees : c.source_id.startsWith("idmc") ? C.idp : "var(--c-context)";
    const segs = c.parts?.length
      ? c.parts.map((p, j) => `<span class="cbar__seg" style="width:${(100 * p.value / max).toFixed(2)}%;background:${color};opacity:${j ? 0.55 : 0.85}" title="${esc(p.label)}"></span>`).join("")
      : `<span class="cbar__seg" style="width:${(100 * c.value / max).toFixed(2)}%;background:${color};opacity:0.85"></span>`;
    return `<div class="cbar">
      <div class="cbar__label">${esc(src.short === "Govt. of India" ? "Govt. of India (MHA)" : src.short || c.source_id)}
        ${c.status === "to_confirm" ? unverifiedTag() : ""}</div>
      <div class="cbar__track">${segs}</div><button class="cbar__val" type="button" data-cmp="${i}" aria-label="${esc(src.short)}: where this number comes from">${numHTML(c.value)}</button>
      ${c.parts?.length ? `<div class="cbar__parts small muted">${c.parts.map((p) => `${numHTML(p.value)} ${esc(p.label.replace(/ \(Govt\. of India\)/, "").toLowerCase())}`).join(" + ")}</div>` : ""}
    </div>`;
  }).join("");
  const why = S.compare_why || defaultWhy();
  const colName = (c) => (SRC[c]?.short === "Govt. of India" ? "Government of India" : SRC[c]?.short || c);
  // on phones the table stacks: each row becomes a heading with one line per source, so every cell
  // carries its source's name (shown only when stacked; the column headers name them on wider screens)
  const whyHTML = why ? `<h3 class="sub-h">Why they differ</h3>
    <div class="table-wrap"><table class="table why"><thead><tr><th scope="col"><span class="sr-only">What differs</span></th>${why.columns.map((c) => `<th scope="col">${esc(colName(c))}</th>`).join("")}</tr></thead>
    <tbody>${why.rows.map((r) => `<tr><th scope="row">${esc(r.label)}</th>${why.columns.map((c) => `<td><span class="why__src" aria-hidden="true">${esc(colName(c))}</span><span class="why__txt">${esc(r[c] || "")}</span></td>`).join("")}</tr>`).join("")}</tbody></table></div>` : "";
  const term = S.type === "idp" ? "IDP" : "refugee";
  el.innerHTML = `${S.headlines?.compare ? `<p class="step__lede">${fillTemplate(S.headlines.compare)}</p>` : ""}
    <div class="cbars" role="group" aria-label="One bar per source; bars are never added together">${bars}</div>
    <p class="small muted">Each source is labelled and shown on its own. The bars are never added together.</p>
    ${whyHTML}
    <p style="margin-top:16px"><a href="learn.html#crosswalk">See how every source defines "${term}" &rsaquo;</a></p>`;
  el.querySelectorAll("[data-cmp]").forEach((b) => b.addEventListener("click", () => {
    openTrace(CTX.comparePoint(cmp[+b.dataset.cmp]), { el: b, flyFrom: b.querySelector("[data-num]") });
  }));
}

function defaultWhy() {
  if (S.type !== "idp") return null;
  return { columns: ["unhcr-pop-2026", "idmc-conflict-2026"], rows: [
    { label: "Who is counted", "unhcr-pop-2026": "Conflict IDPs UNHCR protects or assists", "idmc-conflict-2026": "Everyone displaced inside the country by conflict and violence" },
    { label: "Method", "unhcr-pop-2026": "Reported to UNHCR, often by the government", "idmc-conflict-2026": "Estimates built from several sources" },
    { label: "Coverage", "unhcr-pop-2026": "Counted at the end of each year, from 1993", "idmc-conflict-2026": "Estimated for the end of each year, from 2009" },
    { label: "Causes", "unhcr-pop-2026": "Conflict only", "idmc-conflict-2026": "Conflict and violence (disasters are a separate series)" },
  ] };
}

// =================================================================== context
function context(el) {
  const host = document.createElement("div");
  el.append(host);
  const deaths = (S.violence_deaths || []).filter((d) => d.year >= (S.years?.[0] || 1989) - 5);
  if (deaths.length) {
    const peak = deaths.reduce((a, b) => (b.value > a.value ? b : a));
    chartBlock(host, {
      id: `${S.id}-violence`, filename: `${S.id}_deaths_organized_violence`,
      title: `Deaths in organized violence in ${esc(S.origin_name)} peaked at ${numHTML(peak.value, { year: peak.year })} in ${peak.year}`,
      summary: `Bar chart of deaths in organized violence per year in ${S.origin_name}, UCDP best estimate.`,
      source: sourceLine(["ucdp-ov-26.1"], "Best estimate of deaths in state-based, non-state and one-sided violence"),
      note: `${icon("info", { size: 14 })} ${CORRELATION} Deaths are a yearly count; displacement figures are counted at the end of each year.`,
      pin: { key: `chart:${S.id}:violence` },
      draw: (w) => Plot.plot({ ...base(w, 200), marks: [Plot.barY(deaths, { x: "year", y: "value", fill: C.context, fillOpacity: 0.8, insetLeft: 0.5, insetRight: 0.5 }),
        Plot.ruleY([0], { stroke: "var(--line-strong)" }), Plot.tip(deaths, Plot.pointerX({ x: "year", y: "value", title: (d) => `${d.year}: ${fmt(d.value)} deaths${d.note ? `\n${d.note}` : ""}` }))],
        x: { ...base(w).x, type: "band", tickFormat: (d) => (d % 5 === 0 ? String(d) : "") } }),
      table: { columns: [{ key: "year", label: "Year", type: "year" }, { key: "value", label: "Deaths (best estimate)", type: "num" }], rows: deaths },
    });
  }
  // B2: the 2-3 most relevant conflicts (active in the main displacement years, then intensity; ranked in the
  // pipeline), the rest behind "Show all conflicts (n)". Each period lists the opposing groups as separate tags.
  const cs = S.conflicts || [];
  const TOP = 3;
  const item = (c) => {
    const yrs = runsLabel(c.active_years.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)));
    const war = c.war_years?.length ? `<br>War (1,000+ deaths a year) in ${runsLabel(c.war_years)}` : "";
    const st = [...(c.stretches || [])].reverse();
    const shown = st.slice(0, 2);
    const earlier = st.slice(2);
    const period = (x) => `<li class="conf-st"><span class="conf-st__yrs tabular">${x.years[0] === x.years[1] ? x.years[0] : `${x.years[0]}–${x.years[1]}`}</span>
        <span class="conf-st__sides"><span class="small muted">${esc(c.government_side || "")} against</span>
        <span class="conf-st__groups">${x.groups.map((g) => `<span class="conf-tag">${esc(g)}</span>`).join("")}</span></span></li>`;
    return `<li><span class="conf-list__name">${esc(c.name)}</span><p class="small muted tabular conf-list__yrs">Active in ${yrs}${war}</p>
      ${shown.length ? `<ul class="conf-st-list">${shown.map(period).join("")}</ul>` : ""}
      ${earlier.length ? `<p class="small muted conf-st__earlier">Earlier periods: ${earlier.map((x) => (x.years[0] === x.years[1] ? x.years[0] : `${x.years[0]}–${x.years[1]}`)).join(", ")}</p>` : ""}</li>`;
  };
  const list = cs.length ? `<h3 class="sub-h">Armed conflicts in ${esc(S.origin_name)} (UCDP/PRIO)</h3>
    ${cs.length > TOP ? `<p class="small muted">The ${TOP} most relevant here: active in the main displacement years, then by intensity.</p>` : ""}
    <ul class="conf-list">${cs.slice(0, TOP).map(item).join("")}</ul>
    ${cs.length > TOP ? `<details class="conf-more"><summary><span class="conf-more__open">Show all conflicts (${cs.length})</span><span class="conf-more__close">Show fewer</span></summary>
      <ul class="conf-list">${cs.slice(TOP).map(item).join("")}</ul></details>` : ""}` : "";
  const evs = S.events.length ? `<h3 class="sub-h">Events</h3><ol class="ev-list">${S.events.map((e) => {
    const srcIds = e.source_ids || [e.source_id];
    return `<li><span class="ev-list__date tabular">${esc(formatDate(e.date))}</span><div><strong>${esc(e.title)}</strong><p>${esc(e.note || "")}</p>
      <p class="small muted">Source: ${esc(srcIds.map((id) => (SRC[id] ? SRC[id].short : REFS[id] ? `${REFS[id].authors} (${REFS[id].year})` : id)).join("; "))}</p>${reviewNote(e.to_check)}</div></li>`;
  }).join("")}</ol>` : "";
  // the correlation note only when this step shows conflict data or events
  el.insertAdjacentHTML("beforeend", list + evs + (list || evs || deaths.length ? `<p class="note" style="margin-top:16px">${icon("info", { size: 16 })}<span>${CORRELATION}</span></p>` : ""));
}
function runsLabel(yrs) {
  const ys = [...new Set(yrs)].sort((a, b) => a - b);
  const runs = [];
  for (const y of ys) {
    const l = runs[runs.length - 1];
    if (l && y === l[1] + 1) l[1] = y; else runs.push([y, y]);
  }
  return runs.map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(", ");
}

// =================================================================== other angles
function otherAngles(el) {
  const o = S.other_angles || {};
  const blocks = [];
  const add = () => { const d = document.createElement("div"); d.className = "angle"; el.append(d); return d; };
  const ret = series("returns");
  if (ret.length) {
    const total = ret.reduce((a, b) => a + b.value, 0);
    const pk = ret.reduce((a, b) => (b.value > a.value ? b : a));
    blocks.push(chartBlock(add(), {
      id: `${S.id}-returns`, filename: `${S.id}_returns`,
      title: `Returns to ${esc(S.origin_name)}${S.type === "pair" ? ` from ${esc(S.host_name)}` : ""}: most in ${pk.year} (${numHTML(pk.value, { year: pk.year })})`,
      summary: `Bar chart of returned refugees per year.`,
      source: sourceLine(["unhcr-solutions-2026"], "Returned refugees counted during each year"),
      note: `${icon("info", { size: 14 })} A yearly count (flow), not a count at the end of the year. Years with no row are shown as gaps, not zeros. ${numHTML(total)} returns over these years in all.`,
      pin: { key: `chart:${S.id}:returns` },
      draw: (w) => Plot.plot({ ...base(w, 200), x: { ...base(w).x, type: "band", tickFormat: (d) => (d % 5 === 0 ? String(d) : "") },
        marks: [Plot.barY(ret, { x: "year", y: "value", fill: C.refugees, fillOpacity: 0.75 }), Plot.ruleY([0], { stroke: "var(--line-strong)" }),
          Plot.tip(ret, Plot.pointerX({ x: "year", y: "value", title: (d) => `${d.year}: ${fmt(d.value)} returned` }))] }),
      table: { columns: [{ key: "year", label: "Year", type: "year" }, { key: "value", label: "Returned refugees", type: "num" }], rows: ret.map((r) => ({ ...r })) },
      onTrace: (row, t) => openTrace(point(row, "returned_refugees", `Returned refugees, ${row.year}`), { el: t, flyFrom: t.querySelector("[data-num]") }),
    }));
  }
  if (o.asylum_applications) {
    const a = o.asylum_applications.series;
    blocks.push(chartBlock(add(), {
      id: `${S.id}-asylum`, filename: `${S.id}_asylum_applications`,
      title: `New asylum applications by people from ${esc(S.origin_name)} in ${esc(place())}`,
      summary: "Bar chart of new first-instance asylum applications per year.",
      source: sourceLine([o.asylum_applications.source_id], o.asylum_applications.note),
      note: `${icon("info", { size: 14 })} A yearly count of new claims, not people waiting at year end.`,
      pin: { key: `chart:${S.id}:asylum` },
      draw: (w) => Plot.plot({ ...base(w, 180), x: { ...base(w).x, type: "band", tickFormat: (d) => (d % 5 === 0 ? String(d) : "") },
        marks: [Plot.barY(a, { x: "year", y: "value", fill: C.asylum, fillOpacity: 0.8 }), Plot.ruleY([0], { stroke: "var(--line-strong)" }),
          Plot.tip(a, Plot.pointerX({ x: "year", y: "value", title: (d) => `${d.year}: ${fmt(d.value)}` }))] }),
      table: { columns: [{ key: "year", label: "Year", type: "year" }, { key: "value", label: "New applications", type: "num" }], rows: a },
    }));
  }
  const cards = [];
  if (o.per_1000) {
    cards.push(`<article class="card kn kn--small"><div class="kn__label">${esc(o.per_1000.note)}</div>
      <div class="kn__value" style="cursor:default">${numHTML(o.per_1000.value, { decimals: 2 })}</div>
      <div class="kn__sub">${numHTML(o.per_1000.numerator)} ÷ ${numHTML(o.per_1000.denominator)} × 1,000 · ${o.per_1000.year}</div>
      <div class="kn__src small muted">Sources: UNHCR; World Bank (population)</div></article>`);
  }
  if (cards.length) el.insertAdjacentHTML("beforeend", `<div class="card-grid" style="margin-top:16px">${cards.join("")}</div>`);
  // who is in this group: age and sex (pairs, two-host pages and all hosts of an origin)
  const hasDemo = S.demographics !== undefined && S.type !== "idp";
  if (hasDemo) {
    const group = S.demographics?.group || S.demo_group || S.title;
    ageSexBlock(el, S.demographics, { group, idBase: S.id, missing: S.missing_items || [],
      requestHref: `request.html?about=${encodeURIComponent(S.title)}`, onTrace: (pt, origin) => openTrace(pt, origin) });
    bindGlossary(el.querySelector(".asx"), GLOSS);
  }
  if (!blocks.length && !cards.length && !hasDemo) return `<p class="muted">No other angles in the data for this situation.</p>`;
}

// =================================================================== 10 limitations
/** Team limitations that explain a change in who is counted (explains_change: [y1, y2]) inside the over-time chart's
 *  years: { year: y2, id: the limitation row's id }. */
const MORE_SWINGS = "There are more big ups and downs in between. See the chart.";
function countChanges(domain) {
  const ys = S.headlines?.over_time?.years?.length ? S.headlines.over_time.years : domain;
  return S.limitations.map((l, i) => ({ l, i })).filter(({ l }) => l.explains_change && !l.auto
    && l.explains_change[0] >= ys[0] && l.explains_change[1] <= ys[ys.length - 1])
    .map(({ l, i }) => ({ year: l.explains_change[1], id: `lim-${i + 1}` }));
}
/** "See Limitations" links: open the row's "Show all" if it is folded, then scroll to it and highlight it (as the
 *  citation links do). Arriving with #lim-n in the address does the same. */
function wireLimitLinks(root) {
  const go = (id, hold = 0) => {
    const row = document.getElementById(id);
    if (!row) return false;
    const fold = row.closest("details");
    if (fold && !fold.open) fold.open = true;
    jumpTo(row, { block: "start", hold });
    return true;
  };
  root.addEventListener("click", (e) => {
    const a = e.target.closest("a.lim-link[data-lim]");
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    e.preventDefault();
    if (go(a.dataset.lim)) history.replaceState(null, "", `#${a.dataset.lim}`);
  });
  const m = /^#(lim-\d+)$/.exec(location.hash);
  if (m) requestAnimationFrame(() => go(m[1], 4000));
}
const srcLabel = (id) => (SRC[id] ? SRC[id].short : REFS[id] ? `${REFS[id].authors} (${REFS[id].year})` : id);
const limSources = (l) => {
  const ids = l.source_ids || (l.source_id ? [l.source_id] : []);
  return ids.length ? `<div class="small muted">Source: ${esc(ids.map(srcLabel).join("; "))}</div>` : "";
};
/** Limitations in four groups, one icon and one colour each, the same everywhere (legend included). */
const LIM_GROUPS = [
  { id: "politics", kinds: ["politics"], name: "Politics and mandates", icon: "landmark", meaning: "rules and agreements that affect who is counted" },
  { id: "method", kinds: ["method"], name: "How the figures are made", icon: "alert", meaning: "how the sources collect and report the numbers" },
  { id: "missing", kinds: ["missing", "coverage"], name: "What's missing or partial", icon: "question", meaning: "parts of the picture the data doesn't cover" },
  { id: "pattern", kinds: ["pattern"], name: "Patterns to read with care", icon: "wave", meaning: "changes in the numbers that may come from counting, not real movement" },
];
const limGroup = (kind) => LIM_GROUPS.find((g) => g.kinds.includes(kind)) || LIM_GROUPS[1];
const limIcon = (g, size = 20) => `<span class="lim__icon lim__icon--${g.id}" role="img" aria-label="${esc(g.name)}">${icon(g.icon, { size })}</span>`;
const LIM_SHOW = 3;          // a group with more items shows its first 2 and the rest under "Show all (n)"
function limitationsHTML() {
  const hasDemo = S.demographics !== undefined && S.type !== "idp";
  const item = (l) => {
    const g = limGroup(l.kind);
    return `<li class="lim" id="lim-${S.limitations.indexOf(l) + 1}">${limIcon(g)}
      <div><div class="lim__text">${esc(l.text)}</div><div class="lim__detail muted">${fillTemplate({ text: l.detail || "", nums: l.nums, pcts: l.pcts })}</div>
      ${limSources(l)}${l.link === "age-sex" && hasDemo ? `<a class="small lim__link" href="#age-sex">See the age and sex breakdown &rsaquo;</a>` : ""}${reviewNote(l.to_check)}</div></li>`;
  };
  const groups = LIM_GROUPS.map((g) => ({ g, list: S.limitations.filter((l) => limGroup(l.kind) === g) })).filter((x) => x.list.length);
  const groupsHTML = groups.map(({ g, list }) => {
    const cut = list.length > LIM_SHOW ? 2 : list.length;
    return `<section class="limx__group" aria-labelledby="lim-g-${g.id}">
      <h3 class="limx__gh" id="lim-g-${g.id}">${limIcon(g, 18)}<span>${esc(g.name)}</span> <span class="limx__n">(${list.length})</span></h3>
      <ul class="lims">${list.slice(0, cut).map(item).join("")}</ul>
      ${list.length > cut ? `<details class="limx__more"><summary>Show all (${list.length})</summary><ul class="lims">${list.slice(cut).map(item).join("")}</ul></details>` : ""}
    </section>`;
  }).join("");
  // the key: a slim card beside the list on wide columns, a row of chips (tap for the meaning) on narrow ones
  const legend = groups.length ? `<aside class="limx__legend" aria-labelledby="lim-key-h">
      <h3 class="limx__legend-h" id="lim-key-h">What the symbols mean</h3>
      <ul class="limx__keys">${groups.map(({ g }) => `<li class="limx__key">${limIcon(g, 18)}<span><strong>${esc(g.name)}</strong>: ${esc(g.meaning)}</span></li>`).join("")}</ul>
    </aside>
    <div class="limx__chips" role="list" aria-label="What the symbols mean">${groups.map(({ g }) =>
      `<details class="limx__chip" role="listitem"><summary>${limIcon(g, 16)}<span>${esc(g.name)}</span></summary><p>${esc(g.meaning)}</p></details>`).join("")}</div>` : "";
  const items = `<div class="limx"><div class="limx__in">${legend}<div class="limx__groups">${groupsHTML}</div></div></div>`;
  const mi = hasDemo ? [] : (S.missing_items || []);
  const missing = mi.length ? `<h3 class="sub-h">What's missing</h3><ul class="asx-missing">${mi.map((x) => `<li><strong>${esc(x.item)}:</strong> ${esc(x.why)}</li>`).join("")}</ul>
    <p class="small"><a href="request.html?about=${encodeURIComponent(S.title)}">Know a source? Request data &rsaquo;</a></p>` : "";
  return `${items}${missing}
    <p style="margin-top:20px"><a href="learn.html#organisations">About the organisations: UNHCR, IDMC and UCDP, their mandates and limits &rsaquo;</a></p>`;
}

// =================================================================== 12 sources and reading
function sourcesHTML(el) {
  // "Sources cited in the brief" first: numbered exactly like the brief's markers and Sources line ([1] -> #src-1),
  // each row with its full citation. Then the datasets table and reading list as before.
  const N = CITES;
  const ds = S.datasets.map((d) => SRC[d]).filter(Boolean);
  const rows = ds.map((d) => `<tr><td><a href="datasets.html#${esc(d.id)}">${esc(d.dataset)}</a><div class="small muted">${esc(d.organisation)}</div></td>
      <td class="tabular">${d.years ? `${d.years[0]} to ${d.years[1]}` : ""}</td><td>${esc(d.release)}${d.status === "to_confirm" ? ` ${unverifiedTag(d.to_check)}` : ""}</td></tr>`).join("");
  const reading = (S.reading || []).map((r) => `<article class="card reading">
      <div><div class="reading__by">${esc(r.authors)} (${r.year})</div><div class="reading__title">${esc(r.title)}</div>
        ${reviewNote(r.to_check)}</div>
      <div class="reading__meta"><span class="small muted">${esc(r.type)}</span>
        ${pinButton({ key: `read:${r.id}`, label: `${r.authors} (${r.year})`, attrs: `data-read="${esc(r.id)}"` })}</div>
    </article>`).join("");
  // sources the brief cites that are neither datasets nor readings here (e.g. event sources): in "Cite all" too
  const also = N.order.filter((id) => !SRC[id] && !(S.reading || []).some((r) => r.id === id) && REFS[id]).map((id) => REFS[id]);
  const cited = citedListHTML(N);
  el.innerHTML = `${cited}
    <h3 class="sub-h"${cited ? "" : ' style="margin-top:0"'}>Datasets used</h3>
    <div class="table-wrap"><table class="table"><thead><tr><th scope="col">Dataset</th><th scope="col">Years</th><th scope="col">Release</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${ds.some((d) => d.credit) ? `<p class="small muted" style="margin-top:8px">${ds.filter((d) => d.credit).map((d) => `${esc(d.credit)} data (${esc(d.release)}): <a href="${esc(d.licence_url)}" rel="noopener">${esc(d.licence)}</a> · <a href="${esc(d.terms_url)}" rel="noopener">IDMC terms</a> · Credit: ${esc(d.credit)} · Changes: ${esc(d.changes)}. Shared on the same terms (non-commercial, share-alike).`).filter((x, i, a) => a.indexOf(x) === i).join("<br>")}</p>` : ""}
    ${reading ? `<h3 class="sub-h">Reading list</h3><div class="readings">${reading}</div>` : `<p class="muted" style="margin-top:16px">No readings added for this situation yet.</p>`}
    <div class="sources-actions"><button class="btn" type="button" data-cite-all>Cite all (APA)</button>
      <a href="request.html?about=${encodeURIComponent(S.title)}">Missing something? Request data or a source &rsaquo;</a></div>`;
  fillCitations(el, N);
  el.querySelector("[data-cite-all]").addEventListener("click", async (e) => {
    // the page's maps use Natural Earth borders, so they are cited too
    const all = [...ds.map((d) => d.csl), ...ds.flatMap((d) => d.cite_also || []), ...(S.reading || []).map((r) => r.csl), ...also.map((r) => r.csl), SRC["natural-earth"]?.csl];
    e.currentTarget.disabled = true;
    const refs = await referenceList(all, "apa");
    e.currentTarget.disabled = false;
    openPanel("References (APA)", `<ol class="refs">${refs.map((r) => `<li>${r.html}</li>`).join("")}</ol>
      <button class="btn" type="button" data-copy-all>Copy all</button>`, {
      onOpen: (p) => p.querySelector("[data-copy-all]").addEventListener("click", async (ev) => {
        try { await navigator.clipboard.writeText(refs.map((r) => r.text).join("\n")); ev.target.textContent = "Copied"; } catch { ev.target.textContent = "Select and copy the list above"; }
      }),
    });
  });
}

// =================================================================== pins for charts and readings
function wirePins(root) {
  root.querySelectorAll("[data-read]").forEach((b) => b.addEventListener("click", () => {
    const r = (S.reading || []).find((x) => x.id === b.dataset.read) || REFS[b.dataset.read];
    pin({ kind: "reading", key: `read:${r.id}`, label: `${r.authors} (${r.year}). ${r.title}`, place: "", year: r.year, source_short: r.type,
      csl: r.csl, situation_id: S.id, situation_title: S.title }, b);
  }));
  root.querySelectorAll('.chart [data-pin-key^="chart:"]').forEach((b) => b.addEventListener("click", () => {
    const fig = b.closest("figure");
    // the title as read: no screen-reader-only words from the number links; a note under it joins as its own sentence
    const cap = fig.querySelector(".chart__title").cloneNode(true);
    cap.querySelectorAll(".sr-only, .chart__title-note--count, .chart__title-note--swings").forEach((x) => x.remove());
    const notes = [...cap.querySelectorAll(".chart__title-note")];     // the gap note and the UNHCR 0 note
    notes.forEach((n) => n.remove());
    const title = `${cap.textContent.trim()}${notes.map((n) => `. ${n.textContent.trim().replace(/\.$/, "")}`).join("")}${notes.length ? "." : ""}`;
    const ids = S.datasets.filter((d) => fig.querySelector(".chart__src").textContent.includes(SRC[d]?.organisation?.split(" (")[0] || "~"));
    pin({ kind: "chart", key: b.dataset.pinKey, label: title, chart_id: fig.id, place: place(), year: S.years?.[1],
      source_short: [...new Set(ids.map((d) => SRC[d].short))].join(", "), csl: SRC[ids[0]]?.csl, csls: ids.map((d) => SRC[d].csl),
      situation_id: S.id, situation_title: S.title, url: `situation.html?id=${S.id}#${fig.closest(".step").id}` }, b);
  }));
}

// =================================================================== rail
function setupRail() {
  const links = [...document.querySelectorAll(".rail a")];
  const byId = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));
  const setCurrent = (id) => {
    links.forEach((a) => a.removeAttribute("aria-current"));
    const a = byId.get(id);
    if (a) {
      a.setAttribute("aria-current", "step");
      // the thin cyan line on the rail slides to the active step
      const ol = a.closest("ol");
      ol?.style.setProperty("--rail-y", `${a.parentElement.offsetTop + 6}px`);
      ol?.style.setProperty("--rail-h", `${Math.max(8, a.parentElement.offsetHeight - 12)}px`);
      if (window.matchMedia("(max-width: 860px)").matches) a.scrollIntoView({ block: "nearest", inline: "center" });
    }
  };
  setCurrent(links[0]?.getAttribute("href").slice(1));
  // while a rail click is scrolling, the clicked step stays current (the observer would light up the steps passed on the way)
  let lockUntil = 0;
  const steps = [...document.querySelectorAll(".step")];
  const pickFromScroll = () => {
    if (Date.now() < lockUntil) return;
    // the last step whose top has passed a reading line: 30% down the window, and never above the top bar
    // (plus the rail strip on phones)
    const line = Math.max((parseFloat(getComputedStyle(steps[0] || document.body).scrollMarginTop) || 72) + 24, innerHeight * 0.3);
    let cur = steps[0];
    for (const st of steps) if (st.getBoundingClientRect().top <= line) cur = st;
    // at the very bottom the last step counts, even when it is too short to reach the line
    if (Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight - 2) cur = steps[steps.length - 1];
    if (cur) setCurrent(cur.id);
  };
  let ticking = false;
  addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; pickFromScroll(); });
  }, { passive: true });
  // after a rail click the clicked step stays current until the reader scrolls again (a short step may never
  // reach the reading line on its own)
  const unlock = () => { lockUntil = 0; };
  addEventListener("scrollend", () => { if (lockUntil) unlock(); });
  links.forEach((a) => a.addEventListener("click", (e) => {
    const id = a.getAttribute("href").slice(1);
    const target = document.getElementById(id);
    if (!target || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    // a step still waiting to fade in sits 14 px lower: show it at once so the scroll lands in the right place
    if (target.classList.contains("is-hidden")) {
      target.style.transition = "none";
      target.classList.remove("is-hidden");
      void target.offsetHeight;
      target.style.transition = "";
    }
    setCurrent(id);
    lockUntil = Date.now() + 1500;
    history.replaceState(history.state, "", `#${id}`);       // a section, not a page: no extra Back step
    target.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
    target.querySelector("h2")?.focus({ preventScroll: true });
    setTimeout(() => { if (lockUntil) unlock(); }, 1500);
  }));
  pickFromScroll();
}

// =================================================================== motion: reveal steps, count up the key numbers
/** Steps below the fold fade and rise in the first time they scroll into view (once each). */
function revealSteps() {
  if (reducedMotion() || !("IntersectionObserver" in window)) return;
  // arriving at an anchor (#src-n, #lim-n, a step): the page jumps there, so nothing fades in (a fade would move the
  // target 14 px after it has landed)
  if (location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)))) return;
  const vh = window.innerHeight;
  const later = [...document.querySelectorAll(".step")].filter((st) => st.getBoundingClientRect().top > vh * 0.92);
  if (!later.length) return;
  document.documentElement.classList.add("reveal-on");
  later.forEach((st) => st.classList.add("is-hidden"));
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.remove("is-hidden");
      io.unobserve(e.target);
    }
  }, { rootMargin: "0px 0px -8% 0px" });
  later.forEach((st) => io.observe(st));
}

/** The key figures count up the first time they are seen (about 600 ms), once per situation per session; never
 *  with reduced motion. The real, formatted number is always in the page: the count is an aria-hidden overlay
 *  drawn over it only while it runs (the real number is transparent underneath, so it stays in the page text, in
 *  its accessible name and in copy-paste). If anything here fails, the real number simply stays visible. */
function countUp(root) {
  if (!root || reducedMotion() || !("IntersectionObserver" in window)) return;
  const key = `wv1:counted:${S.id}`;
  try { if (sessionStorage.getItem(key)) return; } catch { return; }
  const spans = [...root.querySelectorAll(".kn__value [data-num], .kn__value [data-pct]")];
  if (!spans.length) return;
  const label = (el, k) => {
    const pct = el.hasAttribute("data-pct");
    const v = Number(pct ? el.dataset.pct : el.dataset.num);
    return pct ? fmtPct(Math.round(v * k * 10) / 10) : fmt(Math.round(v * k));
  };
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    try { sessionStorage.setItem(key, "1"); } catch { /* ignore */ }
    const layers = spans.map((el) => {
      const ov = document.createElement("span");
      ov.className = "count-ov";
      ov.setAttribute("aria-hidden", "true");
      ov.textContent = label(el, 0);
      el.after(ov);
      ov.style.left = `${el.offsetLeft}px`;     // exactly over the real number
      ov.style.top = `${el.offsetTop}px`;
      el.classList.add("count-real");
      return [el, ov];
    });
    const done = () => layers.forEach(([el, ov]) => { ov.remove(); el.classList.remove("count-real"); });
    const t0 = performance.now();
    const step = (now) => {
      try {
        const t = Math.min(1, (now - t0) / 600);
        const k = 1 - Math.pow(1 - t, 3);
        if (t < 1) { layers.forEach(([el, ov]) => { ov.textContent = label(el, k); }); requestAnimationFrame(step); } else done();
      } catch { done(); }
    };
    requestAnimationFrame(step);
    setTimeout(done, 2000);                // never leave an overlay behind
  }, { threshold: 0.2 });
  io.observe(root);
}

