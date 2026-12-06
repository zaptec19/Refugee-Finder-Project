// "Where this number comes from": the source trace for any number on the site, in the split side panel
// beside the page (a bottom sheet on phones), js/popout.js.
// Every value shown comes from the situation file or data/web/rows/ (the rows behind a labelled sum).
// Nothing here calculates a figure: shares, sums and differences were computed in the pipeline and are only
// explained here, with their inputs.
import { esc, fmt, numHTML, pctHTML, applyNumbers, mode, setMode } from "./format.js";
import { getJSON, getOptionalJSON, countries as loadCountries, sources as loadSources, glossary as loadGlossary, measures as loadMeasures } from "./data.js";
import { icon } from "./icons.js";
import { pin, has, syncPins } from "./collection.js";
import { cite, STYLES } from "./cite.js";
import { reviewNote, unverifiedTag } from "./review.js";
import { openSide, pushSide, closeSide, sheetMode, phoneWidth } from "./popout.js";

export const LABEL = {
  refugees: "Refugees", asylum_seekers: "Asylum seekers", oip: "Other people in need of international protection",
  idps_unhcr: "People displaced by conflict (UNHCR count)", idps_idmc_conflict: "People displaced by conflict and violence (IDMC count)",
  idps_idmc_disaster: "People displaced by disasters (IDMC count)",
};
const INSIDE = ["idps_unhcr", "idps_idmc_conflict", "idps_idmc_disaster", "idmc_conflict_new", "idmc_disaster_new"];
const STILL_INSIDE = new Set(["idps_unhcr", "idps_idmc_conflict", "idps_idmc_disaster"]);
const SUM_RE = /^Sum of (\d+) (host countries|rows|disaster events)/;
const ROWS_FILE = { returned_refugees: "returns" };
const same = (a, b) => a !== null && a !== undefined && b !== null && b !== undefined && Number(a) === Number(b);

// =================================================================== context: one situation's figures
/** Helpers for one situation: labels, collection items and finding the figure behind a displayed number. */
export function traceContext(S, SRC, MEAS, GLOSS) {
  const hostName = (iso) => S.hosts_latest?.find((x) => x.host_iso3 === iso)?.name || (iso === S.host_iso3 ? S.host_name : iso);
  // where the people live: the host(s), "other countries" for everyone from an origin, the country itself for people displaced inside
  const place = () => (S.type === "pair" ? S.host_name : S.type === "named" ? S.hosts.map(hostName).join(" and ") : S.type === "origin" ? "other countries" : S.origin_name);
  const group = () => S.title.replace(/ in .*$/, "");

  function pointLabel(measure, year, hostIso = null) {
    if (hostIso) return `${S.title.split(" in ")[0]} in ${hostName(hostIso)}, ${year}`;
    if (S.type === "pair" && measure === S.main_measure) return `${S.title}, ${year}`;
    if (S.type === "origin" && measure === S.main_measure) return `${S.title}, ${year}`;
    const what = LABEL[measure] || MEAS[measure]?.label || measure;
    if (STILL_INSIDE.has(measure)) return `${what}, still inside ${S.origin_name}, ${year}`;
    if (INSIDE.includes(measure)) return `${what} in ${S.origin_name}, ${year}`;
    if (S.type === "pair") return `${what} from ${S.origin_name} living in ${S.host_name}, ${year}`;
    return `${what} from ${S.origin_name}, ${year}`;
  }

  function citeDetail(pt) {
    if (pt.hostIso && S.type !== "pair") return `${S.origin_name} to ${hostName(pt.hostIso)}, ${pt.year}`;
    if (S.type === "pair") return `${S.origin_name} to ${S.host_name}, ${pt.year}`;
    if (S.type === "named") return `${S.origin_name} to ${S.hosts.map(hostName).join(" and ")}, ${pt.year}`;
    return `${S.origin_name}, ${pt.year}`;
  }

  // a limitation that explains a change in who is counted goes into exports in full, with its source; the others by title
  const refOf = (id) => (S.reading || []).find((r) => r.id === id);
  const limLine = (l) => {
    if (!l.explains_change) return l.text;
    const detail = (l.detail || "").replace(/\{n(\d+)\}/g, (_, k) => fmt(l.nums[+k]));
    const srcs = (l.source_ids || []).map(refOf).filter(Boolean).map((r) => `${r.authors} (${r.year}), ${r.title}`);
    return `${l.text}. ${detail}${srcs.length ? ` Source: ${srcs.join("; ")}.` : ""}`;
  };
  const limRefs = S.limitations.filter((l) => l.explains_change).flatMap((l) => (l.source_ids || []).map(refOf)).filter((r) => r?.csl).map((r) => r.csl);

  function itemFromPoint(pt) {
    const src = SRC[pt.source_id] || {};
    const where = pt.place || place();
    return {
      kind: "number", key: `num:${S.id}:${pt.measure_id}:${pt.year}:${pt.source_id}:${pt.unit}`,
      value: pt.value, unit: pt.unit, label: pt.label, place: where, year: pt.year, measure_id: pt.measure_id,
      definition: MEAS[pt.measure_id]?.plain || "", source_id: pt.source_id, source_short: src.short,
      source_label: `${src.short || ""} ${src.release?.match(/\d{4}/)?.[0] || ""}`.trim(), release: src.release, raw_ref: pt.raw_ref,
      note: "", situation_id: S.id, situation_title: S.title, csl: src.csl,
      cite_detail: citeDetail(pt), limitations: S.limitations.map(limLine),
      ...(limRefs.length ? { csls: limRefs } : {}),
    };
  }

  /** A traceable figure from a series point. */
  const point = (p, measure, label, extra = {}) => ({ value: p.value, unit: "people", year: p.year, measure_id: measure, source_id: p.source_id,
    footnote: p.footnote, raw_ref: p.raw_ref, note: p.note, not_recorded: p.not_recorded, label, ...extra });

  const withYear = (label, year) => `${label}${String(label).includes(String(year)) ? "" : ` (${year})`}`;

  function keyNumberPoint(kn) {
    const pt = { ...kn, label: withYear(kn.label, kn.year) };
    if (!kn.raw_ref && kn.unit !== "percent" && !kn.note) {       // a total: take the series point's note ("Sum of ...")
      const p = (S.series?.[kn.measure_id] || []).find((q) => q.year === kn.year && same(q.value, kn.value));
      if (p?.note) pt.note = p.note;
    }
    if (kn.unit === "percent" && S.type === "origin") {
      const h = (S.hosts_latest || []).find((x) => x.host_iso3 && x.year === kn.year && same(x.value, kn.numerator));
      if (h) pt.numHost = h.host_iso3;
    }
    return pt;
  }

  const totalPoint = (ot) => point(ot, S.main_measure, `${LABEL[S.main_measure] || MEAS[S.main_measure]?.label} from ${S.origin_name} living in other countries, ${ot.year}`,
    { allHosts: true, place: "all other countries" });

  const hostRowPoint = (iso, year, value) => ({ value, unit: "people", year, measure_id: S.main_measure, source_id: "unhcr-pop-2026",
    raw_ref: null, hostIso: iso, label: `${LABEL[S.main_measure] || ""} from ${S.origin_name} living in ${hostName(iso)}, ${year}`, place: hostName(iso) });

  const sharePoint = (sh) => ({ value: sh.pct, unit: "percent", year: sh.year, measure_id: S.main_measure, source_id: "unhcr-pop-2026",
    raw_ref: null, numerator: sh.value, denominator: sh.total, label: `Share of all ${group()} living in ${place()}, ${sh.year}` });

  function comparePoint(c) {
    return { value: c.value, unit: "people", year: c.year, measure_id: c.measure_id, source_id: c.source_id, raw_ref: c.raw_ref,
      footnote: null, status: c.status, as_of_date: c.as_of_date, parts: c.parts?.length ? c.parts : null,
      note: c.parts?.length ? "Sum of the parts given in the same answer" : null,
      label: c.source_id.startsWith("unhcr") || c.source_id.startsWith("idmc") ? pointLabel(c.measure_id, c.year)
        : `${MEAS[c.measure_id]?.label || c.measure_id}, ${c.as_of_date ? `as on ${c.as_of_date}` : c.year}` };
  }
  const partPoint = (pp, c) => ({ value: pp.value, unit: "people", year: c.year, measure_id: pp.measure_id, source_id: c.source_id,
    raw_ref: pp.raw_ref, status: c.status, as_of_date: c.as_of_date,
    label: `${pp.label.replace(/ \(Govt\. of India\)/, "")}, ${c.as_of_date ? `as on ${c.as_of_date}` : c.year}` });
  const srcShort = (id) => SRC[id]?.short || id;
  const diffPoint = (a, b) => ({ kind: "diff", value: a.value - b.value, unit: "people", year: a.year, source_id: a.source_id,
    a: comparePoint(a), b: comparePoint(b), label: `Gap between ${srcShort(a.source_id)} and ${srcShort(b.source_id)}, ${a.year}` });

  /** The figure behind a number shown on the page: by value (and year, and measure when known). Null if it isn't one. */
  function resolve(value, { year = null, pct = false, measure = null } = {}) {
    const v = Number(value);
    if (!Number.isFinite(v) || (!v && year === null)) return null;
    const yOk = (y) => year === null || year === undefined || Number(y) === Number(year);
    const mOk = (m) => !measure || m === measure || (measure === "returned_refugees" && m === "returns");
    for (const kn of S.key_numbers || []) {
      if ((kn.unit === "percent") === pct && same(kn.value, v) && yOk(kn.year) && mOk(kn.measure_id)) return keyNumberPoint(kn);
    }
    if (pct) {
      const sh = (S.share || []).find((p) => same(p.pct, v) && yOk(p.year));
      return sh ? sharePoint(sh) : null;
    }
    const keys = Object.keys(S.series || {}).filter((k) => Array.isArray(S.series[k]) && mOk(k));
    keys.sort((a, b) => (b === S.main_measure) - (a === S.main_measure));
    for (const k of keys) {
      const p = S.series[k].find((q) => same(q.value, v) && yOk(q.year));
      if (p) return k === "returns" ? point(p, "returned_refugees", `Returned refugees, ${p.year}`) : point(p, k, pointLabel(k, p.year));
    }
    if (mOk(S.main_measure)) {
      for (const [iso, ser] of Object.entries(S.series?.by_host || {})) {
        const p = (ser || []).find((q) => same(q.value, v) && yOk(q.year));
        if (p) return point(p, S.main_measure, pointLabel(S.main_measure, p.year, iso), { place: hostName(iso), hostIso: iso });
      }
      const ot = (S.origin_total || []).find((p) => same(p.value, v) && yOk(p.year));
      if (ot) return totalPoint(ot);
      const h = (S.hosts_latest || []).find((x) => x.host_iso3 && same(x.value, v) && yOk(x.year));
      if (h) return hostRowPoint(h.host_iso3, h.year, h.value);
    }
    for (const c of S.compare || []) {
      if (same(c.value, v) && yOk(c.year) && mOk(c.measure_id)) return comparePoint(c);
      for (const pp of c.parts || []) if (same(pp.value, v) && yOk(c.year)) return partPoint(pp, c);
    }
    if (!measure || measure === "ucdp_deaths_total") {
      const d = (S.violence_deaths || []).find((p) => same(p.value, v) && yOk(p.year));
      if (d) return point(d, "ucdp_deaths_total", `Deaths in organized violence in ${S.origin_name}, ${d.year}`);
    }
    const cmp = S.compare || [];
    for (const a of cmp) for (const b of cmp) {
      if (a !== b && yOk(a.year) && a.year === b.year && same(a.value - b.value, v)) return diffPoint(a, b);
    }
    return null;
  }

  return { S, SRC, MEAS, GLOSS, hostName, place, pointLabel, citeDetail, itemFromPoint, point, keyNumberPoint, comparePoint, resolve };
}

// =================================================================== the side panel
let root = null;      // the trace as drawn in the side panel
let state = null;     // { ctx, pt, item, cite, landed }
let style = "apa";
let fmtWired = false;

function wireFmt() {
  if (fmtWired) return;
  fmtWired = true;
  document.addEventListener("numfmt-change", () => {
    if (!root?.isConnected) return;
    applyNumbers(root);
    syncFmt();
  });
}
const syncFmt = () => root?.querySelectorAll("[data-tfmt]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tfmt === mode())));
const keyOf = (pt) => `trace:${pt.label}|${pt.value}|${pt.year}`;

function entryFor(pt, ctx, origin, onClosed) {
  return {
    kind: "trace", title: "Where this number comes from", announce: "Source details opened beside the page",
    key: keyOf(pt), origin, onClose: onClosed,
    render: (body) => {
      let landed;
      state = { ctx, pt, landed: new Promise((r) => { landed = r; }) };
      render(body);
      // once the panel has landed, heavy work (formatting the citation) may start
      return { flyTo: root.querySelector(".tp__num"), landed: () => requestAnimationFrame(() => setTimeout(landed, 0)) };
    },
  };
}

/**
 * Open the trace for a figure, beside the page.
 * @param pt      a figure (from ctx.resolve, ctx.point, a key number ...)
 * @param origin  { el, flyFrom, focusEl, hl }: what was clicked (stays highlighted) and where focus returns
 * @param ctx     traceContext(...)
 */
export function openTrace(pt, origin, ctx, { onClosed } = {}) {
  wireFmt();
  return openSide(entryFor(pt, ctx, origin, onClosed));
}

/** The collection page: open the trace for a saved item (its situation file is loaded first). */
export async function openTraceForItem(item, origin, opts) {
  const [S, srcList, glossary, measures] = await Promise.all([
    getJSON(`data/web/situation/${encodeURIComponent(item.situation_id)}.json`), loadSources(), loadGlossary(), loadMeasures()]);
  const ctx = traceContext(S, Object.fromEntries(srcList.map((x) => [x.id, x])), Object.fromEntries(measures.map((x) => [x.id, x])), glossary);
  const pct = item.unit === "percent";
  const pt = ctx.resolve(item.value, { year: item.year, pct, measure: item.measure_id })
    || ctx.resolve(item.value, { year: item.year, pct })
    || { value: item.value, unit: item.unit, year: item.year, measure_id: item.measure_id, source_id: item.source_id,
      raw_ref: item.raw_ref, label: item.label, place: item.place };
  return openTrace(pt, origin, ctx, opts);
}

/** An input of a share or a sum, opened from inside the trace (the panel's back arrow returns). */
function go(pt) {
  pushSide(entryFor(pt, state.ctx));
}

// ------------------------------------------------------------------ content
function render(body) {
  const { ctx, pt } = state;
  const { S, SRC, MEAS, GLOSS } = ctx;
  const src = SRC[pt.source_id] || {};
  const m = MEAS[pt.measure_id] || {};
  const diff = pt.kind === "diff";
  const sum = !diff && SUM_RE.exec(pt.note || "");
  const value = pt.unit === "percent" ? pctHTML(pt.value) : numHTML(pt.value);
  const kind = pt.unit === "percent" ? "a share of two figures counted at the end of the same year" : m.kind === "flow" ? "a yearly count (flow)" : m.kind === "stock" ? "a count at the end of the year (stock)" : "";
  const fns = (pt.footnote || "").split(";").filter(Boolean).map((f) => S.footnotes?.[f]).filter(Boolean);
  const glossaryId = GLOSS.find((g) => (g.measure_ids || []).includes(pt.measure_id))?.id;
  const item = diff ? null : { ...ctx.itemFromPoint(pt), what: pt.label.replace(/, (?:as on )?[\d-]{4,10}$/, "") };
  state.item = item;
  const srcs = diff ? [SRC[pt.a.source_id], SRC[pt.b.source_id]].filter(Boolean) : [src];
  const hasCompare = S.steps?.compare && document.getElementById("compare");

  const facts = diff ? `
      ${[pt.a, pt.b].some((x) => x.status === "to_confirm") ? `<p>${unverifiedTag()} <span class="small muted">One of the two figures is still to be confirmed against the original document.</span></p>` : ""}
      <dl class="tp__dl">
        <dt>Made from</dt><dd>${srcs.map((s) => `${esc(s.dataset)} <span class="muted">(${esc(s.organisation || "")}, ${esc(s.release || "")})</span>`).join("<br>")}</dd>
        <dt>What it is</dt><dd>The difference between two sources' figures for ${esc(pt.year)}. The sources count in different ways, so read it with “Why they differ” under Compare sources.</dd>
      </dl>` : `
      ${pt.status === "to_confirm" ? `<p>${unverifiedTag()}</p>${reviewNote("This figure is still to be confirmed against the original document.")}` : ""}
      <dl class="tp__dl">
        <dt>Dataset</dt><dd>${esc(src.dataset || pt.source_id)} <span class="muted">(${esc(src.release || "")})</span></dd>
        <dt>Published by</dt><dd>${esc(src.organisation || "")}</dd>
        <dt>Definition</dt><dd>${esc(m.label || "")}${kind ? `, ${kind}` : ""}. ${esc(m.plain || "")}
          ${glossaryId ? `<a href="learn.html#g-${glossaryId}">See glossary</a>` : ""}</dd>
        ${m.zero_note && pt.value === 0 ? `<dt>Note</dt><dd>${esc(m.zero_note)}</dd>` : ""}
        <dt>Footnote</dt><dd>${fns.length ? fns.map((f) => `<p class="small verbatim">${esc(f)}</p>`).join("") + '<p class="small muted">Quoted exactly as UNHCR wrote it.</p>'
          : sum ? "Footnotes, where the source gives them, belong to the individual rows." : "None for this row"}
          ${!fns.length && src.caveat ? `<p class="small">Dataset note (${esc(src.caveat_source || src.short || "")}): <span class="verbatim">“${esc(src.caveat)}”</span></p>` : ""}</dd>
        ${pt.as_of_date ? `<dt>Date</dt><dd>As on ${esc(pt.as_of_date)}</dd>` : ""}
      </dl>`;

  body.innerHTML = `<div class="tp${sheetMode() ? " tp--sheet" : ""}"><div class="tp__box"></div></div>`;
  root = body.querySelector(".tp");
  const box = root.querySelector(".tp__box");
  box.innerHTML = `
    <header class="tp__head">
      <div class="tp__head-main">
        <h3 class="tp__h" id="tp-h"><span class="tp__num">${value}</span><span class="tp__label">${esc(pt.label)}</span></h3>
      </div>
      <div class="tp__tools">
        <div class="seg tp__fmt" role="group" aria-label="Number format">
          <button type="button" data-tfmt="ind" title="Indian format: lakh and crore">1,00,000</button>
          <button type="button" data-tfmt="intl" title="International format">100,000</button>
        </div>
      </div>
    </header>
    <div class="tp__body">
      <div class="tp__cols">
        <div class="tp__col" data-st>
          ${facts}
          ${hasCompare ? `<p class="small tp__more"><a href="#compare" data-goto-compare>Compare with other sources &rsaquo;</a></p>` : ""}
        </div>
        <div class="tp__col">
          <section class="tp__sec" data-st data-made>${madeHTML(pt, ctx, sum)}</section>
          <section class="tp__sec" data-st>
            <div class="tp__sec-head"><h3 class="tp__sec-h">Cite</h3>
              <div class="seg seg--text tp__style" role="group" aria-label="Citation style">${Object.entries(STYLES).map(([k, l]) =>
                `<button type="button" data-style="${k}" aria-pressed="${k === style}">${l}</button>`).join("")}</div></div>
            <div class="tp__cite" id="tp-cite" aria-live="polite" aria-busy="true"><span class="muted">Preparing the citation…</span></div>
          </section>
        </div>
      </div>
    </div>
    <footer class="tp__bar" data-st>
      <div class="tp__actions">
        <button class="btn" type="button" data-copy>Copy citation</button>
        ${item ? `<button class="btn btn--primary" type="button" data-add data-pin-key="${esc(item.key)}">+ Add to collection</button>` : ""}
      </div>
      <div class="tp__links small">
        ${srcs.map((s) => (s.clean_file ? `<a href="${esc(s.clean_file)}" download>Download the clean data file (CSV)${srcs.length > 1 ? ` · ${esc(s.short)}` : ""}</a>` : "")).join("")}
        ${srcs.map((s) => `<a href="datasets.html#${esc(s.id)}">About this dataset${srcs.length > 1 ? ` · ${esc(s.short)}` : ""}</a>`).join("")}
      </div>
    </footer>`;
  applyNumbers(box);
  syncFmt();
  wire(box, pt);
  fillCite(pt);
  fillMade(pt, ctx, sum);
}

/** "Original row" for one row, or "How this number was made" for sums, shares and differences. */
function madeHTML(pt, ctx, sum) {
  const { S } = ctx;
  if (pt.kind === "diff") {
    return `<h3 class="tp__sec-h">How this number was made</h3>
      <p class="tp__formula">${input(pt.a, ctx.SRC[pt.a.source_id]?.short)} <span aria-label="minus">−</span> ${input(pt.b, ctx.SRC[pt.b.source_id]?.short)} = ${numHTML(pt.value)}</p>
      <p class="small muted">Both figures are for ${esc(pt.year)}. Select either one to see its own source.</p>`;
  }
  if (pt.unit === "percent" && pt.numerator !== undefined && pt.denominator !== undefined) {
    const parts = shareInputs(pt, ctx);
    return `<h3 class="tp__sec-h">How this number was made</h3>
      <p class="tp__formula">${parts.num ? input(parts.num, parts.numName) : `${esc(parts.numName)} ${numHTML(pt.numerator)}`}
        <span aria-label="divided by">÷</span> ${parts.den ? input(parts.den, "all other countries") : `all other countries ${numHTML(pt.denominator)}`}
        = ${pctHTML(pt.value)}</p>
      <p class="small muted">Both are UNHCR figures counted at the end of ${esc(pt.year)}, from the same release. Select either one to see its own source.</p>`;
  }
  if (pt.parts?.length) {
    return `<h3 class="tp__sec-h">How this number was made</h3>
      <p class="small">Sum of the ${pt.parts.length} parts given in the same answer:</p>
      <p class="tp__formula">${pt.parts.map((pp) => {
        const name = pp.label.replace(/ \(Govt\. of India\)/, "").toLowerCase();
        const p = ctx.resolve(pp.value, { year: pt.year, measure: pp.measure_id });
        return p ? input(p, name) : `${esc(name)} ${numHTML(pp.value)}`;
      }).join(' <span aria-label="plus">+</span> ')} = ${numHTML(pt.value)}</p>`;
  }
  if (pt.not_recorded) {
    // a pair (or a country's internal displacement) with no row in the data: shown as 0, and said so
    return `<h3 class="tp__sec-h">Original row</h3><p class="small">There is no original row. ${esc(pt.note || "")}</p>
      <p class="small"><a href="https://www.unhcr.org/refugee-statistics/download/">Check UNHCR's Refugee Data Finder</a></p>`;
  }
  if (sum) return `<h3 class="tp__sec-h">How this number was made</h3><div class="tp__rows" aria-busy="true"><p class="small muted">Loading the rows…</p></div>`;
  if (pt.raw_ref || pt.hostIso) return `<h3 class="tp__sec-h">Original row</h3><div class="tp__raw" aria-busy="true"><p class="small muted">Loading the original row…</p></div>`;
  if (pt.note) return `<h3 class="tp__sec-h">How this number was made</h3><p class="small">${esc(pt.note)}.</p>`;
  return `<h3 class="tp__sec-h">Original row</h3><p class="small muted">No row reference for this figure.</p>`;
}

function shareInputs(pt, ctx) {
  const { S } = ctx;
  let num = null;
  let numName = ctx.place();
  if (pt.numHost) {
    num = { value: pt.numerator, unit: "people", year: pt.year, measure_id: S.main_measure, source_id: "unhcr-pop-2026", raw_ref: null,
      hostIso: pt.numHost, place: ctx.hostName(pt.numHost), label: `${LABEL[S.main_measure] || ""} from ${S.origin_name} living in ${ctx.hostName(pt.numHost)}, ${pt.year}` };
    numName = ctx.hostName(pt.numHost);
  } else {
    num = ctx.resolve(pt.numerator, { year: pt.year, measure: S.main_measure });
  }
  const den = ctx.resolve(pt.denominator, { year: pt.year, measure: S.main_measure });
  return { num, numName, den };
}

let inputs = [];
function input(p, name) {
  if (!p) return "";
  inputs.push(p);
  return `<button class="num-link tp__input" type="button" data-input="${inputs.length - 1}"><span class="tp__input-name">${esc(name || "")}</span> ${numHTML(p.value)}<span class="sr-only">: see where this number comes from</span></button>`;
}

async function fillMade(pt, ctx, sum) {
  const sec = root.querySelector("[data-made]");
  const token = state;
  if (sum) {
    const el = sec.querySelector(".tp__rows");
    const html = await rowsHTML(pt, ctx, sum).catch((e) => { console.warn(e); return `<p class="small">${esc(pt.note)}.</p>`; });
    if (state !== token || !el.isConnected) return;
    el.innerHTML = html;
    el.removeAttribute("aria-busy");
    applyNumbers(el);
    el.querySelector("[data-show-all]")?.addEventListener("click", (e) => {
      el.querySelectorAll("tr[hidden]").forEach((r) => { r.hidden = false; });
      e.currentTarget.remove();
    });
    return;
  }
  const el = sec.querySelector(".tp__raw");
  if (!el) return;
  const html = await rawHTML(pt, ctx).catch((e) => { console.warn(e); return `<p class="small muted">The original row could not be loaded.</p>`; });
  if (state !== token || !el.isConnected) return;
  el.innerHTML = html;
  el.removeAttribute("aria-busy");
}

/** Is there a rows file for this origin and measure? (data/web/rows-index.json: build_web.py writes only these,
 *  so a missing one is never requested and never 404s.) */
let rowsIndex;
async function hasRows(o, m) {
  rowsIndex ||= getOptionalJSON("data/web/rows-index.json").then((x) => x || {});
  return ((await rowsIndex)[o] || []).includes(m);
}

/** The rows a labelled sum was made from (data/web/rows/<origin>-<measure>.json). */
async function rowsHTML(pt, ctx, sum) {
  const { S, SRC, MEAS } = ctx;
  const n = +sum[1];
  const fileMeasure = ROWS_FILE[pt.measure_id] || pt.measure_id;
  if (!(await hasRows(S.origin_iso3, fileMeasure))) return `<p class="small">${esc(pt.note || "")}.</p>`;
  const [doc, names] = await Promise.all([getJSON(`data/web/rows/${S.origin_iso3.toLowerCase()}-${fileMeasure}.json`), loadCountries()]);
  let rows = doc.years[String(pt.year)] || [];
  const codes = /\(([A-Z]{3}(?:, [A-Z]{3})*)\)/.exec(pt.note || "")?.[1]?.split(", ");
  if (codes) rows = rows.filter((r) => codes.includes(r[0]));
  else if (S.type === "named" && fileMeasure === "returns" && !pt.allHosts) rows = rows.filter((r) => S.hosts.includes(r[0]));
  const total = rows.reduce((a, r) => a + r[1], 0);
  if (rows.length !== n || total !== pt.value) {          // never show a list that doesn't add up to the figure
    console.warn("rows do not match", pt, rows.length, total);
    return `<p class="small">${esc(pt.note)}.</p>`;
  }
  const word = (LABEL[pt.measure_id] || MEAS[pt.measure_id]?.label || "").toLowerCase();
  const isEvent = sum[2] === "disaster events";
  const nm = (iso) => names[iso]?.name || iso;
  const where = codes ? codes.map(nm).join(" and ") : null;
  const what = isEvent ? `${MEAS[pt.measure_id]?.label || "disaster displacement"} in ${S.origin_name}, one row per disaster event`
    : fileMeasure === "returns" ? `refugees who returned to ${S.origin_name}, one row per country they returned from`
      : `${word} from ${S.origin_name} in ${where || "each host country"}`;
  const file = doc.file.replace("{year}", pt.year);
  const zeros = rows.some((r) => r[1] === 0) && MEAS[pt.measure_id]?.zero_note;
  const src = SRC[doc.source_id] || {};
  return `<p class="small"><strong>Sum of ${numHTML(n)} rows:</strong> ${esc(what)}, ${esc(pt.year)}. Lines are in <span class="tp__ref">${esc(file)}</span>.</p>
    <div class="table-wrap tp__rows-wrap"><table class="table tp__rows-table">
      <thead><tr><th scope="col">${isEvent ? "Hazard" : "Host country"}</th><th scope="col" class="num">${isEvent ? "Value" : esc(LABEL[pt.measure_id] || "Value")}</th><th scope="col">Line</th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr${i >= 10 ? " hidden" : ""}><th scope="row">${esc(isEvent ? r[0] : nm(r[0]))}</th><td class="num">${numHTML(r[1])}</td><td class="tp__ref" title="${esc(file)}#L${r[2]}">L${r[2]}</td></tr>`).join("")}</tbody>
      <tfoot><tr><th scope="row">Total</th><td class="num">${numHTML(total)}</td><td></td></tr></tfoot>
    </table></div>
    ${rows.length > 10 ? `<button class="linklike small" type="button" data-show-all>Show all ${numHTML(rows.length)} rows</button>` : ""}
    ${zeros ? `<p class="small muted">${esc(zeros)}</p>` : ""}
    ${src.clean_file ? `<p class="small"><a href="${esc(src.clean_file)}" download>The rows are in the clean data file (CSV)</a></p>` : ""}`;
}

/** One original row, from this situation's file or (for a host's own figure) the pair situation's file. */
async function rawHTML(pt, ctx) {
  const { S } = ctx;
  let ref = pt.raw_ref;
  let rawRows = S.raw_rows || {};
  let rawFiles = S.raw_files || {};
  if (!ref && pt.hostIso && await hasRows(S.origin_iso3, pt.measure_id)) {
    const doc = await getJSON(`data/web/rows/${S.origin_iso3.toLowerCase()}-${pt.measure_id}.json`);
    const r = (doc.years[String(pt.year)] || []).find((x) => x[0] === pt.hostIso && same(x[1], pt.value));
    if (r) ref = `${doc.file.replace("{year}", pt.year)}#L${r[2]}`;
  }
  if (!ref) return `<p class="small muted">No row reference for this figure.</p>`;
  if (!rawRows[ref] && pt.hostIso) {
    // only a pair that has a page file (situations.json lists them), so nothing is requested that isn't there
    const pid = `${S.origin_iso3.toLowerCase()}-${pt.hostIso.toLowerCase()}`;
    const built = (await getJSON("data/web/situations.json").catch(() => [])).some((x) => x.id === pid);
    const pair = built ? await getOptionalJSON(`data/web/situation/${pid}.json`) : null;
    if (pair?.raw_rows?.[ref]) { rawRows = pair.raw_rows; rawFiles = pair.raw_files; }
  }
  if (!rawRows[ref]) {
    // pages built in the browser (and hosts without a page): the origin's original UNHCR rows, by file and line
    const [f, line] = ref.split("#L");
    const doc = await getOptionalJSON(`data/web/rawrows/${S.origin_iso3.toLowerCase()}.json`);
    const row = doc?.rows?.[f]?.[line];
    if (row) { rawRows = { [ref]: { file_key: f, line: +line, row } }; rawFiles = doc.files; }
  }
  const raw = rawRows[ref];
  const rawFile = raw && rawFiles[raw.file_key];
  if (!raw || !rawFile) {
    const [f, line] = ref.split("#L");
    return `<p class="small">${esc(f)}, line ${esc(line)}.</p><p class="small muted">The row is in the clean data file, with this reference in its raw_ref column.</p>`;
  }
  const hi = rawFile.header.map((h, i) => String(raw.row[i]).replace(/,/g, "") === String(pt.value));
  // amounts follow the number format (with the file's exact digits in the cell's tooltip); years, codes, names,
  // ids, footnote codes and everything else stay exactly as in the file
  let formatted = false;
  const cell = (h, v) => {
    const t = String(v ?? "");
    const m = AMOUNT_COLS.has(h) && /^-?\d+(\.\d+)?$/.exec(t.trim());
    if (!m) return `<td>${esc(t)}</td>`;
    formatted = true;
    return `<td class="raw__amt" title="In the file: ${esc(t.trim())}" data-raw="${esc(t.trim())}">${numHTML(Number(t), { decimals: m[1] ? m[1].length - 1 : 0 })}</td>`;
  };
  const rows = rawFile.header.map((h, i) => `<tr class="${hi[i] ? "hi" : ""}"><th scope="row">${esc(h)}</th>${cell(h, raw.row[i])}</tr>`).join("");
  return `<div class="raw"><table class="table raw__table"><thead><tr><th scope="col">Column</th><th scope="col">Value in the source file</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
    ${formatted ? `<p class="small muted raw__fmt-note">Amounts shown with separators; the file has plain digits.</p>` : ""}
    <p class="small muted">${esc(rawFile.label)}, line ${raw.line}.${formatted ? " Everything else is shown exactly as in the file." : " Shown exactly as in the file."}</p>`;
}

/** Columns of the original files that hold amounts (people, movements). Only these get separators. */
const AMOUNT_COLS = new Set([
  // UNHCR population (persons_of_concern.csv)
  "Refugees", "Asylum-seekers", "IDPs", "Other people in need of international protection", "Stateless persons",
  "Host community", "Others of concern",
  // UNHCR solutions (API download)
  "Returned refugees", "Resettlement arrivals", "Naturalisation", "Returned IDPss", "Returned IDPs",
  // IDMC GIDD
  "new_displacement", "new_displacement_rounded", "total_displacement", "total_displacement_rounded",
  // team-typed government figures
  "value",
  // UNHCR demographics (API download)
  "Female 0 - 4", "Female 5 - 11", "Female 12 - 17", "Female 18 - 59", "Female 60", "Female other", "Female total", "Male 0 - 4", "Male 5 - 11", "Male 12 - 17", "Male 18 - 59", "Male 60", "Male other", "Male total", "Total",
]);

function citations(pt) {
  const { ctx } = state;
  if (pt.kind === "diff") {
    return Promise.all([pt.a, pt.b].map((p) => cite(ctx.SRC[p.source_id]?.csl, style, ctx.citeDetail(p))))
      .then((cs) => ({ text: cs.map((c) => c.text).join("\n"), html: cs.map((c) => `<p>${c.html}</p>`).join("") }));
  }
  return cite(ctx.SRC[pt.source_id]?.csl, style, ctx.citeDetail(pt));
}

function fillCite(pt) {
  const token = state;
  const st = style;
  // the first citation builds the CSL engine (several hundred ms of blocking work): never during the open animation
  state.cite = (state.landed || Promise.resolve()).then(() => citations(pt));
  state.cite.then((c) => {
    const el = root?.querySelector("#tp-cite");
    if (state !== token || style !== st || !el) return;
    el.innerHTML = c.html || '<span class="muted">No citation for this source.</span>';
    el.removeAttribute("aria-busy");
  });
}

function wire(box, pt) {
  box.querySelectorAll("[data-tfmt]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.tfmt)));
  box.querySelectorAll("[data-style]").forEach((b) => b.addEventListener("click", () => {
    style = b.dataset.style;
    box.querySelectorAll("[data-style]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    const el = box.querySelector("#tp-cite");
    el.setAttribute("aria-busy", "true");
    fillCite(pt);
  }));
  const myInputs = inputs;
  inputs = [];
  box.querySelector(".tp__body").addEventListener("click", (e) => {        // (the body is new on every render)
    const i = e.target.closest("[data-input]");
    if (i) go(myInputs[+i.dataset.input]);
  });
  const copy = box.querySelector("[data-copy]");
  let timer;
  copy.addEventListener("click", async () => {
    const c = await state.cite;
    clearTimeout(timer);
    try { await navigator.clipboard.writeText(c.text); copy.textContent = "Copied ✓"; } catch { copy.textContent = "Select and copy the text above"; }
    timer = setTimeout(() => { if (copy.isConnected) copy.textContent = "Copy citation"; }, 2000);
  });
  const add = box.querySelector("[data-add]");
  if (add) {
    const label = () => { add.textContent = has(state.item.key) ? "Pinned ✓" : "+ Add to collection"; };
    add.addEventListener("click", () => {
      pin(state.item, add);
      label();
      syncPins(document);
    });
    syncPins(box);
    label();
  }
  // beside the page, the page scrolls to Compare sources and the trace stays open; a phone's sheet closes first
  box.querySelector("[data-goto-compare]")?.addEventListener("click", async (e) => {
    e.preventDefault();
    if (sheetMode()) await closeSide();
    document.getElementById("compare")?.scrollIntoView({ behavior: "smooth" });
  });
  if (phoneWidth()) box.querySelector(".tp__fmt")?.classList.add("seg--compact");
}

// =================================================================== numbers in text
/**
 * Turn the live numbers under `root` that are dataset figures into buttons that open their trace.
 * A number that is not a dataset figure (e.g. a count worked out on the page) stays plain text.
 */
export function linkNumbers(root, ctx, open) {
  root.querySelectorAll("[data-num], [data-pct]").forEach((span) => {
    if (span.closest("button, a, .tp, [data-no-trace], .num-link")) return;
    const pct = span.hasAttribute("data-pct");
    const value = Number(pct ? span.dataset.pct : span.dataset.num);
    const year = span.dataset.year ? Number(span.dataset.year) : null;
    const pt = ctx.resolve(value, { year, pct });
    if (!pt) return;
    // a real inline element (a <button> is always laid out as inline-block, which lets a line break land right
    // after it): an inline span that works as a button, with keyboard focus and Enter / Space
    const b = document.createElement("span");
    b.className = "num-link";
    b.setAttribute("role", "button");
    b.tabIndex = 0;
    // keep the number and any punctuation right after it together, so a comma or full stop never starts a line
    const next = span.nextSibling;
    const punct = next && next.nodeType === 3 ? next.textContent.match(/^[,.;:!?)\]%”’"']+/) : null;
    if (punct) {
      const keep = document.createElement("span");
      keep.className = "num-nowrap";
      span.replaceWith(keep);
      keep.append(b);
      next.textContent = next.textContent.slice(punct[0].length);
      keep.append(document.createTextNode(punct[0]));
    } else {
      span.replaceWith(b);
    }
    b.append(span);
    b.insertAdjacentHTML("beforeend", '<span class="sr-only">: see where this number comes from</span>');
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      open(pt, { el: b, flyFrom: span });
    });
    b.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      e.stopPropagation();
      open(pt, { el: b, flyFrom: span });
    });
  });
}
