// The tours: one small card at a time, pointing at the part of the screen it describes. Next / Back / Skip, or the
// arrow keys and Esc; progress dots; the card never covers its target. One "How to use" button in the top bar starts
// the tour for the page you are on:
//   - home: the home tour (also what the first-visit welcome card starts). It carries on in a real example (Sri Lankan
//     refugees in India) and ends back home;
//   - a situation page (any kind, built or built in the browser): the page tour, this page only, top to bottom;
//   - a country page and My collection: a short page tour.
// A page tour never leaves the page: it starts at the top, and on Done, Skip or Esc the reader is put back where they
// were. Cards for parts the page doesn't have are skipped. Progress lives in localStorage ("wv1:tour").
import { store } from "./store.js";
import { esc } from "./format.js";
import { icon } from "./icons.js";

const EXAMPLE = "situation.html?id=lka-ind";

// The top bar, one card per button (on phones the items inside the menu point at the menu button; the card names them)
const TOP = {
  back: { target: ".topbar__back", title: "Back", text: "Back goes to the brief you were reading before, or to the home page. It names where it goes." },
  fmt: { target: ".topbar__fmt", title: "Number format",
    text: "Indian (1,00,000) or international (100,000). Every number, chart and export follows it." },
  learnPage: { target: ".topbar__learn", title: "Learn",
    text: "Plain explanations of the terms and how to read the numbers. It opens in this tab; use Back to return." },
  coll: { target: ".topbar__coll", title: "My collection",
    text: "Where everything you pin is kept: numbers, charts, maps and readings, each with its citation. Export it from there." },
};

/** The situation page, one card per area, in reading order: the page tour, and part 2 of the home tour. */
export const PAGE_CARDS = [
  { id: "title", target: "#sit-title", title: "What this page is about",
    text: "The title names the situation; the search bar at the top keeps it in view while you scroll. Type there to search something else." },
  { id: "back", ...TOP.back },
  { id: "fmt", ...TOP.fmt },
  { id: "steps", target: ".sit__rail", title: "The steps",
    text: "Jump to any part of the page from this list, or just scroll. The part you are reading is marked." },
  { id: "map", target: "#mini-globe", title: "The map",
    text: "Where people came from and where they live, joined by an arrow; point at a country for its name. Click the map to open a larger one." },
  { id: "brief", target: "#brief", title: "The brief",
    text: "What happened, why people moved, when and how; each [1] jumps to its source. The label says it was written with AI and lists its sources." },
  { id: "key", target: "#key-numbers", title: "Key numbers",
    text: "Press ? to see what a number counts and how reliable it is. Click the number to see where it comes from, in a panel beside the page." },
  { id: "time", target: "#over-time", title: "Over time",
    text: "Events and conflict years sit on the line's own years: timing, not proof of cause. Data shows a table, and PNG or CSV downloads it." },
  { id: "where", target: "#where-people-are", title: "Where people are",
    text: "Of everyone from the country of origin living in other countries, the share living in this one, year by year. A rising share can mean people arriving here or leaving other places." },
  { id: "inside", target: "#inside-outside", title: "Inside the country or abroad",
    text: "People forced from home who are still inside their own country, next to people who left it. UNHCR's and IDMC's inside figures are shown side by side, never added." },
  { id: "compare", target: "#compare", title: "Compare sources",
    text: "When sources disagree, their figures are drawn side by side. “Why they differ” explains who each one counts, and when." },
  { id: "context", target: "#context", title: "Context",
    text: "Deaths in armed conflict and the main events. They show timing, not proof of cause." },
  { id: "other", target: "#other-angles", title: "Other angles",
    text: "Returns, asylum claims and figures per 1,000 people, where the data has them. Also who is in the group: the age and sex breakdown." },
  { id: "limits", target: "#limitations", title: "Limitations",
    text: "What the data can't tell you, grouped by type. The symbol key explains each icon; read it before you quote a number." },
  { id: "sources", target: "#sources", title: "Sources and reading",
    text: "The sources cited in the brief, numbered like its [1] markers, then the datasets and readings. Cite all gives you every reference at once." },
  { id: "pin", target: ".topbar__coll", title: "Pin and My collection", last: true,
    text: "Pin numbers, charts and readings with their + buttons. My collection keeps them, ready to export with citations." },
];

// touch screens tap, mouse devices click
const TAP = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? "Tap" : "Click";

export const TOURS = {
  // the home tour, 9 cards: 2 on home, then 7 on a real example (Sri Lankan refugees in India)
  home: [
    { page: "home", part: "Home", target: "#q", avoid: [".home__search", ".home__try"], side: true, title: "Ask anything",
      text: "Ask about a country, a group or two countries, like “Tamils who fled to India”. Not sure where to start? Try an example." },
    { page: "home", part: "Home", target: "#globe", marks: [".home__key", "#range-btn"], side: true, title: "The globe", go: EXAMPLE, note: "Next: a real example",
      text: `Shading shows people displaced from each country. ${TAP} a country to preview it, ${TAP.toLowerCase()} again to open it. The year button changes the year and shows the colour key.` },
    { page: "situation", part: "Example page", id: "top", target: [".topbar__back", ".topbar__fmt"], marks: [".topbar__fmt", ".topbar__learn"], phoneMenu: true,
      title: "Top bar",
      text: "Back takes you to the previous brief or Home. Switch between Indian (1,00,000) and international (100,000) numbers, and open Learn for plain explanations." },
    { page: "situation", part: "Example page", id: "title-map", target: "#sit-title", marks: ["#mini-globe"], title: "Title and map",
      text: "The title names the situation. The map joins origin and host; click it for a bigger map." },
    { page: "situation", part: "Example page", id: "brief", target: "#brief", title: "The brief",
      text: "What happened, why people moved, when and how; the label says it was written with AI and lists its sources. Each [1] takes you to its source at the bottom of the page." },
    { page: "situation", part: "Example page", id: "key", target: "#key-numbers", title: "Key numbers",
      text: "Press ? to see what a number counts and how reliable it is. Click the number to see where it comes from, in a panel beside the page." },
    { page: "situation", part: "Example page", id: "time", target: "#over-time", title: "Over time",
      text: "Data shows a table, and PNG or CSV downloads it. Conflict years and events show timing, not cause." },
    { page: "situation", part: "Example page", id: "quote", target: ["#compare", "#limitations"], title: "Before you quote a number",
      text: "See where people live, who is displaced inside the country or abroad, how sources compare and why they differ, and what the data can't tell you. Use the steps on the left to jump there; Other angles has returns, asylum claims and age and sex." },
    { page: "situation", part: "Example page", id: "pin", target: ".topbar__coll", title: "Pin and My collection", last: true,
      text: "Pin numbers, charts and readings with their + buttons. My collection keeps them, ready to export with citations." },
  ],
  situation: [...PAGE_CARDS.slice(0, 3), { id: "learn", ...TOP.learnPage }, ...PAGE_CARDS.slice(3)],
  country: [
    { target: "main h1", title: "This country",
      text: "People from this country living abroad, and people from other countries living in it, on one page. The search bar at the top keeps its name in view." },
    { ...TOP.back }, { ...TOP.fmt }, { ...TOP.learnPage },
    { target: "main .card-grid", title: "Key figures",
      text: "The latest figures, counted at the end of the year. UNHCR's and IDMC's figures for people displaced inside are shown side by side, never added." },
    { target: ["#hosted-chart", "#from-chart"], title: "Charts",
      text: "Each chart shows a group year by year. Data shows a table, and PNG or CSV downloads it." },
    { target: "main .top-groups", title: "Where its refugees come from",
      text: "Refugees from other countries living in this one, by country of origin, for the latest year. Refugees and other people in need of protection have separate columns." },
    { target: "#country-sits h2", title: "Situations",
      text: "Every situation involving this country, each with its own page and tour." },
    { target: ".topbar__coll", title: "Pin and My collection", last: true,
      text: "Pin numbers, charts and readings on any situation page. My collection keeps them, ready to export with citations." },
  ],
  collection: [
    { target: ["main table.coll", "main .empty-state", "main h1"], title: "Your collection",
      text: "Everything you pinned, with its source and year. Add a note to any row; it goes into the export." },
    { target: "#export", title: "Export", last: true,
      text: "Download a Word table, Excel or CSV, with a citation for every row and the definitions used." },
  ],
};
// saved progress from an older tour is not resumed: it starts again at step 1
const TOUR_VERSION = 5;
const pageKind = () => document.body.dataset.page || "";
/** The tour the Tour button starts on this page (null: no tour here). */
export const tourFor = (page = pageKind()) => (page === "home" ? "home" : TOURS[page] ? page : null);
let TOUR = "home";
let STEPS = TOURS.home;
let startY = 0;                    // a page tour puts the reader back here
let shownHere = 0;                 // cards shown since this page loaded
const useTour = (t) => { TOUR = t; STEPS = TOURS[t] || TOURS.home; };

let ui = null;          // { ring, card, live }
let index = -1;
let current = null;     // target element
let raf = 0;

const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const pageOf = () => document.body.dataset.page || "";

/** How to use (and the welcome card): the tour for this page. */
export function startTour(kind = tourFor()) {
  if (!kind) return;
  useTour(kind);
  store.set("tour-offered", true);        // someone who has taken a tour doesn't need the welcome card
  if (kind === "home") {
    store.set("tour", { t: "home", i: 0, v: TOUR_VERSION });
    if (pageOf() !== "home") { location.href = "index.html"; return; }
    show(0);
    return;
  }
  // a page tour: from the top of this page; the reader is put back where they were when it ends
  startY = Math.round(scrollY);
  store.set("tour", { t: kind, i: 0, v: TOUR_VERSION, url: location.pathname + location.search, y: startY });
  window.scrollTo({ top: 0, behavior: "instant" });
  show(0);
}

/** Called on every page load: carry on if a tour is in progress, or start the home tour with ?tour=1. */
export function resumeTour() {
  const params = new URLSearchParams(location.search);
  if (params.get("tour") === "1" && pageOf() === "home") { startTour("home"); return; }
  const st = store.get("tour", null);
  if (!st || typeof st.i !== "number") return;
  if (st.v !== TOUR_VERSION || !TOURS[st.t] || st.i > TOURS[st.t].length - 1) {     // progress from an older tour
    store.remove("tour");
    return;
  }
  useTour(st.t);
  if (st.t !== "home") {               // a page tour belongs to its page; elsewhere it is over
    if (st.url !== location.pathname + location.search) { store.remove("tour"); return; }
    startY = st.y || 0;
    show(st.i);
    return;
  }
  const i = firstStepFor(st.i);
  if (i < 0) { end(); return; }
  show(i);
}

// the saved step must belong to this page; otherwise the reader has wandered off and the tour stops
const firstStepFor = (i) => (STEPS[i] && onThisPage(STEPS[i]) ? i : -1);
const isPageTour = () => TOUR !== "home";

function build() {
  if (ui) return;
  const ring = document.createElement("div");
  ring.className = "tour-ring";
  ring.setAttribute("aria-hidden", "true");
  const card = document.createElement("div");
  card.className = "tour-card";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "false");
  card.setAttribute("aria-labelledby", "tour-title");
  card.setAttribute("aria-describedby", "tour-text");
  // several things highlighted at once ("marks"): each gets its own ring, and one layer dims the rest of the page
  const dim = document.createElement("div");
  dim.className = "tour-dim";
  dim.setAttribute("aria-hidden", "true");
  dim.hidden = true;
  document.body.append(dim, ring, card);
  card.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tour]");
    if (!b) return;
    if (b.dataset.tour === "next") next();
    else if (b.dataset.tour === "jump") jump();
    else if (b.dataset.tour === "back") back();
    else quit();
  });
  document.addEventListener("keydown", onKey);
  window.addEventListener("resize", queue);
  window.addEventListener("scroll", queue, { passive: true });
  // follow layout changes that happen without scrolling (charts drawing, sections opening)
  const ro = new ResizeObserver(queue);
  ro.observe(document.body);
  ui = { ring, card, ro, dim, extras: [] };
}

function onKey(e) {
  if (index < 0) { if (index === -2 && e.key === "Escape") e.preventDefault(); return; }
  if (e.key === "Escape") { e.preventDefault(); quit(); }
  else if (e.key === "ArrowRight" && !isTyping(e)) { e.preventDefault(); next(); }
  else if (e.key === "ArrowLeft" && !isTyping(e)) { e.preventDefault(); back(); }
}
const isTyping = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "");

async function show(i) {
  build();
  index = i;
  const saved = store.get("tour", {}) || {};
  store.set("tour", { ...saved, t: TOUR, i, v: TOUR_VERSION });
  const s = STEPS[i];
  // the first card after a page load may wait for the page to draw (up to 8 s); later cards skip a part the page
  // doesn't have quickly
  current = s.target ? await waitFor(s.target, shownHere++ ? 1200 : 8000, s) : null;
  if (index !== i) return;                       // the reader moved on while we waited
  if (s.target && !current) { advance(i, +1); return; }   // this page doesn't have it: skip the step
  ui.card.innerHTML = `
    <div class="tour-card__top">
      <span class="tour-card__count">${count(i)}</span>
      <button class="tour-card__close" type="button" data-tour="skip" aria-label="Skip the tour">${icon("close", { size: 16 })}</button>
    </div>
    <h2 class="tour-card__title" id="tour-title">${esc(s.title)}</h2>
    <p class="tour-card__text" id="tour-text">${esc(s.text)}</p>
    ${s.note && s.go && !s.target && pageOf() !== "situation" ? `<p class="tour-card__note">${esc(s.note)}</p>` : ""}
    <div class="tour-card__progress" aria-hidden="true">${partOf(i).map((k) => `<span class="${k === i ? "on" : k < i ? "done" : ""}"></span>`).join("")}</div>
    ${s.part === "Home" && !s.go ? `<p class="tour-card__jump"><button class="linklike small" type="button" data-tour="jump">Skip to the example page &rsaquo;</button></p>` : ""}
    <div class="tour-card__actions">
      <button class="linklike tour-card__skip" type="button" data-tour="skip">Skip tour</button>
      <span class="tour-card__nav">${i > 0 ? '<button class="btn btn--ghost" type="button" data-tour="back">Back</button>' : ""}
      <button class="btn btn--primary" type="button" data-tour="next">${s.last ? "Done" : s.go && s.target ? esc(s.note || "Next") : "Next"}</button></span>
    </div>`;
  ui.card.classList.toggle("tour-card--center", !current);
  ui.ring.classList.toggle("tour-ring--full", !current);
  if (!current) drawMarks([], null, 0, 0, 0);
  if (!current) ui.ring.style.left = ui.ring.style.top = ui.ring.style.width = ui.ring.style.height = "";
  document.body.classList.add("touring");
  if (current) settle(current, i);
  place();
  // follow the target while it scrolls into view
  if (current && !reduced()) setTimeout(place, 350);
  ui.card.querySelector('[data-tour="next"]').focus({ preventScroll: true });
}

// ------------------------------------------------------------------ where the target and the card go
// The card never covers its target (nor anything a step asks to keep clear): it goes below, above or beside
// the target, flipping sides when there is no room. A target taller than the free screen is highlighted only
// in its top part, scrolled just under the top bar, with the card under that part.
const GAP = 14;
const inTopbar = (el) => !!el.closest(".topbar");
/** The top of the free area: below the sticky top bar and, on phones, the sticky step strip of a situation page. */
function areaTop() {
  let top = 0;
  document.querySelectorAll(".topbar, .sit__rail").forEach((e) => {
    const cs = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    // where the bar sits once it sticks (before the page scrolls, the step strip is still lower down)
    const stick = parseFloat(cs.top);
    if ((cs.position === "sticky" || cs.position === "fixed") && Number.isFinite(stick) && stick < 160 && r.height < 160 && r.height > 0) {
      top = Math.max(top, stick + r.height);
    }
  });
  return top;
}
const phoneCard = () => document.documentElement.clientWidth < 600;
/** The space the target may use: on phones the card is docked at the bottom of the screen. */
function areaBottom() {
  if (phoneCard() && ui?.card) return window.innerHeight - 16 - ui.card.offsetHeight - GAP;
  return window.innerHeight - 16;
}
const cardH = () => ui?.card?.offsetHeight || 220;

/** Bring the target into view so that it and the card both fit: the pair centred when they fit, otherwise the
 *  target's top just below the top bar. Targets in the top bar never scroll the page. */
function scrollToTarget(el, instant = false) {
  if (inTopbar(el)) return;
  const r = rectOf(el);
  const top0 = areaTop() + 12;
  const bottom = areaBottom();
  const need = phoneCard() ? r.height : r.height + GAP + cardH();
  const room = bottom - top0;
  const want = need <= room && !phoneCard() ? top0 + (room - need) / 2 : top0;
  const y = window.scrollY + r.top - want;
  window.scrollTo({ top: Math.max(0, y), behavior: instant || reduced() ? "instant" : "smooth" });
}

/** Scroll to the target, then check again as charts above it finish drawing (they can push it down). */
function settle(el, i) {
  scrollToTarget(el);
  [450, 1000, 1700, 2600].forEach((ms) => setTimeout(() => {
    if (index !== i || !el.isConnected) return;
    if (!inTopbar(el)) {
      const r = el.getBoundingClientRect();
      const visible = r.top >= areaTop() - 4 && r.top < areaBottom() - 60;
      if (!visible) scrollToTarget(el, true);
    }
    place();
  }, ms));
}

function waitFor(sel, ms = 8000, step = null) {
  const t0 = performance.now();
  const sels = Array.isArray(sel) ? sel : [sel];
  return new Promise((resolve) => {
    (function poll() {
      // a list of targets: the first one this page has (e.g. Compare sources, else Limitations)
      const el = sels.map((x) => document.querySelector(x)).find((x) => x && x.getBoundingClientRect().width > 0) || document.querySelector(sels[0]);
      // phones: the number switch card points at the menu button too, like Learn (one place to look on a phone)
      const menuVis = document.querySelector(".topbar__menu-btn");
      if ((step?.phoneMenu || el?.matches(".topbar__fmt")) && phoneCard() && menuVis && menuVis.getBoundingClientRect().width > 0) return resolve(menuVis);
      if (el && el.getBoundingClientRect().width > 0) return resolve(el);
      // phones: How to use and My collection are inside the top-bar menu, so point at the menu button
      const menuBtn = el?.closest("#topbar-menu") && document.querySelector(".topbar__menu-btn");
      if (menuBtn && menuBtn.getBoundingClientRect().width > 0) return resolve(menuBtn);
      if (performance.now() - t0 > ms) return resolve(null);
      setTimeout(poll, 120);
    })();
  });
}

function queue() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(place);
}

const box = (l, t, w, h) => ({ left: l, top: t, right: l + w, bottom: t + h, width: w, height: h });
const hit = (a, b, m = 4) => a.left < b.right + m && b.left < a.right + m && a.top < b.bottom + m && b.top < a.bottom + m;
const union = (rs) => box(Math.min(...rs.map((r) => r.left)), Math.min(...rs.map((r) => r.top)),
  Math.max(...rs.map((r) => r.right)) - Math.min(...rs.map((r) => r.left)), Math.max(...rs.map((r) => r.bottom)) - Math.min(...rs.map((r) => r.top)));

/** The target's box: with the step's "also" elements, one box around them all (e.g. Back, the number switch and
 *  Learn). On phones a step that points at the menu button is just that button. */
function rectOf(el) {
  const s = STEPS[index];
  const r = el.getBoundingClientRect();
  if (!s?.also || el.matches(".topbar__menu-btn")) return r;
  const rs = [r, ...s.also.map((x) => document.querySelector(x)).filter((e) => e && e.getBoundingClientRect().width > 0).map((e) => e.getBoundingClientRect())];
  return union(rs);
}

/** The other things a step highlights at the same time ("marks"), padded like the ring. None when, on a phone, the
 *  step points at the menu button. */
function markBoxes(pad) {
  const s = STEPS[index];
  if (!s?.marks || !current || current.matches(".topbar__menu-btn")) return [];
  return s.marks.map((x) => document.querySelector(x)).filter((e) => e && e !== current && e.getBoundingClientRect().width > 0)
    .map((e) => { const r = e.getBoundingClientRect(); return box(r.left - pad, r.top - pad, r.width + pad * 2, r.height + pad * 2); });
}
/** One ring per mark, and one dim layer with a hole for the target and for each mark (the main ring stops dimming). */
function drawMarks(M, H, pad, vw, vh) {
  const multi = M.length > 0;
  ui.ring.classList.toggle("tour-ring--multi", multi);
  ui.dim.hidden = !multi;
  while (ui.extras.length < M.length) {
    const x = document.createElement("div");
    x.className = "tour-ring tour-ring--multi tour-ring--extra";
    x.setAttribute("aria-hidden", "true");
    document.body.insertBefore(x, ui.card);
    ui.extras.push(x);
  }
  ui.extras.forEach((x, k) => {
    const b = M[k];
    x.hidden = !b;
    if (b) Object.assign(x.style, { left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px` });
  });
  if (!multi) { ui.dim.style.clipPath = ""; return; }
  const holes = [box(H.left - pad, H.top - pad, H.width + pad * 2, H.height + pad * 2), ...M]
    .map((b) => `M${b.left} ${b.top}H${b.right}V${b.bottom}H${b.left}Z`).join("");
  ui.dim.style.clipPath = `path(evenodd, "M0 0H${vw}V${vh}H0Z${holes}")`;
}

/** The part of the target to highlight: all of it, or its top part when it is taller than the free screen. */
function highlight(el) {
  const r = rectOf(el);
  if (inTopbar(el)) return box(r.left, r.top, r.width, r.height);
  if (phoneCard()) {
    // phones: the part of the target that is on screen above the docked card (a target near the end of a short
    // page can't scroll any higher, so the card would otherwise sit on it)
    const t = Math.max(r.top, areaTop());
    const bottom = Math.min(r.bottom, areaBottom());
    return bottom - t >= 40 ? box(r.left, t, r.width, bottom - t) : box(r.left, r.top, r.width, r.height);
  }
  const free = areaBottom() - (areaTop() + 12) - GAP - cardH();
  const h = r.height > free ? Math.max(120, free) : r.height;
  return box(r.left, r.top, r.width, h);
}

function place() {
  if (!ui || index < 0) return;
  const card = ui.card;
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const phone = phoneCard();
  card.classList.toggle("tour-card--docked", phone && !!current);
  if (!current) {
    card.style.left = card.style.top = card.style.width = "";
    return;
  }
  const H = highlight(current);
  const pad = 6;
  Object.assign(ui.ring.style, {
    left: `${H.left - pad}px`, top: `${H.top - pad}px`, width: `${H.width + pad * 2}px`, height: `${H.height + pad * 2}px`,
  });
  const M = markBoxes(pad);
  drawMarks(M, H, pad, vw, vh);
  if (phone) { card.style.left = card.style.top = card.style.width = ""; return; }   // docked at the bottom of the screen
  // what the card must keep clear: the highlighted part and anything the step names
  const s = STEPS[index];
  const keep = [box(H.left - pad, H.top - pad, H.width + pad * 2, H.height + pad * 2),
    ...(s.avoid || []).map((sel) => document.querySelector(sel)).filter(Boolean).map((e) => e.getBoundingClientRect())];
  const U = union(keep);              // the card is placed around the main target (and what it must avoid) ...
  keep.push(...M);                     // ... and never covers the other things the step highlights
  const top0 = areaTop() + 8;
  card.style.width = "";
  const w0 = card.offsetWidth;
  const fits = (b) => b.left >= 16 && b.right <= vw - 16 && b.top >= top0 && b.bottom <= vh - 16 && !keep.some((k) => hit(b, k));
  const clampX = (x, w) => Math.min(Math.max(16, x), vw - w - 16);
  const clampY = (y, h) => Math.min(Math.max(top0, y), vh - h - 16);
  const tryAt = (where) => {
    let w = w0;
    if (where === "right" || where === "left") {
      const space = where === "right" ? vw - 16 - (U.right + GAP) : U.left - GAP - 16;
      if (space < 260) return null;          // a narrower card beside the target beats one on top of it
      w = Math.min(w0, space);
    }
    card.style.width = `${w}px`;
    const h = card.offsetHeight;
    const cx = U.left + U.width / 2 - w / 2;
    const b = where === "below" ? box(clampX(cx, w), U.bottom + GAP, w, h)
      : where === "above" ? box(clampX(cx, w), U.top - GAP - h, w, h)
      : where === "right" ? box(U.right + GAP, clampY(U.top, h), w, h)
      : box(U.left - GAP - w, clampY(U.top, h), w, h);
    return fits(b) ? b : null;
  };
  const order = s.side ? ["right", "left", "below", "above"] : ["below", "above", "right", "left"];
  let at = null;
  for (const where of order) { at = tryAt(where); if (at) break; }
  if (!at) {               // nowhere fits (a very small window): below the highlight, as far down as the screen allows
    card.style.width = "";
    const h = card.offsetHeight;
    at = box(clampX(H.left + H.width / 2 - w0 / 2, w0), clampY(U.bottom + GAP, h), w0, h);
  }
  card.style.left = `${Math.round(at.left)}px`;
  card.style.top = `${Math.round(at.top)}px`;
}

const onThisPage = (st) => !st.page || st.page === "*" || st.page === pageOf();
const urlFor = (st) => (st.page === "situation" ? EXAMPLE : "index.html");

/** Go one step forward or back; a step on another page opens that page and the tour resumes there. */
function advance(from, dir) {
  const i = from + dir;
  if (i < 0) return;
  if (i >= STEPS.length) { if (isPageTour()) endHere(); else end(); return; }
  if (onThisPage(STEPS[i])) { show(i); return; }
  store.set("tour", { t: TOUR, i, v: TOUR_VERSION });
  location.href = STEPS[from].go && dir > 0 ? STEPS[from].go : urlFor(STEPS[i]);
}

/** The steps in the same part as step i (the home tour: home, then the example page; else the whole tour). */
const partOf = (i) => STEPS.map((x, k) => (x.part === STEPS[i].part ? k : -1)).filter((k) => k >= 0);
function count(i) {
  const ks = partOf(i);
  return `${STEPS[i].part ? `${STEPS[i].part} · ` : ""}${ks.indexOf(i) + 1} of ${ks.length}`;
}
/** Part 1 of the home tour: straight on to the example page. */
function jump() {
  const k = STEPS.findIndex((x) => x.part === "Example page");
  if (k < 0) return;
  store.set("tour", { t: TOUR, i: k, v: TOUR_VERSION });
  location.href = EXAMPLE;
}

function next() {
  if (STEPS[index].last) { if (isPageTour()) { endHere(); return; } finish(); return; }
  advance(index, +1);
}

/** A page tour ends where it started: on this page, at the reader's own scroll position. */
function endHere() {
  const y = startY;
  end();
  window.scrollTo({ top: y, behavior: "instant" });
  document.getElementById("tour-btn")?.focus({ preventScroll: true });
}

// ------------------------------------------------------------------ the ending
// The tour brought the reader to the example page, so it takes them back home: after a short closing card when
// they finish, straight away when they skip. On arrival the top bar's How to use button pulses (see home.js).
// Saved progress is cleared first, so the tour never resumes on its own.
export const RETURN_KEY = "wv1:tour-return";
function goHome(kind) {
  try { sessionStorage.setItem(RETURN_KEY, kind); } catch { /* storage blocked: no pulse, still home */ }
  location.href = "index.html";            // the cross-document view transition (skipped with reduced motion)
}

/** Done on the last card: "You're all set" for about 1.5 s, then home. */
function finish() {
  store.remove("tour");
  const away = pageOf() !== "home";
  index = -2;                              // keys and buttons do nothing while the closing card shows
  current = null;
  ui.card.innerHTML = `<div class="tour-card__done" role="status">${icon("check", { size: 28 })}
      <p class="tour-card__title" id="tour-title">You're all set. Pick any situation to start.</p></div>`;
  ui.card.classList.add("tour-card--center", "tour-card--done");
  ui.card.classList.remove("tour-card--docked");
  ui.card.style.left = ui.card.style.top = ui.card.style.width = "";
  ui.ring.classList.add("tour-ring--full");
  drawMarks([], null, 0, 0, 0);
  ui.ring.style.left = ui.ring.style.top = ui.ring.style.width = ui.ring.style.height = "";
  setTimeout(() => {
    if (away) { goHome("done"); return; }
    end();
  }, 1500);
}

/** Skip tour, X or Esc: on the example page, back home (no closing card); on the home page, just close. */
function quit() {
  store.remove("tour");
  if (isPageTour()) { endHere(); return; }
  if (pageOf() !== "home") { goHome("skip"); return; }
  end();
}

function back() {
  if (index > 0) advance(index, -1);
}

function end() {
  store.remove("tour");
  index = -1;
  current = null;
  document.body.classList.remove("touring");
  if (ui) {
    ui.ring.remove();
    ui.card.remove();
    ui.dim.remove();
    ui.extras.forEach((x) => x.remove());
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("resize", queue);
    window.removeEventListener("scroll", queue);
    ui.ro.disconnect();
    ui = null;
  }
}
