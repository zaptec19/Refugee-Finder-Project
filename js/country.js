// Country view (opened from the globe): the country's name, a subtitle built from what the page has (people hosted,
// people from here, people displaced inside), its figures and its situations.
// Each measure is its own card and its own line: refugees and other people in need of international protection
// (OIP) are never added, UNHCR and IDMC IDP figures are never added, and IDMC's yearly new displacements (a count of
// movements) get their own bar charts instead of sharing an axis with the year-end totals.
import { MAP_SOURCE, NOT_SEPARATE, PART_OF, NO_SHAPE } from "./config.js";
import { initPage, setTopic } from "./layout.js";
import { getJSON, glossary as loadGlossary, measures as loadMeasures } from "./data.js";
import { esc, numHTML, applyNumbers, fmt, fillTemplate } from "./format.js";
import { chartBlock, Plot, base, C, inkOf, isolatedMarks, gapped } from "./charts.js";
import { renderMiniGlobe } from "./minimap.js";
import { openTerm, bindGlossary } from "./popouts.js";
import { ageSexBlock } from "./agesex.js";

initPage({ page: "country" });
document.body.classList.add("page-country");
const iso = (new URLSearchParams(location.search).get("iso") || "IND").toUpperCase();
const main = document.getElementById("main");
// legend, Data view and tooltip names (the chart title says where the people are)
const LABEL = { refugees: "Refugees", asylum_seekers: "Asylum seekers", oip: "Other people needing protection",
  stateless: "Stateless people", others_of_concern: "Others UNHCR supports", idps_unhcr: "Displaced inside, UNHCR count",
  idps_idmc_conflict: "Displaced inside, IDMC count", others_inside: "Others UNHCR supports inside the country" };
// the group names in chart titles, in running text
const TNAME = { refugees: "refugees", asylum_seekers: "asylum seekers", oip: "others needing protection", stateless: "stateless people",
  others_of_concern: "others UNHCR supports" };
const ABROAD_KEYS = ["refugees", "asylum_seekers", "oip", "stateless", "others_of_concern"];
const INSIDE_KEYS = ["idps_unhcr", "idps_idmc_conflict", "others_inside"];
const hasData = (v) => Array.isArray(v) && v.some(([, x]) => x != null);
/** "a", "a and b", "a, b and c" */
const listJoin = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const SHORT = { oip: "Others needing protection" };
const COLOR = { refugees: C.refugees, asylum_seekers: C.asylum, oip: C.oip, stateless: C.stateless, others_of_concern: C.context,
  idps_unhcr: C.idp, idps_idmc_conflict: C.idp, others_inside: C.context };
const UNHCR_KEYS = new Set(["refugees", "asylum_seekers", "oip", "stateless", "others_of_concern", "idps_unhcr", "others_inside"]);
const TYPE = { pair: "Situations", named: "Situations", origin: "Groups", idp: "Internal displacement" };

try {
  const [c, gloss, meas, names] = await Promise.all([getJSON(`data/web/country/${encodeURIComponent(iso)}.json`), loadGlossary().catch(() => []),
    loadMeasures().catch(() => []), getJSON("data/web/names.json").catch(() => ({}))]);
  document.title = `${c.name} · Refugee Finder`;
  // the name inside a sentence ("hosted in the United States"): the same rule as the situation titles (build_web.py
  // place(), written to names.json as `p`). Headings that are just the name (the h1) keep the bare name.
  const P = names[iso]?.n === c.name && names[iso]?.p ? names[iso].p : c.name;
  const groupName = (k) => TNAME[k] || (LABEL[k] || k).toLowerCase();
  // what this page really has, for the subtitle and the chart titles
  const hostedKeys = ABROAD_KEYS.filter((k) => hasData(c.hosted[k]));
  const fromKeys = ABROAD_KEYS.filter((k) => hasData(c.from[k]));
  const insideSeries = { idps_unhcr: c.internal.idps_unhcr, idps_idmc_conflict: c.internal.idps_idmc_conflict, others_inside: c.internal.others_of_concern };
  const insideKeys = INSIDE_KEYS.filter((k) => hasData(insideSeries[k]));
  const flowKeys = ["idmc_conflict_new", "idmc_disaster_new"].filter((k) => hasData(c.internal[k]));
  // the people displaced inside the country, named by who counts them (UNHCR and IDMC are separate lines, never added)
  const insidePhrases = (where) => {
    const idpSrc = [insideKeys.includes("idps_unhcr") && "UNHCR", insideKeys.includes("idps_idmc_conflict") && "IDMC"].filter(Boolean);
    return [idpSrc.length && `people displaced inside ${where} (${idpSrc.join(" and ")})`,
      insideKeys.includes("others_inside") && `others UNHCR supports inside ${where}`].filter(Boolean);
  };
  const subtitle = (() => {
    const parts = [hostedKeys.length && `people from other countries living in ${P}`, fromKeys.length && `people from ${P} living in other countries`];
    const idpSrc = [insideKeys.includes("idps_unhcr") || insideKeys.includes("others_inside") ? "UNHCR" : "",
      insideKeys.includes("idps_idmc_conflict") || flowKeys.length ? "IDMC" : ""].filter(Boolean);
    // IDMC's new displacements alone count movements, not people
    if (idpSrc.length) parts.push(insideKeys.length ? `people displaced inside the country (${idpSrc.join(" and ")})` : "new displacements inside the country (IDMC)");
    const p = parts.filter(Boolean);
    return p.length ? `${cap(p.length > 2 ? `${p.slice(0, -1).join(", ")}, and ${p[p.length - 1]}` : listJoin(p))}.` : "";
  })();
  const G = Object.fromEntries(gloss.map((g) => [g.id, g]));
  const last = (arr) => (arr && arr.length ? arr[arr.length - 1] : null);
  // the line under the number names the year: {y}
  const card = (label, pair, sub, term) => (pair ? `<article class="card kn kn--small"><div class="kn__head"><div class="kn__label">${esc(label)}, ${pair[0]}</div>
      ${term && G[term] ? `<span class="kn__help"><button class="help-btn" type="button" data-term-help="${term}" aria-label="What does this mean: ${esc(G[term].term)}?" aria-haspopup="dialog">?</button></span>` : ""}</div>
      <div class="kn__value" style="cursor:default">${numHTML(pair[1])}</div><div class="kn__sub">${esc(sub.replace("{y}", pair[0]))}</div></article>` : "");
  const groups = {};
  for (const s of c.situations) (groups[TYPE[s.type]] ||= []).push(s);

  // largest groups hosted: refugees and OIP by origin, in separate columns (never added)
  const top = c.top_origins_latest || [];
  const hostsOip = !!last(c.hosted.oip);
  const oipByOrigin = top.some((o) => o.oip != null);
  const topYear = top[0]?.year || last(c.hosted.refugees)?.[0] || "";
  const cell = (v) => (v == null ? '<span class="muted">no data</span>' : numHTML(v));
  const topHTML = top.length ? `<section class="learn__section"><h2>Where the refugees living in ${esc(P)} come from (${topYear})</h2>
      <div class="table-wrap table-wrap--plain"><table class="table top-groups"><thead><tr><th scope="col">Country of origin</th><th scope="col" class="num">Refugees</th>
        ${hostsOip ? `<th scope="col" class="num">Other people needing protection</th>` : ""}</tr></thead>
      <tbody>${top.map((o) => `<tr><td><a href="situation.html?id=${o.origin_iso3.toLowerCase()}-${iso.toLowerCase()}">${esc(o.name)}</a></td>
        <td class="num">${cell(o.refugees ?? o.value)}</td>${hostsOip ? `<td class="num">${oipByOrigin ? cell(o.oip) : ""}</td>` : ""}</tr>`).join("")}</tbody></table></div>
      ${hostsOip && !oipByOrigin ? `<p class="small muted">Other people needing protection are not split by country of origin in this data.</p>` : ""}
      <p class="small muted">${hostsOip ? "Refugees and other people in need of international protection are separate UNHCR groups; the columns are never added. " : ""}Counted by UNHCR at the end of ${topYear}.</p></section>` : "";

  // hosted and from figures that look like a mistake side by side: one at least 50 times the other (same measure, same
  // year, both with data and above 0). Only the two figures on the cards; the format switch reaches them.
  const ratioNotes = [["refugees", "refugees"], ["oip", "other people in need of international protection"]].flatMap(([k, noun]) => {
    const h = last(c.hosted[k]), f = last(c.from[k]);
    if (!h || !f || h[0] !== f[0] || h[1] == null || f[1] == null || h[1] <= 0 || f[1] <= 0) return [];
    const tail = " These are different groups, so the two figures are not expected to be close.";
    if (h[1] >= 50 * f[1]) return [{ text: `{n0} ${noun} from other countries live in ${P}, while {n1} ${noun} from ${P} live in other countries.${tail}`, nums: [h[1], f[1]] }];
    if (f[1] >= 50 * h[1]) return [{ text: `{n0} ${noun} from ${P} live in other countries, while {n1} ${noun} from other countries live in ${P}.${tail}`, nums: [f[1], h[1]] }];
    return [];
  });
  const idmcFlows = flowKeys;
  // the two "still inside" cards: the "shown beside" sentence only when both are on the page
  const idpU = last(c.internal.idps_unhcr), idpI = last(c.internal.idps_idmc_conflict);
  main.innerHTML = `<div class="page page--narrow">
    <div class="country-head"><div><p class="eyebrow">Country${c.region ? ` · ${esc(c.region)}` : ""}</p><h1>${esc(c.name)}</h1>
      ${subtitle ? `<p class="country-sub">${esc(subtitle)}</p>` : ""}</div><figure class="mini-globe country-globe" id="cg"></figure></div>
    <div class="card-grid">
      ${card(`Refugees from other countries living in ${P}`, last(c.hosted.refugees), "Counted by UNHCR at the end of {y}, from all countries of origin", "refugee")}
      ${card(`Other people from abroad needing protection, living in ${P}`, last(c.hosted.oip), "Counted by UNHCR at the end of {y}, from all countries of origin. A separate group, not added to refugees", "oip")}
      ${card(`Refugees from ${P} living in other countries`, last(c.from.refugees), "Counted by UNHCR at the end of {y}, in all the countries where they live", "refugee")}
      ${card(`Other people from ${P} needing protection, living in other countries`, last(c.from.oip), "Counted by UNHCR at the end of {y}, in all the countries where they live. A separate group", "oip")}
      ${card(`People forced from home by conflict, still inside ${P} (UNHCR count)`, idpU, `People UNHCR protects or assists, counted at the end of {y}${idpU && idpI ? ". Shown beside IDMC's count, never added" : ""}`, "idp")}
      ${card(`People forced from home by conflict, still inside ${P} (IDMC count)`, idpI, `IDMC estimate for the end of {y}${idpU && idpI ? ". Shown beside UNHCR's count, never added" : ""}`, "idp")}
    </div>
    <p class="small muted country-key">Each card is a separate count, and the cards are never added together.
      <a href="learn.html#reading-numbers">Reading the numbers</a></p>
    ${ratioNotes.map((t) => `<p class="small country-ratio" data-ratio>${fillTemplate(t)}</p>`).join("")}
    <section class="learn__section" id="hosted-chart"></section>
    <section class="learn__section" id="from-chart"></section>
    ${idmcFlows.length ? `<section class="learn__section" id="flows"><h2>New displacements each year (IDMC)</h2>
      <p class="muted">A yearly count of movements, not people living displaced: one person forced to move twice is counted twice.
      These are not added to the totals above and are not drawn on the same axis.</p>
      ${idmcFlows.map((k) => `<div id="flow-${k}"></div>`).join("")}</section>` : ""}
    ${topHTML}
    ${c.demographics !== undefined ? `<section class="learn__section" id="age-sex-wrap"></section>` : ""}
    <section class="learn__section" id="country-sits"><h2>Situations involving ${esc(P)}</h2>
      ${Object.entries(groups).map(([g, list]) => `<h3 class="sub-h">${esc(g)} (${list.length})</h3><ul class="plain-list">${list.slice(0, 40).map((s) => `<li><a href="situation.html?id=${esc(s.id)}">${esc(s.title)}</a> <span class="small muted tabular">${s.years ? `${s.years[0]} to ${s.years[1]}` : ""}</span></li>`).join("")}</ul>`).join("") || '<p class="muted">No situations.</p>'}
    </section>
    <p class="small muted">${esc(c.notes.hosted)} ${esc(c.notes.from)} ${esc(c.notes.internal)}${c.notes.idmc ? ` ${esc(c.notes.idmc)}` : ""}</p></div>`;
  applyNumbers(main);
  setTopic({ title: main.querySelector("h1")?.textContent.trim(), type: "Country", heading: main.querySelector("h1") });
  main.querySelectorAll("[data-term-help]").forEach((b) => b.addEventListener("click", () => openTerm(G[b.dataset.termHelp], b)));
  // who are the refugees hosted here: age and sex (sums over origins; plain numbers, like the rest of this page)
  const asw = main.querySelector("#age-sex-wrap");
  if (asw) {
    ageSexBlock(asw, c.demographics, { group: c.demographics?.group || `refugees from other countries living in ${P}`, idBase: `country-${iso.toLowerCase()}` });
    bindGlossary(asw, Object.values(G));
  }

  // year-end totals: every series with data is drawn; a one-year series (or a lone year) as a labelled dot
  const lines = (obj) => Object.entries(obj).filter(([, v]) => v.some(([, x]) => x != null))
    .map(([k, v]) => ({ k, key: k, color: COLOR[k] || C.context, pts: v.filter(([, x]) => x != null).map(([year, value]) => ({ year, value })) }));
  const block = (id, titleOf, obj, after = "") => {
    const ls = lines(obj);
    const host = document.getElementById(id);
    if (!ls.length) { if (after) host.innerHTML = `<p class="small muted">${esc(after)}</p>`; return; }
    // the title names exactly the groups drawn; with more than 3 lines it names the first two and "other groups"
    // (every other line is one of those), and the full list goes to the Data view, the CSV and the aria-label
    const ks = ls.map((l) => l.k);
    const full = titleOf(ks);
    const title = esc(ks.length > 3 ? titleOf(ks, true) : full);
    const years = [...new Set(ls.flatMap((l) => l.pts.map((p) => p.year)))].sort((a, b) => a - b);
    // list a source only if this chart draws its data
    const srcs = [ls.some((l) => UNHCR_KEYS.has(l.k)) && "UNHCR Refugee Data Finder (2026 release)", ls.some((l) => l.k === "idps_idmc_conflict") && "IDMC GIDD (HDX file of 24 May 2026)"].filter(Boolean);
    chartBlock(host, {
      id: `${iso}-${id}`, filename: `${iso}_${id}`, title, source: `${srcs.length > 1 ? "Sources" : "Source"}: ${srcs.join("; ")}`,
      fullTitle: ks.length > 3 ? full : "",
      summary: `${full}. Lines for ${ls.map((l) => LABEL[l.k] || l.k).join(", ")}.`,
      note: "Each line is a separate count, made at the end of each year; lines are never added together. A series with a single year shows as a dot.",
      draw: (w) => Plot.plot({ ...base(w, 260), marginRight: w < 520 ? 70 : 170, marks: [Plot.ruleY([0], { stroke: "var(--line-strong)" }),
        ...ls.map((l) => Plot.lineY(gapped(l.pts), { x: "year", y: "value", stroke: l.color, strokeWidth: 2, strokeDasharray: l.k === "idps_unhcr" ? "4,3" : null })),
        ...isolatedMarks(ls),
        ...ls.map((l) => Plot.text([l.pts[l.pts.length - 1]], { x: "year", y: "value", text: () => (w < 520 && SHORT[l.k]) || LABEL[l.k] || l.k, dx: 8, textAnchor: "start", fill: inkOf(l.color), fontWeight: 500, lineWidth: w < 520 ? 6 : 14, className: "end-label" })),
        Plot.tip(ls.flatMap((l) => l.pts.map((p) => ({ ...p, k: l.k }))), Plot.pointer({ x: "year", y: "value", title: (d) => `${LABEL[d.k]}, ${d.year}\n${fmt(d.value)}` }))] }),
      table: { columns: [{ key: "year", label: "Year", type: "year" }, ...ls.map((l) => ({ key: l.k, label: LABEL[l.k] || l.k, type: "num" }))],
        rows: years.map((y) => Object.fromEntries([["year", y], ...ls.map((l) => [l.k, l.pts.find((p) => p.year === y)?.value ?? null])])) },
    });
    if (after) host.insertAdjacentHTML("beforeend", `<p class="small muted country-none">${esc(after)}</p>`);
  };
  // the short form: the first two groups drawn, then "and other groups"
  const shortList = (names) => `${names.slice(0, 2).join(", ")} and other groups`;
  block("hosted-chart", (ks, short) => `${cap(short ? shortList(ks.map(groupName)) : listJoin(ks.map(groupName)))} from abroad living in ${P}`, c.hosted);
  // no internal year-end series: say so plainly under the chart (no data is not zero)
  const noInside = insideKeys.length ? ""
    : flowKeys.length ? `No end-of-year figures for people displaced inside ${P} in UNHCR or IDMC data. This is not the same as zero. IDMC's yearly new displacements are shown below.`
    : `No internal displacement figures for ${P} in UNHCR or IDMC data. This is not the same as zero.`;
  block("from-chart", (ks, short) => {
    const abroad = ks.filter((k) => ABROAD_KEYS.includes(k)).map(groupName);
    // the place is named once: after "from X, abroad" the inside part says "the country"
    const inside = ks.some((k) => INSIDE_KEYS.includes(k)) ? insidePhrases(abroad.length && !short ? "it" : P) : [];
    if (short) return `${cap(shortList([...abroad, ...inside]))} from ${P}, ${abroad.length && inside.length ? "abroad and inside it" : inside.length ? "inside the country" : "living abroad"}`;
    if (!abroad.length) return cap(listJoin(inside));
    return `${cap(listJoin(abroad))} from ${P} living abroad${inside.length ? `, and ${listJoin(inside)}` : ""}`;
  }, { ...c.from, ...Object.fromEntries(Object.entries(insideSeries).filter(([, v]) => v && v.length)) }, noInside);

  // a change in who is counted (a team limitation on a pair page, explains_change): a short note under the chart that
  // draws that pair, with its source (country pages have no Limitations section)
  for (const n of c.chart_notes || []) {
    const host = document.getElementById(n.chart === "hosted" ? "hosted-chart" : "from-chart");
    if (!host?.querySelector(".chart")) continue;
    const src = (n.sources || []).map((r) => (r.url ? `<a href="${esc(r.url)}">${esc(r.label)}</a>` : esc(r.label))).join("; ");
    host.insertAdjacentHTML("beforeend", `<p class="small country-count-note" data-count-change="${n.years.join("-")}">
      <strong>${esc(n.text)}.</strong> ${esc(n.detail)}${src ? ` Source: ${src}.` : ""}
      <a href="situation.html?id=${esc(n.situation_id)}#limitations">More on this</a></p>`);
  }

  // IDMC's yearly new displacements: a bar per year, never on the year-end axis
  const FLOW = { idmc_conflict_new: ["New displacements from conflict and violence (IDMC)", C.idp, "conflict"],
    idmc_disaster_new: ["New displacements from disasters (IDMC)", C.context, "disaster"] };
  for (const k of idmcFlows) {
    const allPts = c.internal[k].map(([year, value]) => ({ year, value }));         // a year IDMC gives no figure for keeps its row: "no data"
    const pts = allPts.filter((p) => p.value != null);
    const [title, color, word] = FLOW[k];
    const y0 = allPts[0].year, y1 = allPts[allPts.length - 1].year;      // the range includes a "no data" year at either end
    const domain = Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i);
    chartBlock(document.getElementById(`flow-${k}`), {
      id: `${iso}-${k}`, filename: `${iso}_${k}`, title: `${title}, ${y0 === y1 ? y0 : `${y0} to ${y1}`}`,
      source: `Source: IDMC GIDD (HDX file of 24 May 2026), new displacements (${word})`,
      summary: `Bar chart of IDMC new displacements from ${word} in ${P}, a yearly count of movements.`,
      note: "A yearly count of movements, not people. Years without a bar have no figure in IDMC's data.",
      draw: (w) => {
        const b = base(w, 200);
        const mr = w < 520 ? 20 : 40;
        // bars stay at most 48 px wide, so one or two years don't fill the whole chart
        const step = (w - (b.marginLeft ?? 40) - mr) / domain.length;
        const padding = Math.min(0.9, Math.max(0.1, 1 - 48 / step));
        return Plot.plot({ ...b, marginRight: mr,
        x: { ...base(w).x, type: "band", domain, padding, tickFormat: (d) => (domain.length <= 8 || d % 5 === 0 ? String(d) : "") },
        marks: [Plot.barY(pts, { x: "year", y: "value", fill: color, fillOpacity: 0.85, insetLeft: 1, insetRight: 1 }),
          ...(pts.length <= 3 ? [Plot.text(pts, { x: "year", y: "value", text: (d) => fmt(d.value), dy: -8, fill: inkOf(color), fontWeight: 500 })] : []),
          Plot.ruleY([0], { stroke: "var(--line-strong)" }),
          Plot.tip(pts, Plot.pointerX({ x: "year", y: "value", title: (d) => `${d.year}: ${fmt(d.value)} new displacements (${word})` }))] });
      },
      table: { columns: [{ key: "year", label: "Year", type: "year" }, { key: "value", label: `New displacements (${word})`, type: "num" }],
        rows: allPts },
    });
  }
  // an area India's official map doesn't show separately: the note in place of the mini map (whose figures: the page's)
  const figSrc = ["hosted", "from"].some((g) => Object.values(c[g] || {}).some((v) => v?.some?.(([, x]) => x != null))) ? "UNHCR" : "IDMC";
  const cgNote = NOT_SEPARATE[iso] ? MAP_SOURCE.notSeparate(NOT_SEPARATE[iso], figSrc)
    : PART_OF[iso] ? MAP_SOURCE.partOf(P, PART_OF[iso].name, figSrc)
    : NO_SHAPE[iso] ? MAP_SOURCE.noShape(NO_SHAPE[iso], figSrc) : "";
  renderMiniGlobe(document.getElementById("cg"), { origin: iso, hosts: [], originName: NOT_SEPARATE[iso] || c.name, figures: { originRole: "" },
    // click (or Enter/Space) opens the larger map beside the page; the mini map travels into it
    onExpand: (btn) => import("./map-dialog.js").then((m) => m.openCountryMap({ iso, name: NOT_SEPARATE[iso] || c.name, trigger: btn, missingNote: cgNote })),
    missingNote: NOT_SEPARATE[iso] ? MAP_SOURCE.notSeparate(NOT_SEPARATE[iso], figSrc)
      : PART_OF[iso] ? MAP_SOURCE.partOf(P, PART_OF[iso].name, figSrc)
      : NO_SHAPE[iso] ? MAP_SOURCE.noShape(NO_SHAPE[iso], figSrc) : "" })
    // the button's name is a sentence: "Open larger map of the United States"
    .then(() => document.querySelector("#cg .mini-globe__btn")?.setAttribute("aria-label", `Open larger map of ${NOT_SEPARATE[iso] || P}`))
    .catch(() => {});
} catch (e) {
  console.error(e);
  main.innerHTML = `<div class="page page--narrow"><div class="empty-state"><h3>No data for this country</h3>
    <p class="muted">We have no displacement figures for ${esc(iso)}.</p><p><a href="index.html">Back to the globe</a> · <a href="request.html?q=${esc(iso)}">Request data</a></p></div></div>`;
}
