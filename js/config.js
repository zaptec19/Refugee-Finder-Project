// Site settings. REPO is the GitHub repository ("owner/name") that data requests open issues in.
// Leave empty until the repository exists; the request page then offers the text to copy instead.
export const REPO = "zaptec19/Refugee-Finder-Project";

// Map credits: one place for the wording and the release used under every map. The borders are Natural Earth's
// India point of view (Admin 0 countries, 1:10m, release v5.1.2), simplified by pipeline/geo.py into the two files
// js/geo.js loads (data/web/geo/countries-ind-110m.json and -50m.json).
const NE_RELEASE = "v5.1.2";
// the full credit, with the release: the borders popover, the datasets page, tooltips and the source lines of pinned maps
const BORDERS = `Natural Earth (India point of view, ${NE_RELEASE})`;
// the words under each map: plain, no release (the "What does this mean?" popover beside it has the full credit)
const BORDERS_PLAIN = "Natural Earth, drawn as India officially shows them";
const FIGURES_UNHCR = "UNHCR Refugee Data Finder (2026 release)";
const ARROWS = "Arrows link origin and host countries; they don't show the route people travelled.";
export const MAP_SOURCE = {
  release: NE_RELEASE,
  files: { 110: "data/web/geo/countries-ind-110m.json", 50: "data/web/geo/countries-ind-50m.json" },
  figuresUNHCR: FIGURES_UNHCR,
  /** the plain borders line under every map (home globe, mini globes, the big map); borders.js adds "What does this mean?" */
  bordersLine: `Borders: ${BORDERS_PLAIN}.`,
  /** the full credit, with the release (popover, tooltips, pinned maps' source lines) */
  credit: BORDERS,
  citation: `Natural Earth Admin 0 countries, India point of view (${NE_RELEASE}, public domain), simplified for this site.`,
  /** home globe: what follows the borders line */
  home: `Shading: ${FIGURES_UNHCR}.`,
  /** mini globes on situation and country pages (plain text, for places that can't hold the popover) */
  mini: `Borders: ${BORDERS_PLAIN}.`,
  miniTitle: `Borders: Natural Earth Admin 0 countries, India point of view (${NE_RELEASE}, public domain), simplified for this site.`,
  /** the big map: what follows the borders line; `figures` is the figures' source (UNHCR, or IDMC for internal displacement) */
  big: (figures = FIGURES_UNHCR) => `Figures: ${figures}. ${ARROWS}`,
  /** the "What does this mean?" popover and the datasets page: three plain sentences */
  bordersNote: "Borders follow India's official position, for example Jammu and Kashmir and Ladakh as shown on India's maps. Other countries' maps draw some borders differently. Maps are here only to place the data.",
  /** for an area India's map doesn't show separately (Western Sahara, Kosovo); `source` is whose figures they are */
  notSeparate: (name, source = "UNHCR") => `This map follows India's official map, which doesn't show ${name} as a separate area. The figures come from ${source}'s data for ${name}.`,
  /** for a place with no shape of its own and no country to highlight (NO_SHAPE): neutral, nothing highlighted */
  noShape: ({ label, place }, source = "IDMC") => `This map has no separate shape for ${label}, so no country is highlighted. The figures come from ${source}'s data for ${place}.`,
  /** for a place drawn as part of another country (PART_OF): that country is highlighted */
  partOf: (name, parent, source = "UNHCR") => `This map draws ${name} as part of ${parent}, so ${parent} is highlighted. The figures come from ${source}'s data for ${name}.`,
};
/** Areas that India's official map doesn't show as separate shapes (Natural Earth, India point of view). */
export const NOT_SEPARATE = { ESH: "Western Sahara", XKX: "Kosovo" };
/** Places with no shape on the map and no single country to highlight: the note in place of the map. AB9 has no
 *  name in IDMC's country column; IDMC's own disaster event records name it ("Abyei: Flood", "Abyei Administrative Area"). */
export const NO_SHAPE = { AB9: { label: "the Abyei area (IDMC's code AB9; IDMC's event records give the name)", place: "the Abyei area" } };
/** Places with no shape of their own on the map: Natural Earth draws them as part of another country (France's
 *  overseas regions, Norway's Svalbard). The map highlights that country, zoomed on the place's own part of it:
 *  the parts within `km` of `at` (longitude, latitude; only used to pick the part, never shown). */
export const PART_OF = {
  GUF: { iso: "FRA", name: "France", at: [-53.1, 3.9], km: 300 },
  GLP: { iso: "FRA", name: "France", at: [-61.55, 16.25], km: 120 },
  MTQ: { iso: "FRA", name: "France", at: [-61.0, 14.65], km: 80 },
  REU: { iso: "FRA", name: "France", at: [55.5, -21.1], km: 200 },
  MYT: { iso: "FRA", name: "France", at: [45.15, -12.8], km: 150 },
  SJM: { iso: "NOR", name: "Norway", at: [16, 78.5], km: 600 },
};

// Common adjectives for countries whose UNHCR nationality field has none (search words only, never a page title). Used by
// search-intent.js (where Enter goes) and search.js (which countries a question names).
// "Congolese" can mean either Congo: the pair that has a page wins, else the Democratic Republic of the Congo.
export const SEARCH_DEMONYMS = { COD: ["Congolese"], COG: ["Congolese"], MMR: ["Burmese"], BIH: ["Bosnian"], CZE: ["Czech"],
  MKD: ["Macedonian"], TWN: ["Taiwanese"], FJI: ["Fijian"], DJI: ["Djiboutian"], PNG: ["Papua New Guinean"], QAT: ["Qatari"],
  SRB: ["Serbian"], MNE: ["Montenegrin"], ESH: ["Sahrawi"], GNB: ["Bissau-Guinean"], GNQ: ["Equatorial Guinean"] };
