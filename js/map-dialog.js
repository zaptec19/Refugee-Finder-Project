// The larger situation map, in the split side panel beside the page (js/popout.js; a bottom sheet on phones).
// It fits the panel's width; zoom, the number format, other hosts and the table view stay inside the panel.
// Every figure comes from the situation JSON (series, by_host, hosts_latest, origin_total). The map never
// calculates a number; a missing value says "no data".
import { renderMiniGlobe } from "./minimap.js";
import { getJSON } from "./data.js";
import { esc, fmt, mode, setMode } from "./format.js";
import { openSide } from "./popout.js";
import { MAP_SOURCE } from "./config.js";
import { bordersLineHTML, wireBordersNotes } from "./borders.js";
import { pinButton } from "./icons.js";
import { pin, syncPins } from "./collection.js";
import { figuresFor } from "./map-figures.js";
import { mapMorph } from "./map-morph.js";

let dlg = null;          // the map as drawn in the side panel (a new element each time it is shown)
let fmtWired = false;

function hostNamesFor(S, hostIsos) {
  return S.type === "named" ? hostIsos.map((h) => (S.hosts_latest || []).find((x) => x.host_iso3 === h)?.name || h) : [S.host_name].filter(Boolean);
}

/** The map's source line (js/config.js MAP_SOURCE): borders, the figures' source, what the arrows mean. */
function sourceLine(S, SRC) {
  const id = S.type === "idp" ? S.series?.[S.main_measure]?.[0]?.source_id : "unhcr-pop-2026";
  const fig = id === "unhcr-pop-2026" ? MAP_SOURCE.figuresUNHCR : `${SRC[id]?.short || ""}, ${SRC[id]?.dataset || ""} (${(SRC[id]?.release || "").replace(/ \(.*$/, "")})`;
  return MAP_SOURCE.big(fig);
}

function shell(body) {
  body.innerHTML = `
    <div class="map-dialog map-dialog--side">
      <div class="map-dialog__box">
        <header class="map-dialog__head">
          <h3 id="map-dialog-title" class="map-dialog__title"></h3>
        </header>
        <div class="map-dialog__body">
          <div class="map-dialog__map" data-morph-target></div>
          <div class="map-dialog__table" hidden></div>
        </div>
        <div class="map-dialog__bar">
          <div class="map-dialog__zoom" role="group" aria-label="Zoom">
            <button class="btn btn--sm" type="button" data-zoom="in" aria-label="Zoom in">+</button>
            <button class="btn btn--sm" type="button" data-zoom="out" aria-label="Zoom out">&minus;</button>
            <button class="btn btn--sm" type="button" data-zoom="reset">Reset</button>
          </div>
          <div class="seg map-dialog__fmt" role="group" aria-label="Number format">
            <button type="button" data-mfmt="ind" title="Indian format: lakh and crore">1,00,000</button>
            <button type="button" data-mfmt="intl" title="International format">100,000</button>
          </div>
          <label class="map-dialog__toggle" hidden><input type="checkbox" data-extra> Show other host countries</label>
          <button class="linklike map-dialog__view" type="button" data-mapview aria-pressed="false">Table view</button>
          <span class="map-dialog__pin"></span>
        </div>
        <p class="map-dialog__extra small muted" hidden></p>
        <p class="map-missing small" hidden></p>
        <footer class="map-dialog__foot small muted">
          <p class="map-dialog__cap"></p>
          <p class="map-dialog__src"></p>
        </footer>
      </div>
    </div>`;
  dlg = body.querySelector(".map-dialog");
  return dlg;
}

let ctx = null;   // { trigger, map, S, MEAS, SRC, fig, table }

/** Open the larger map for a situation, beside the page. `trigger` is the mini globe button (it stays highlighted).
 *  The mini map travels into the panel and back (js/map-morph.js). */
export function openMapDialog({ S, MEAS, SRC, trigger, pinItem = null, missingNote = "" }) {
  const fig = figuresFor(S, MEAS, SRC);
  const hostNames = hostNamesFor(S, fig.hostIsos);
  return openSpec({
    key: `map:${S.id}`, trigger, pinItem, missingNote, fig, hostNames, S, MEAS, SRC,
    origin: S.origin_iso3, originName: S.origin_name, source: sourceLine(S, SRC),
    figures: { measureWord: fig.measureWord, hosts: fig.hosts, originText: fig.originText, extra: fig.extra, origin: fig.origin, originAll: fig.originAll },
  });
}

/** The larger map for a country page: the country alone (names on hover, no figures, so no table or number format). */
export function openCountryMap({ iso, name, trigger, missingNote = "" }) {
  return openSpec({
    key: `map:country:${iso}`, trigger, missingNote, fig: { hostIsos: [], extra: [] }, hostNames: [], origin: iso, originName: name,
    source: "", figures: { originRole: "" }, plain: true,
  });
}

function openSpec(spec) {
  wireFmt();
  const morph = mapMorph(spec.trigger);
  return openSide({
    kind: "map", title: "Map", announce: "Map opened beside the page", key: spec.key, origin: { el: spec.trigger, morph },
    render: (body) => {
      const mine = fill(body, spec);
      mine.morph = morph;
      return { landed: () => draw(mine), morphTarget: mine.root.querySelector("[data-morph-target]") };
    },
  });
}

function fill(body, spec) {
  const { S, trigger, pinItem, missingNote, fig, hostNames, originName } = spec;
  shell(body);
  dlg.querySelector(".map-dialog__title").textContent = `${originName}${hostNames.length ? ` to ${hostNames.join(" and ")}` : ""}`;
  dlg.querySelector(".map-dialog__cap").innerHTML = hostNames.length
    ? `from ${esc(originName)} <span aria-hidden="true">&rsaquo;</span> to ${hostNames.map(esc).join(" and ")}` : esc(originName);
  const miss = dlg.querySelector(".map-missing");
  miss.textContent = missingNote;
  miss.hidden = !missingNote;
  const pinSlot = dlg.querySelector(".map-dialog__pin");
  pinSlot.innerHTML = pinItem ? pinButton({ key: pinItem.key, label: `the map of ${S?.title || originName}` }) : "";
  pinSlot.querySelector(".pin-btn")?.addEventListener("click", (e) => pin(pinItem, e.currentTarget));
  syncPins(pinSlot);
  const srcEl = dlg.querySelector(".map-dialog__src");
  srcEl.innerHTML = `${bordersLineHTML()}${spec.source ? ` ${esc(spec.source)}` : ""}`;
  wireBordersNotes(srcEl);
  dlg.querySelector(".map-dialog__toggle").hidden = !fig.extra.length;
  // a country map has no figures: no number format and no table view
  if (spec.plain) dlg.querySelectorAll(".map-dialog__fmt, [data-mapview]").forEach((n) => { n.hidden = true; });
  dlg.querySelector(".map-dialog__map").innerHTML = '<p class="small muted map-dialog__loading">Loading the map…</p>';
  syncFmt();
  ctx = { ...spec, root: dlg };
  wire(dlg);
  return ctx;
}

async function draw(mine) {
  if (!mine.root.isConnected || mine.map) return;
  const { fig, hostNames } = mine;
  const area = mine.root.querySelector(".map-dialog__map");
  const out = await renderMiniGlobe(area, {
    size: "large", origin: mine.origin, hosts: fig.hostIsos, originName: mine.originName, hostNames, figures: mine.figures,
  });
  mine.map = out?.controls || null;
  if (ctx === mine) globalThis.wv1MapDialog = { controls: mine.map, drawn: () => mine.map?.drawn };
  // the big map is ready: it fades in over the mini map that travelled here
  await mine.morph?.land(area);
}

function syncFmt() {
  dlg?.querySelectorAll("[data-mfmt]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mfmt === mode())));
}

function wire(root) {
  root.querySelector(".map-dialog__bar").addEventListener("click", (e) => {
    const z = e.target.closest("[data-zoom]")?.dataset.zoom;
    if (z && ctx?.map) {
      if (z === "in") ctx.map.zoom(1.4);
      else if (z === "out") ctx.map.zoom(1 / 1.4);
      else ctx.map.reset();
      return;
    }
    if (e.target.closest("[data-mapview]")) toggleTable();
    const f = e.target.closest("[data-mfmt]")?.dataset.mfmt;
    if (f) setMode(f);       // the same setting as the page's own switch
  });
  root.querySelector("[data-extra]").addEventListener("change", (e) => {
    ctx?.map?.setExtra(e.target.checked);
    showExtraNote(e.target.checked);
    if (!dlg.querySelector(".map-dialog__table").hidden) renderTable();
  });
}

// the number format switch: arrow figures, tooltips and the table follow it
function wireFmt() {
  if (fmtWired) return;
  fmtWired = true;
  document.addEventListener("numfmt-change", () => {
    syncFmt();
    if (!dlg?.isConnected || !ctx) return;
    ctx.map?.redraw();
    if (!dlg.querySelector(".map-dialog__table").hidden) renderTable();
  });
}

async function showExtraNote(on) {
  const el = dlg.querySelector(".map-dialog__extra");
  if (!on || !ctx) { el.hidden = true; return; }
  let ids = new Set();
  try { ids = new Set((await getJSON("data/web/situations.json")).map((s) => s.id)); } catch { /* links are optional */ }
  const hidden = new Set(ctx.map?.hiddenExtra || []);
  const far = ctx.fig.extra.filter((x) => hidden.has(x.iso)).map((x) => x.name);
  el.innerHTML = `The other host countries are separate situations: ${ctx.fig.extra.map((x) => (ids.has(x.id)
    ? `<a href="situation.html?id=${esc(x.id)}">${esc(x.name)}</a>` : esc(x.name))).join(", ")}.${far.length
    ? ` Not drawn because ${far.length > 1 ? "they are" : "it is"} on the far side of the globe from this situation: ${far.map(esc).join(", ")} (see the table view).` : ""}`;
  el.hidden = false;
}

function toggleTable() {
  const mapEl = dlg.querySelector(".map-dialog__map");
  const tableEl = dlg.querySelector(".map-dialog__table");
  const btn = dlg.querySelector("[data-mapview]");
  const toTable = tableEl.hidden;
  if (toTable) renderTable();
  tableEl.hidden = !toTable;
  mapEl.hidden = toTable;
  dlg.querySelectorAll("[data-zoom]").forEach((b) => { b.disabled = toTable; });
  btn.textContent = toTable ? "Map view" : "Table view";
  btn.setAttribute("aria-pressed", String(toTable));
}

function renderTable() {
  const { S, fig, hostNames } = ctx;
  if (!S) return;
  const showExtra = dlg.querySelector("[data-extra]").checked;
  const num = (v) => (v && Number.isFinite(v.value) ? fmt(v.value) : '<span class="no-data">no data</span>');
  const o = fig.origin;
  const rows = [
    [S.origin_name, "Where they come from", o && Number.isFinite(o.value) ? `${fmt(o.value)} ${S.type === "idp" ? "" : `(${fig.measureWord} living in other countries)`}` : '<span class="no-data">no data</span>', o?.year ?? "", o ? (ctx.SRC[o.source_id]?.short || "") : ""],
    ...fig.hostIsos.map((iso, i) => [hostNames[i] || iso, "Where they live", num(fig.hosts[iso]), fig.hosts[iso]?.year ?? "", fig.hosts[iso]?.source || ""]),
    ...(showExtra ? fig.extra.map((x) => [x.name, "Other country where they live (another situation)", num(x), x.year ?? "", x.source]) : []),
  ];
  dlg.querySelector(".map-dialog__table").innerHTML = `<table class="table">
      <caption class="sr-only">Countries on this map and their latest figures</caption>
      <thead><tr><th scope="col">Country</th><th scope="col">Role</th><th scope="col">Figure (${esc(fig.measureWord)})</th><th scope="col">Year</th><th scope="col">Source</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><th scope="row">${esc(r[0])}</th><td>${esc(r[1])}</td><td class="tabular">${r[2]}</td><td class="tabular">${esc(String(r[3]))}</td><td>${esc(r[4])}</td></tr>`).join("")}</tbody>
    </table>`;
}
