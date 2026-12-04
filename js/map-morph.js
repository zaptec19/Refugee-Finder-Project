// The map as one object: the mini map travels into the side panel when it opens, and back to its place when it
// closes. A stand-in (a static copy of the map's drawing, like js/morph.js uses for the home globe) does the
// travelling; the live maps are never redrawn during the flight. Only transform and opacity move.
//   prepare(mini)    before the page re-flows: where the mini map is, and the stand-in on top of it (the mini map is
//                    hidden with visibility, so its space stays reserved and nothing shifts)
//   open(target)     fly to the panel's map area (measured where it will end up, without the panel's own slide)
//   land(mapArea)    the big map is drawn: it fades in over the stand-in, which then goes
//   closeStart()     the big map's place: the stand-in takes over (its labels and the panel's controls fade)
//   closeFly(rectOf) fly back to where the mini map will be once the page has re-flowed; the mini map shows again
//   release()        the panel shows something else (or is gone): the mini map comes back at once
// A new flight always starts from where the stand-in is, so an open interrupted by a close (or the reverse) turns
// round without a jump. If the mini map's place is off screen, the stand-in fades where it is instead of flying.
// Reduced motion: no travelling; the maps fade.
import { reducedMotion } from "./motion.js";

export const MORPH_OPEN_MS = 320;
export const MORPH_CLOSE_MS = 220;
const FADE_MS = 150;

/** cubic-bezier(x1, y1, x2, y2) as a function of progress (the curves js/popout.js uses). */
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (t) => ((ax * t + bx) * t + cx) * t;
  const Y = (t) => ((ay * t + by) * t + cy) * t;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 24; i++) { const v = X(t); if (Math.abs(v - x) < 1e-5) break; if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; }
    return Y(t);
  };
}
const EASE = bezier(0.2, 0.8, 0.2, 1);          // js/popout.js EASE_OUT

// one stand-in for the whole site (an open and a close of two different panels can hand it on)
const S = { gen: 0, cardAnim: null, cardTimer: 0, l0: null, col: null, el: null, mini: null, rect: null, base: 0, raf: 0, flight: null, hidden: null, area: null, fades: [] };

// on screen: works for DOMRects and for plain {left, top, width, height}
const vis = (r) => !!r && r.width > 0 && r.top + r.height > 0 && r.top < innerHeight && r.left + r.width > 0 && r.left < document.documentElement.clientWidth;
const box = (r) => ({ left: r.left, top: r.top, width: r.width, height: r.height });

/** A static copy of an svg, with its ids renamed so they don't clash with the live map's (clip paths, markers). */
function copyOf(svg, drop = "") {
  const c = svg.cloneNode(true);
  if (drop) c.querySelectorAll(drop).forEach((n) => n.remove());
  c.removeAttribute("role");
  c.removeAttribute("aria-label");
  c.querySelectorAll("[tabindex]").forEach((n) => n.removeAttribute("tabindex"));
  const html = c.outerHTML.replace(/\b(mgl?\d+)-/g, "s$1-");
  const t = document.createElement("template");
  t.innerHTML = html;
  return t.content.firstElementChild;
}

/** The mini map's resting place: its button lifts 2 px on hover and focus, which is not where it lives. */
function restingRect(mini, svg) {
  const t = mini.style.transform, tr = mini.style.transition;
  mini.style.transition = "none";
  mini.style.transform = "none";
  const r = box(svg.getBoundingClientRect());
  mini.style.transform = t;
  mini.style.transition = tr;
  return r;
}

function place(r) {
  S.rect = r;
  const k = r.width / S.base;
  S.el.style.transform = `translate(${r.left}px, ${r.top}px) scale(${k})`;
}

function ensure(svg, rect) {
  if (S.el) return S.el;
  const el = document.createElement("div");
  el.className = "map-standin";
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = '<div class="map-standin__big"></div><div class="map-standin__mini"></div>';
  el.querySelector(".map-standin__mini").append(copyOf(svg));
  document.body.append(el);
  S.el = el;
  S.base = Math.max(rect.width, 1);
  el.style.width = el.style.height = `${S.base}px`;
  place(rect);
  return el;
}

function stopFlight() {
  cancelAnimationFrame(S.raf);
  S.raf = 0;
  S.flight?.done();
  S.flight = null;
}

/** Move the stand-in from where it is to `to` in `ms`; the size never grows past its base (no blurry upscaling). */
function fly(to, ms) {
  stopFlight();
  const from = S.rect;
  // re-base to the larger of the two sizes so the copy is only ever drawn smaller than its own size
  const big = Math.max(from.width, to.width);
  if (Math.abs(big - S.base) > 0.5) { S.base = big; S.el.style.width = S.el.style.height = `${big}px`; place(from); }
  return new Promise((resolve) => {
    const t0 = performance.now();
    S.flight = { done: resolve, to };
    const step = (now) => {
      const p = Math.min(1, (now - t0) / ms);
      const e = EASE(p);
      place({ left: from.left + (to.left - from.left) * e, top: from.top + (to.top - from.top) * e,
        width: from.width + (to.width - from.width) * e, height: from.height + (to.height - from.height) * e });
      if (p < 1) S.raf = requestAnimationFrame(step);
      else { S.raf = 0; S.flight = null; resolve(); }
    };
    S.raf = requestAnimationFrame(step);
  });
}

function fade(el, from, to, ms) {
  const a = el.animate([{ opacity: from }, { opacity: to }], { duration: ms, easing: "ease-out", fill: "forwards" });
  S.fades.push(a);
  return a.finished.catch(() => {});
}

// ---- the mini map's card (its border, background, caption, legend, borders note and pin button) goes with the map:
// it fades out as the map takes off (120 ms) and is hidden (visibility, so its space stays; inert and aria-hidden, so it
// can't be reached) while the map is in the panel. On the way back it fades in over the last 150 ms of the flight,
// ending as the map lands; only then does it become reachable again. A reversal fades from its current opacity.
const CARD_OUT_MS = 120;
const CARD_IN_MS = 150;
const cardOf = (mini) => mini.closest(".mini-globe") || mini.parentElement;
const opacityOf = (el) => (el.classList.contains("is-morph-away") ? 0 : +getComputedStyle(el).opacity);

function hideCard(card, ms) {
  if (!card) return;
  clearTimeout(S.cardTimer);
  const from = S.cardAnim || card.classList.contains("is-morph-away") ? opacityOf(card) : 1;
  S.cardAnim?.cancel();
  S.cardAnim = null;
  card.inert = true;
  card.setAttribute("aria-hidden", "true");
  if (!ms || from <= 0.01) { card.classList.add("is-morph-away"); return; }
  const a = card.animate([{ opacity: from }, { opacity: 0 }], { duration: ms * from, easing: "ease-out", fill: "forwards" });
  S.cardAnim = a;
  a.finished.then(() => { if (S.cardAnim === a) { card.classList.add("is-morph-away"); a.cancel(); S.cardAnim = null; } }, () => {});
}
/** Fade the card back in over `ms` (0: at once); resolves when it is fully back and reachable (or was turned round). */
async function showCard(card, ms) {
  if (!card) return;
  clearTimeout(S.cardTimer);
  const from = opacityOf(card);
  S.cardAnim?.cancel();
  S.cardAnim = null;
  card.classList.remove("is-morph-away");
  if (ms && from < 0.99) {
    const a = card.animate([{ opacity: from }, { opacity: 1 }], { duration: ms * (1 - from), easing: "ease-out", fill: "forwards" });
    S.cardAnim = a;
    try { await a.finished; } catch { return; }                // turned round (opened again): it stays hidden
    if (S.cardAnim !== a) return;
    a.cancel();
    S.cardAnim = null;
  }
  card.inert = false;
  card.removeAttribute("aria-hidden");
}

function hideMini(mini, ms = 0) {
  if (S.hidden && S.hidden !== mini) { S.hidden.classList.remove("is-morph-hidden"); showCard(cardOf(S.hidden), 0); }
  mini.classList.add("is-morph-hidden");
  S.hidden = mini;
  hideCard(cardOf(mini), ms);
}
/** The map itself is back (the card follows with showCard). */
function showMini() {
  S.hidden?.classList.remove("is-morph-hidden");
  S.hidden = null;
}
function drop() {
  stopFlight();
  S.el?.remove();
  S.el = null;
  S.rect = null;
}

// ---- the card's space closes up while the map is in the panel (split view only; the phone sheet covers the page).
// The wrapper is the side block on a situation page (.sit__side) or the card itself on a country page. Where it is:
//   "rows"  above the brief (narrower pages): its height and vertical margins/padding animate to 0, so the brief glides up
//   "col"   a side column beside the brief (wide pages): the grid's side track animates to 0, so no empty column is left
//   "head"  beside the country page's title: its height animates to 0 (its width stays: a narrowing card would make the
//           title re-wrap mid-animation, and the hidden card's width beside the title is not a visible gap)
// It only animates when the card took that same space before the panel opened (else the space was never there and it
// just closes at once), in step with the map's flight (same duration and easing), and only the wrapper (or the grid's
// track list) is animated. Reduced motion: at once.
const COLL = "is-morph-collapsed";
const COLL_COL = "is-morph-col";
const EASE_CSS = "cubic-bezier(0.2, 0.8, 0.2, 1)";
const wrapperOf = (card) => card?.closest(".sit__side") || card;
const modeOf = (w) => (!w.classList.contains("sit__side") ? "head" : getComputedStyle(w).gridColumnStart === "3" ? "col" : "rows");
function boxOf(w) {
  const cs = getComputedStyle(w);
  const r = w.getBoundingClientRect();
  return { height: `${r.height}px`, width: `${r.width}px`, marginTop: cs.marginTop, marginBottom: cs.marginBottom, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom };
}
const ZERO = { height: "0px", marginTop: "0px", marginBottom: "0px", paddingTop: "0px", paddingBottom: "0px" };
const tracks = (sit) => getComputedStyle(sit).gridTemplateColumns;
/** Stop a running collapse/expand where it is; returns its current keyframe values (null if none ran). */
function haltSpace() {
  const c = S.space;
  if (!c?.anim) return null;
  const now = c.kind === "grid" ? { gridTemplateColumns: tracks(c.el) } : { ...boxOf(c.el), width: undefined };
  c.anim.cancel();
  S.space = null;
  return now;
}
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

function collapseSpace(card, { sheet, reduced, ms }) {
  const w = wrapperOf(card);
  if (!w || sheet) return Promise.resolve();
  const mode = S.col?.mode || modeOf(w);
  const from = haltSpace();
  const was = S.l0;
  S.col = { w, mode };
  const done = () => { w.classList.add(COLL); if (mode === "col") w.classList.add(COLL_COL); };
  const same = was && (mode === "head" || was.mode === mode);
  if (reduced || !ms || (!from && !same)) { done(); return Promise.resolve(); }
  let anim;
  if (mode === "col") {
    const sit = w.parentElement;
    const a = from?.gridTemplateColumns || tracks(sit);
    done();
    const b = tracks(sit);
    anim = sit.animate([{ gridTemplateColumns: a }, { gridTemplateColumns: b }], { duration: ms, easing: EASE_CSS });
    S.space = { el: sit, anim, kind: "grid", mode };
  } else {
    const f = from || { ...was.box, width: undefined };
    done();
    const to = ZERO;
    anim = w.animate([{ ...clean(f), overflow: "hidden" }, { ...to, overflow: "hidden" }], { duration: ms, easing: EASE_CSS });
    S.space = { el: w, anim, kind: "box", mode };
  }
  return anim.finished.then(() => { if (S.space?.anim === anim) S.space = null; }, () => {});
}

/** The card's space opens again. `measure()` reads the landing place with the space fully open (called while it is). */
function expandSpace({ reduced, ms, measure }) {
  const c = S.col;
  if (!c) return measure();
  const { w, mode } = c;
  const from = haltSpace();
  const collapsedTracks = mode === "col" ? tracks(w.parentElement) : null;
  w.classList.remove(COLL, COLL_COL);
  S.col = null;
  const to = measure();                                 // the closed layout, card at full size (before any frame is drawn)
  const mode2 = modeOf(w);
  if (reduced || !ms || mode2 !== mode) return to;     // a different place now (e.g. back in the side column): no glide
  if (mode === "col") {
    const sit = w.parentElement;
    const a = from?.gridTemplateColumns || collapsedTracks;
    const b = tracks(sit);
    if (a !== b) S.space = { el: sit, kind: "grid", mode, anim: sit.animate([{ gridTemplateColumns: a }, { gridTemplateColumns: b }], { duration: ms, easing: EASE_CSS }) };
  } else {
    const full = boxOf(w);
    const f = from || ZERO;
    const t = { ...full, width: undefined };
    S.space = { el: w, kind: "box", mode, anim: w.animate([{ ...clean(f), overflow: "hidden" }, { ...clean(t), overflow: "hidden" }], { duration: ms, easing: EASE_CSS }) };
  }
  const anim = S.space?.anim;
  anim?.finished.then(() => { if (S.space?.anim === anim) S.space = null; }, () => {});
  return to;
}

/** The controller for one mini map: `mini` is the element that holds its svg (the button, or the figure). */
export function mapMorph(mini) {
  const svgOf = () => mini.querySelector("svg");
  let reduced = false;
  return {
    mini,
    prepare() {
      reduced = reducedMotion();
      S.gen++;
      S.mini = mini;
      if (!S.hidden) {
        const sv = svgOf();
        S.home = sv ? { rect: restingRect(mini, sv), y: scrollY } : null;
        S.openY = null;
        const w = wrapperOf(cardOf(mini));
        S.l0 = w && !S.col ? { mode: modeOf(w), box: boxOf(w) } : S.l0;
      }
      S.fades.forEach((a) => a.cancel());
      S.fades = [];
      if (reduced) { drop(); hideMini(mini, CARD_OUT_MS); return; }
      const svg = svgOf();
      const r = svg?.getBoundingClientRect();
      // already flying (a close turned round): carry on from where it is; else start on the mini map if it's on screen
      if (!S.el && svg && vis(r)) ensure(svg, box(r));
      hideMini(mini, CARD_OUT_MS);
    },
    /** After the page has re-flowed for the panel: close up the card's space (split view only). */
    collapse({ sheet = false } = {}) {
      return collapseSpace(cardOf(mini), { sheet, reduced, ms: MORPH_OPEN_MS });
    },
    /** Is the card above what the reader can see (so its space changing must not move the text they are reading)? */
    cardAbove() {
      const w = wrapperOf(cardOf(mini));
      const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--topbar-h")) || 56;
      return !!w && w.getBoundingClientRect().bottom <= top + 1;
    },
    open(target, panel) {
      if (!target) return Promise.resolve();
      target.style.opacity = "0";
      S.area = target;
      if (reduced || !S.el) return Promise.resolve();
      // where the map area will be once the panel has slid in (its own transform left out)
      const t = panel?.style.transform || "";
      if (panel) panel.style.transform = "none";
      const r = box(target.getBoundingClientRect());
      if (panel) panel.style.transform = t;
      return fly(r, MORPH_OPEN_MS);
    },
    async land(area) {
      const gen = S.gen;
      S.openY = scrollY;                                   // the page's scroll once the panel has opened
      if (!area?.isConnected) { drop(); return; }
      area.style.opacity = "";
      if (!S.el || reduced) { if (reduced) await fade(area, 0, 1, FADE_MS); drop(); return; }
      if (S.flight) await new Promise((r) => { const f = S.flight; const d = f.done; f.done = () => { d(); r(); }; });
      if (gen !== S.gen) return;                        // closing already: the stand-in is on its way back
      await fade(area, 0, 1, FADE_MS);
      if (gen === S.gen && S.area === area) drop();
    },
    closeStart(area) {
      reduced = reducedMotion();
      S.gen++;
      S.fades.forEach((a) => a.cancel());
      S.fades = [];
      if (!S.hidden) return false;                      // this map never hid the mini map: nothing to bring back
      if (reduced) return true;
      const bigSvg = area?.querySelector(".mgl__svg svg");
      const r = area?.getBoundingClientRect();
      if (!S.el && vis(r)) {
        // the big map's drawing without its figures, cross-fading into the mini map's as it shrinks
        ensure(svgOf() || bigSvg, box(r));
        if (bigSvg) {
          const b = S.el.querySelector(".map-standin__big");
          b.replaceChildren(copyOf(bigSvg, ".mgl-texts, .mgl-lite"));
          S.el.querySelector(".map-standin__mini").style.opacity = "0";
          fade(b, 1, 0, MORPH_CLOSE_MS * 0.6);
          fade(S.el.querySelector(".map-standin__mini"), 0, 1, MORPH_CLOSE_MS * 0.6);
        }
      }
      if (area) area.style.opacity = "0";
      return true;
    },
    async closeFly(rectOf) {
      const gen = S.gen;
      if (!S.hidden) { drop(); return; }
      const svg = svgOf();
      const card = cardOf(mini);
      if (reduced || !S.el || !svg) {
        expandSpace({ reduced: true, ms: 0, measure: () => null });
        drop();
        showMini();
        await showCard(card, reduced ? CARD_IN_MS : 0);
        return;
      }
      // the card's space opens again; the landing place is measured with it fully open, before the first frame
      const to = expandSpace({ reduced, ms: MORPH_CLOSE_MS, measure: () => {
        const t0 = mini.style.transform, tr0 = mini.style.transition;
        mini.style.transition = "none"; mini.style.transform = "none";     // its resting place, not a hover lift
        const r = rectOf(svg);
        mini.style.transform = t0; mini.style.transition = tr0;
        return r;
      } });
      let cardBack;
      if (vis(to)) {
        // the card fades in over the flight's last 150 ms, so it is fully back as the map lands
        const cardIn = new Promise((r) => { S.cardTimer = setTimeout(() => r(showCard(card, CARD_IN_MS)), Math.max(0, MORPH_CLOSE_MS - CARD_IN_MS)); });
        await fly(to, MORPH_CLOSE_MS);
        cardBack = cardIn;
      } else {
        // its place is off screen (the page was scrolled): no flight across the screen, the copy just fades
        stopFlight();
        cardBack = showCard(card, CARD_IN_MS);
        await fade(S.el, 1, 0, MORPH_CLOSE_MS);
      }
      if (gen !== S.gen) return;                       // turned round on the way (an open in between takes over)
      showMini();
      drop();
      await cardBack;                                  // reachable again before focus returns to the map button
    },
    release() {
      S.fades.forEach((a) => a.cancel());
      S.fades = [];
      if (S.area) S.area.style.opacity = "";
      drop();
      const card = S.hidden ? cardOf(S.hidden) : null;
      expandSpace({ reduced: true, ms: 0, measure: () => null });
      showMini();
      showCard(card, 0);
    },
    get busy() { return !!S.flight; },
    /** Going home: if the reader hasn't scrolled since the panel opened, closing puts the page back exactly as it was
     *  before it opened (its scroll, and the mini map's place). Else null: the page stays where the reader is. */
    home() {
      if (!S.home || S.openY == null || Math.abs(scrollY - S.openY) > 1) return null;
      return S.home;
    },
  };
}

/** Test hook: the stand-in, where it is, and which map is hidden. */
globalThis.wv1MapMorph = { state: () => ({ standIn: !!S.el, rect: S.rect, flying: !!S.flight, hidden: !!S.hidden, home: S.home, openY: S.openY, collapsed: S.col?.mode || null, spaceAnim: !!S.space }) };
