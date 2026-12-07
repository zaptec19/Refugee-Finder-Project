// Pages for every origin-host pair and every <country>-idp, built in the browser when build_web.py didn't write one
// (it writes pages only for the larger situations). Same shape as data/web/situation/<id>.json, made with the same
// rules as pipeline/build_web.py build_situation(), from:
//   data/web/rows/<o>-<measure>.json   UNHCR rows by origin (host, value, line in the original file);
//   data/web/rows-index.json           which measures each origin has rows for;
//   data/web/names.json                short names, names in a sentence, demonyms, regions (the titles' rules).
// Numbers come only from those rows. Zeros:
//   - a 0 in UNHCR's file is shown as 0 with "0 or not reported (UNHCR doesn't distinguish)";
//   - a pair with no row at all is shown as 0 for the origin's years, marked not_recorded, with the note
//     "UNHCR's data has no record of people from <origin> in <host> for <years>. Shown as 0.";
//   - a missing year inside a series that has data stays missing ("no data"), as everywhere else.
// retarget(S, measure) points a built pair page at another people type (asylum seekers, OIP) the same way.
import { getJSON, getOptionalJSON } from "./data.js";

export const CROSS = ["refugees", "asylum_seekers", "oip"];
export const WORD = { refugees: "refugees", asylum_seekers: "asylum seekers", oip: "people in need of international protection" };
export const ZERO_NOTE = "0 or not reported (UNHCR doesn't distinguish)";
const JUMP = 0.5;
const STEADY_RUN = 8;
const STEADY_MAX = 0.03;
const UNHCR = "unhcr-pop-2026";

let namesP = null;
let indexP = null;
export const loadNames = () => (namesP ||= getJSON("data/web/names.json"));
const loadIndex = () => (indexP ||= getJSON("data/web/rows-index.json"));

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);

/** "Russian refugees in India", "Refugees from the Niger in Chad": build_web.py group_title(). */
/** "Afghan refugees", "refugees from Myanmar"; stateless people and an unknown origin are not a country. */
export function people(N, o, word, start = false) {
  const w = start ? cap(word) : word;
  if (o === "XXA") return `${start ? "Stateless" : "stateless"} ${word}`;
  if (o === "UNK") return `${w} of unknown origin`;
  const dem = N[o]?.d;
  return dem ? `${dem} ${word}` : `${w} from ${N[o]?.p || o}`;
}

export function groupTitle(N, o, measure, h) {
  const head = people(N, o, WORD[measure] || "people", true);
  return h ? `${head} in ${N[h]?.p || h}` : head;
}

function yearsLabel(ys) {
  if (ys.length === 1) return String(ys[0]);
  if (ys.length === 2) return `${ys[0]} and ${ys[1]}`;
  if (ys.every((y, i) => !i || y === ys[i - 1] + 1)) return `${ys[0]} to ${ys[ys.length - 1]}`;
  return `${ys.slice(0, -1).join(", ")} and ${ys[ys.length - 1]}`;
}

function peak(s) {
  if (!s.length) return [null, []];
  const mx = Math.max(...s.map((p) => p.value));
  return [mx, s.filter((p) => p.value === mx).map((p) => p.year)];
}

// Same rule as build_web.py over_time_headline: the plain title (first year, a turning point, latest year) unless it
// hides a big swing, skips the series high (latest 15%+ below it) or links two points across a long gap; then the ends
// of the biggest hidden swing are named until none is left (hidden_swing), at most 4 points between and 190
// characters (swing_headline, _swing_title). Two or more long gaps: only the latest stretch (_short_form). A run of 5 or
// more years with no figure gets a note (gap_note) and is never described as a rise or a fall.
const SWING_UP = 1.5, SWING_DOWN = 0.5, MOVE_SHARE = 0.1, MAX_MIDDLE = 4, TITLE_MAX = 190, GAP_YEARS = 5, HIGH_DROP = 0.85;
const TINY_STEP = 0.05;
const SMALL_SHARE = 0.1;    // figures before a long gap that are all under 10% of the series high are left out of the title     // a step of less than 5% of the larger value is not called a rise or fall
const GAP_LEAD = "After a gap in the data, ";

function gapRuns(have, years) {
  const runs = [];
  for (let k = 0; k + 1 < years.length; k++) {
    const b = years[k + 1];
    let y = years[k] + 1;
    while (y < b) {
      if (have.has(y)) { y++; continue; }
      let z = y;
      while (z + 1 < b && !have.has(z + 1)) z++;
      if (z - y + 1 >= GAP_YEARS) runs.push([y, z]);
      y = z + 1;
    }
  }
  return runs;
}

function gapNote(s, years, zeros = new Set()) {
  // a UNHCR 0 year has a row: it gets its own note, so "No figures for" lists only years with no row at all
  const runs = gapRuns(new Set([...s.map((p) => p.year), ...zeros]), years).map(([a, b]) => `${a}–${b}`);
  if (!runs.length) return null;
  return `No figures for ${runs.length === 1 ? runs[0] : `${runs.slice(0, -1).join(", ")} or ${runs[runs.length - 1]}`}.`;
}

const isSwing = (a, b, top) => a > 0 && b > 0 && Math.abs(b - a) >= MOVE_SHARE * top && (b >= SWING_UP * a || b <= SWING_DOWN * a);

function segments(t, pts) {
  const have = new Set(t.map((p) => p.year));
  const segs = [[pts[0]]];
  for (let k = 1; k < pts.length; k++) {
    if (gapRuns(have, [t[pts[k - 1]].year, t[pts[k]].year]).length) segs.push([pts[k]]);
    else segs[segs.length - 1].push(pts[k]);
  }
  return segs;
}

const tiny = (x, y) => Math.abs(y - x) < TINY_STEP * Math.max(x, y, 1);
const legOf = (x, y) => (y.value > x.value ? "rose" : y.value < x.value ? "fell" : "was back at");

// a real gap: 5+ years between points a and b with no row at all (UNHCR 0 years have a row)
const rowBreak = (t, a, b, zeros) => gapRuns(new Set([...t.map((p) => p.year), ...zeros]), [t[a].year, t[b].year]).length > 0;

function swingText(subject, t, pts, then = true, zeros = new Set()) {
  const singular = subject.startsWith("Internal displacement");
  const were = singular ? "was" : "were", they = singular ? "it" : "they";
  const out = [];
  let k = 0;
  const segs = segments(t, pts);
  segs.forEach((seg, si) => {
    // across a real gap "After a gap in the data, they …"; across UNHCR 0s just a new sentence ("They …")
    const lead = si === 0 ? subject : rowBreak(t, segs[si - 1][segs[si - 1].length - 1], seg[0], zeros) ? `${GAP_LEAD}${they}`
      : they[0].toUpperCase() + they.slice(1);
    const a = t[seg[0]];
    if (seg.length === 1) { out.push(`${lead} ${were} {n${k}} in ${a.year}`); k += 1; return; }
    const b = t[seg[1]];
    let txt = tiny(a.value, b.value) ? `${lead} ${were} {n${k}} (${a.year}) and {n${k + 1}} (${b.year})`
      : `${lead} ${legOf(a, b)} from {n${k}} (${a.year}) to {n${k + 1}} (${b.year})`;
    k += 2;
    for (let j = 2; j < seg.length; j++) {
      const x = t[seg[j - 1]], y = t[seg[j]];
      if (tiny(x.value, y.value)) {
        // a tiny step is not a rise or fall: "…, were {n} (y)" in the middle, "… and were {n} (y)" at the end
        txt += `${j === seg.length - 1 ? " and" : ","} ${were} {n${k}} (${y.year})`;
        k += 1;
        continue;
      }
      const lg = legOf(x, y);
      txt += `, ${then && j === seg.length - 1 ? "then " : ""}${lg}${lg.endsWith("at") ? "" : " to"} {n${k}} (${t[seg[j]].year})`;
      k += 1;
    }
    out.push(txt);
  });
  return out.join(". ");
}

function gapEnds(t) {
  const out = new Set();
  for (let a = 0; a + 1 < t.length; a++) {
    if (t[a + 1].year - t[a].year - 1 >= GAP_YEARS) {
      // a 0 is never named: the nearest figure above 0 on that side stands for the gap's end
      for (let i = a; i >= 0; i--) if (t[i].value > 0) { out.add(i); break; }
      for (let i = a + 1; i < t.length; i++) if (t[i].value > 0) { out.add(i); break; }
    }
  }
  return out;
}

function collapse(t, pts, keep) {
  for (;;) {
    let drop = null;
    for (const seg of segments(t, pts)) {
      for (let j = 1; j < seg.length - 1; j++) {
        const i = seg[j];
        if (!keep.has(i) && legOf(t[seg[j - 1]], t[i]) === legOf(t[i], t[seg[j + 1]])) { drop = i; break; }
      }
      if (drop !== null) break;
    }
    if (drop === null) return pts;
    pts = pts.filter((i) => i !== drop);
  }
}

function oppositeSwing(t, a, b) {
  const top = Math.max(...t.map((p) => p.value));
  const up = t[b].value >= t[a].value, down = t[b].value <= t[a].value;
  let best = null;
  for (let x = a; x <= b; x++) {
    for (let y = x + 1; y <= b; y++) {
      const vx = t[x].value, vy = t[y].value;
      if (isSwing(vx, vy, top) && ((up && vy < vx) || (down && vy > vx)) && (!best || Math.abs(vy - vx) > best[0])) best = [Math.abs(vy - vx), x, y];
    }
  }
  return best ? [best[1], best[2]] : null;
}

function hiddenSwing(t, pts) {
  let best = null;
  const size = (sw) => Math.abs(t[sw[1]].value - t[sw[0]].value);
  for (const seg of segments(t, pts)) {
    for (let k = 0; k + 1 < seg.length; k++) {
      const sw = oppositeSwing(t, seg[k], seg[k + 1]);
      if (sw && (!best || size(sw) > size(best))) best = sw;
    }
  }
  return best;
}

// a UNHCR 0: "0 or not reported (UNHCR doesn't distinguish)", so a title never names it as a low or an end
const unhcrZero = (p) => p.value === 0 && String(p.source_id || "").startsWith("unhcr");

function yearRuns(years) {
  const runs = [];
  for (const y of [...years].sort((a, b) => a - b)) {
    if (runs.length && y === runs[runs.length - 1][1] + 1) runs[runs.length - 1][1] = y;
    else runs.push([y, y]);
  }
  const parts = runs.map(([a, b]) => (b > a ? `${a}–${b}` : `${a}`));
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

function overTimeHeadline(subject, s0) {
  // UNHCR 0s are left out of the title like missing years and get their own note
  const zeros = new Set(s0.filter(unhcrZero).map((p) => p.year));
  const s = s0.filter((p) => !zeros.has(p.year));
  let h = swingHeadline(subject, s, overTimeBase(subject, s), zeros);
  if (!h && zeros.size) {
    const pos = s.filter((p) => p.value > 0);
    if (pos.length === 1 && [...zeros].some((y) => y > pos[0].year)) {
      const were = subject.startsWith("Internal displacement") ? "was" : "were";
      h = { text: `${subject} ${were} {n0} in ${pos[0].year}`, nums: [pos[0].value], years: [pos[0].year] };
    }
  }
  if (h && !h.gap_note) { const note = gapNote(s, h.years, zeros); if (note) h.gap_note = note; }
  if (h && zeros.size) {
    const ys = [...zeros].filter((y) => y > h.years[0]);
    if (ys.length) h.zero_note = `UNHCR shows 0 or no report for ${yearRuns(ys)}.`;
  }
  return h;
}

function swingHeadline(subject, s, base, zeros = new Set()) {
  if (!base) return base;
  const lead = s.findIndex((p) => p.value > 0);
  const t = lead > 0 ? s.slice(lead) : s;
  const nGaps = rowGaps(t, zeros);     // a run of UNHCR 0s is not a gap here: only years with no row decide the short form
  const small = smallFirst(subject, t, zeros);
  if (small) return small;
  if (nGaps >= 2) return shortForm(subject, t, zeros);
  const h = swingTitle(subject, t, base, zeros);
  if (nGaps && !h) return shortForm(subject, t, zeros);     // one gap: the gap title, unless even its fixed points cannot fit
  return h;
}

function rowGaps(t, zeros = new Set()) {
  let n = 0;
  for (let i = 0; i + 1 < t.length; i++) if (rowBreak(t, i, i + 1, zeros)) n++;
  return n;
}

function smallSpan(ys) {
  if (ys.length === 1) return `only a small figure for ${ys[0]}`;
  if (ys[ys.length - 1] - ys[0] === ys.length - 1) return `only small figures for ${ys[0]}–${ys[ys.length - 1]}`;
  return `only small figures for some years from ${ys[0]} to ${ys[ys.length - 1]}`;
}

// small figures before a long gap don't use up the title: the title starts after the latest gap before which every
// figure is under SMALL_SHARE of the series high, and the gap note says what was left out
function smallFirst(subject, t, zeros = new Set()) {
  const top = Math.max(...t.map((p) => p.value));
  let cut = 0;
  t.forEach((p, i) => {
    if (i > 0 && p.year - t[i - 1].year - 1 >= GAP_YEARS && t.slice(0, i).every((q) => q.value < SMALL_SHARE * top)) cut = i;
  });
  if (!cut) return null;
  let rest = t.slice(cut);
  const first = rest.findIndex((p) => p.value > 0);
  if (first < 0) return null;
  rest = rest.slice(first);
  if (rest.length < 2 || rowGaps(rest, zeros) >= 2) return null;
  const base = overTimeBase(subject, rest);
  const x = base ? swingTitle(subject, rest, base, zeros) : null;
  if (!x) return null;
  const h = { ...x };
  const left = t.slice(0, cut + first).filter((p) => p.value > 0).map((p) => p.year);
  const more = gapNote(rest, h.years, zeros);
  h.gap_note = `Before ${rest[0].year}, ${smallSpan(left)}.${more ? ` ${more}` : ""}`;
  h.small_before = rest[0].year;
  return h;
}

function shortForm(subject, t, zeros = new Set()) {
  const cuts = [0];
  t.forEach((p, i) => { if (i > 0 && rowBreak(t, i - 1, i, zeros)) cuts.push(i); });
  cuts.push(t.length);
  let k = -1;
  for (let j = 0; j + 1 < cuts.length; j++) if (t.slice(cuts[j], cuts[j + 1]).some((p) => p.value > 0)) k = j;
  let lead = cuts[k];
  while (t[lead].value <= 0) lead++;
  const st = t.slice(lead, cuts[k + 1]);
  const earlier = t.slice(0, lead).filter((p) => p.value > 0).map((p) => p.year);
  let note = !earlier.length ? "" : earlier.length === 1 ? `Before ${st[0].year}, a figure only for ${earlier[0]}.`
    : `Figures for some years from ${earlier[0]} to ${earlier[earlier.length - 1]}.`;
  if (cuts[k + 1] < t.length) note += `${note ? " " : ""}From ${t[cuts[k + 1]].year} the figures are 0.`;
  let h;
  if (st.length === 1) {
    const were = subject.startsWith("Internal displacement") ? "was" : "were";
    h = { text: `${subject} ${were} {n0} in ${st[0].year}`, nums: [st[0].value], years: [st[0].year] };
  } else {
    const base = overTimeBase(subject, st);
    const x = base ? swingTitle(subject, st, base, zeros) : null;
    if (!x) return null;
    h = { ...x };
  }
  h.gap_note = note;
  h.short_form = st[0].year;
  return h;
}

function seriesHigh(t) {
  let hi = 0;
  t.forEach((p, i) => { if (p.value > t[hi].value) hi = i; });
  return hi > 0 && hi < t.length - 1 && t[t.length - 1].value <= HIGH_DROP * t[hi].value ? hi : null;
}

const indian = (n) => { const s = String(n); if (s.length <= 3) return s;
  return s.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ",") + "," + s.slice(-3); };
const intl = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ",");
// characters filled in, in the longer of the two number formats (Indian can add commas)
const fillLen = (h) => Math.max(...[intl, indian].map((f) => h.text.replace(/\{n(\d+)\}/g, (_, i) => f(h.nums[+i])).length));

function swingTitle(subject, t, base, zeros = new Set()) {
  const last = t.length - 1;
  const gaps = gapEnds(t);
  const high = seriesHigh(t);
  const stayed = base.text.startsWith(`${subject} stayed`);
  let basePts = t.map((p, i) => (base.years.includes(p.year) ? i : -1)).filter((i) => i >= 0);
  const longGap = t.some((p, i) => i > 0 && p.year - t[i - 1].year - 1 >= GAP_YEARS);
  const plainLen = fillLen(base);
  if (stayed && plainLen <= TITLE_MAX) return base;
  if (!stayed && !longGap && !hiddenSwing(t, basePts) && (high === null || basePts.includes(high)) && plainLen <= TITLE_MAX) return base;
  if (stayed) basePts = [0, last];
  const keep = new Set([0, last, ...gaps, ...(high !== null ? [high] : [])]);
  const v = (i) => t[i].value;
  const sorted = (xs) => [...new Set(xs)].sort((x, y) => x - y);
  let pts = collapse(t, sorted([...basePts, ...keep]), keep);
  for (let n = 0; n < 40; n++) {      // name the biggest hidden swing's two ends until none is left
    const sw = hiddenSwing(t, pts);
    if (!sw) break;
    pts = collapse(t, sorted([...pts, ...sw]), keep);
  }
  const size = (ps, then) => fillLen({ text: swingText(subject, t, ps, then, zeros), nums: ps.map(v) });
  let limited = null, then = true;
  for (;;) {
    if (pts.length - 2 <= MAX_MIDDLE) {
      if (size(pts, true) <= TITLE_MAX) { then = true; break; }
      if (size(pts, false) <= TITLE_MAX) { then = false; break; }
    }
    const pairs = [];
    for (const seg of segments(t, pts)) for (let k = 0; k + 1 < seg.length; k++) {
      const a = seg[k], b = seg[k + 1];
      if (!keep.has(a) || !keep.has(b)) pairs.push([Math.abs(v(b) - v(a)), a, b]);
    }
    if (!pairs.length) return null;
    // the smallest swing first; ties as Python's min over (size, a, b)
    pairs.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
    const [, a, b] = pairs[0];
    limited = pts.length - 2 > MAX_MIDDLE ? "points" : "length";
    pts = collapse(t, pts.filter((i) => keep.has(i) || (i !== a && i !== b)), keep);
  }
  if (!longGap && pts.every((a, j) => j === 0 || tiny(v(pts[j - 1]), v(a)))) {
    // every named step is tiny: the series is near-flat as told, so say where it stayed
    const vs = t.map((p) => p.value), lo = Math.min(...vs), hi = Math.max(...vs);
    if (lo === hi) return { text: `${subject} stayed at {n0} from ${t[0].year} to ${t[last].year}`, nums: [lo], years: [t[0].year, t[last].year] };
    return { text: `${subject} stayed between {n0} and {n1} from ${t[0].year} to ${t[last].year}`, nums: [lo, hi], years: [t[0].year, t[last].year] };
  }
  const out = { text: swingText(subject, t, pts, then, zeros), nums: pts.map(v), years: pts.map((i) => t[i].year) };
  const peaks = [], dips = [];
  for (const seg of segments(t, pts)) {
    for (let j = 1; j < seg.length - 1; j++) {
      const i = seg[j], a = seg[j - 1], b = seg[j + 1];
      if (v(i) > v(a) && v(i) > v(b)) peaks.push(t[i].year);
      else if (v(i) < v(a) && v(i) < v(b)) dips.push(t[i].year);
    }
  }
  if (peaks.length) out.peak = peaks.length > 1 ? peaks : peaks[0];
  if (dips.length) out.dip = dips.length > 1 ? dips : dips[0];
  if (limited) out.limited = limited;
  if (hiddenSwing(t, pts)) out.more_swings = true;    // at its limit and still skipping a big swing: a note under the title
  return out;
}

function overTimeBase(subject, s) {
  // never start on a 0 ("0 or not reported"): the title starts at the first figure above 0
  const lead = s.findIndex((p) => p.value > 0);
  if (lead > 0) s = s.slice(lead);
  if (s.length < 2) return null;
  const first = s[0];
  const last = s[s.length - 1];
  const inner = s.slice(1, -1);
  let turn = null;
  if (inner.length) {
    const hi = inner.reduce((a, b) => (b.value > a.value ? b : a));
    const lo = inner.reduce((a, b) => (b.value < a.value ? b : a));
    const endsHi = Math.max(first.value, last.value, 1);
    const endsLo = Math.min(first.value, last.value);
    // both legs must be big on the series' own scale (at least 15% of its highest value)
    const top = Math.max(...s.map((p) => p.value));
    const big = (t) => Math.abs(t.value - first.value) >= 0.15 * top && Math.abs(last.value - t.value) >= 0.15 * top;
    const up = hi.value >= 1.3 * endsHi && big(hi) ? hi.value / endsHi : 0;
    const down = lo.value <= 0.7 * endsLo && big(lo) ? Math.max(endsLo, 1) / Math.max(lo.value, 1) : 0;
    if (up || down) turn = up >= down ? hi : lo;
  }
  const leg = (a, b) => (b.value > a.value ? "rose" : "fell");
  if (turn) {
    const tail = last.value >= 1.1 * turn.value ? `then rose to {n2} (${last.year})`
      : last.value <= 0.9 * turn.value ? `then fell to {n2} (${last.year})` : `and was {n2} in ${last.year}`;
    return { text: `${subject} ${leg(first, turn)} from {n0} (${first.year}) to {n1} (${turn.year}), ${tail}`,
      nums: [first.value, turn.value, last.value], years: [first.year, turn.year, last.year] };
  }
  if (last.value >= 1.3 * Math.max(first.value, 1) || last.value <= 0.7 * first.value) {
    return { text: `${subject} ${leg(first, last)} from {n0} (${first.year}) to {n1} (${last.year})`, nums: [first.value, last.value], years: [first.year, last.year] };
  }
  const lo = Math.min(...s.map((p) => p.value));
  const hi = Math.max(...s.map((p) => p.value));
  if (lo === hi) return { text: `${subject} stayed at {n0} from ${first.year} to ${last.year}`, nums: [lo], years: [first.year, last.year] };
  return { text: `${subject} stayed between {n0} and {n1} from ${first.year} to ${last.year}`, nums: [lo, hi], years: [first.year, last.year] };
}

function autoLimitations(s) {
  const out = [];
  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1];
    const b = s[i];
    if (b.year !== a.year + 1 || !a.value) continue;
    const ch = (b.value - a.value) / a.value;
    if (Math.abs(ch) > JUMP && Math.max(a.value, b.value) >= 1000) {
      out.push({ kind: "pattern", auto: true, text: `Big change between ${a.year} and ${b.year}`,
        detail: "The figure went from {n0} to {n1} in one year. The source data doesn't say why; a change in counting can look like real movement.",
        nums: [a.value, b.value] });
    }
  }
  let run = s.length ? [s[0]] : [];
  let best = [];
  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1];
    const b = s[i];
    if (b.year === a.year + 1 && a.value && Math.abs(b.value - a.value) / a.value < STEADY_MAX) run.push(b);
    else { if (run.length > best.length) best = run; run = [b]; }
  }
  if (run.length > best.length) best = run;
  if (best.length >= STEADY_RUN) {
    out.push({ kind: "pattern", auto: true, text: `Very slow, steady change ${best[0].year} to ${best[best.length - 1].year}`,
      detail: `Each year the figure moves by less than ${Math.round(STEADY_MAX * 100)}%. Steady figures can come from registers that are updated rather than recounted; the sources don't say which.` });
  }
  return out;
}

function explainer(MEAS, measure, { what, kindOverride = null, extraNot = null }) {
  const kind = kindOverride || MEAS[measure]?.kind;
  const type = { stock: "A stock: people present at the end of the year, not the number who arrived that year.",
    flow: "A flow: counted during the year, not a count at the end of the year.",
    share: "A share: one year-end stock divided by another, both from the same source." }[kind] || "";
  const notInc = extraNot || {
    refugees: "Asylum seekers, people never registered, and people counted under other groups.",
    asylum_seekers: "People already recognised as refugees, and people who never applied.",
    oip: "Refugees and asylum seekers (counted separately).",
    idps_unhcr: "IDPs displaced by disasters, and IDPs UNHCR does not protect or assist.",
    idps_idmc_conflict: "People displaced by disasters (counted separately) and people who crossed a border.",
  }[measure] || "";
  const src = (MEAS[measure]?.source_ids || [""])[0];
  const reliability = src.startsWith("idmc")
    ? "Most IDMC figures are estimates built from several sources (governments, UN agencies, media)."
    : "Reported to UNHCR, often by the host government. The data does not say, row by row, whether a figure is a government count, a registration count or an estimate.";
  return { counted: what, type, not_included: notInc, reliability, learn: "stocks-vs-flows" };
}

async function rowsDoc(o, measure) {
  const idx = await loadIndex();
  if (!(idx[o] || []).includes(measure)) return null;
  return getOptionalJSON(`data/web/rows/${o.toLowerCase()}-${measure}.json`);
}

/** The pair's own series from an origin's rows file (with the original row of each figure). */
function pairSeries(doc, h) {
  if (!doc) return [];
  const out = [];
  for (const [y, rows] of Object.entries(doc.years)) {
    const r = rows.find((x) => x[0] === h);
    if (!r) continue;
    const p = { year: +y, value: r[1], source_id: doc.source_id, footnote: null, raw_ref: `${doc.file.replace("{year}", y)}#L${r[2]}` };
    if (r[1] === 0) p.note = ZERO_NOTE;
    out.push(p);
  }
  return out.sort((a, b) => a.year - b.year);
}

/** The search's quick answer for a pair: the latest figure of the people type asked (else the type the pair page
 *  leads with: the largest latest value), straight from the origin's rows file. null when UNHCR has no row for the pair. */
export async function pairLatest(o, h, measure = null) {
  o = o.toUpperCase(); h = h.toUpperCase();
  const types = measure && CROSS.includes(measure) ? [measure] : CROSS;
  let best = null;
  for (const m of types) {
    const s = pairSeries(await rowsDoc(o, m), h);
    if (!s.length) continue;
    const lp = s[s.length - 1];
    const key = [lp.value, Math.max(...s.map((x) => x.value))];
    if (!best || key[0] > best.key[0] || (key[0] === best.key[0] && key[1] > best.key[1])) best = { key, m, lp };
  }
  if (!best) return null;
  const N = await loadNames();
  return { measure_id: best.m, value: best.lp.value, year: best.lp.year, note: best.lp.note || null, title: groupTitle(N, o, best.m, h) };
}

/** All hosts together, per year (what build_web.py's sum_by_origin gives). */
function totals(doc) {
  const t = new Map();
  if (!doc) return t;
  for (const [y, rows] of Object.entries(doc.years)) t.set(+y, [rows.reduce((s, r) => s + r[1], 0), rows.length]);
  return t;
}

const yearsOf = (doc) => (doc ? Object.keys(doc.years).map(Number).sort((a, b) => a - b) : []);

/** Everything on a pair page that depends on which people type leads (build_web.py, the same rules). */
async function fillMain(S, measure, N, MEAS) {
  const o = S.origin_iso3;
  const h = S.host_iso3;
  const doc = await rowsDoc(o, measure);
  const word = WORD[measure];
  let s = S.series[measure] || pairSeries(doc, h);
  let notRecorded = false;
  if (!s.length) {
    // never recorded: 0 for the years the origin has any figure for this group (or the measure's span), clearly marked
    const ys = yearsOf(doc);
    const span = ys.length ? ys : [2025];
    const years = span.length > 1 ? `${span[0]} to ${span[span.length - 1]}` : String(span[0]);
    const note = `UNHCR's data has no record of ${people(N, o, word)} in ${N[h].p} for ${years}. Shown as 0.`;
    const from = span[0];
    const to = span[span.length - 1];
    s = [];
    for (let y = from; y <= to; y++) s.push({ year: y, value: 0, source_id: UNHCR, footnote: null, raw_ref: null, not_recorded: true, note });
    notRecorded = note;
  }
  S.series[measure] = s;
  S.main_measure = measure;
  S.title = S.titleFixed || groupTitle(N, o, measure, h);
  const subject = S.title;
  // origin total and this host's share
  const tot = totals(doc);
  S.origin_total = [...tot.entries()].sort((a, b) => a[0] - b[0]).map(([y, [v, n]]) => ({ year: y, value: v, source_id: UNHCR, note: `Sum of ${n} host countries` }));
  S.share = notRecorded ? [] : s.filter((p) => tot.get(p.year)?.[0]).map((p) => ({ year: p.year, value: p.value, total: tot.get(p.year)[0], pct: pct(p.value, tot.get(p.year)[0]) }));
  S.hosts_latest = [];
  if (S.origin_total.length && doc) {
    const ly = S.origin_total[S.origin_total.length - 1].year;
    const per = (doc.years[String(ly)] || []).filter((r) => r[1] > 0).sort((a, b) => b[1] - a[1]);
    S.hosts_latest = per.slice(0, 10).map((r) => ({ host_iso3: r[0], name: N[r[0]]?.n || r[0], value: r[1], year: ly }));
    if (per.length > 10) S.hosts_latest.push({ host_iso3: null, name: `${per.length - 10} other countries`, value: per.slice(10).reduce((a, r) => a + r[1], 0), year: ly, note: "Sum of the remaining host countries" });
  }
  // key numbers
  const kn = [];
  const lp = s[s.length - 1];
  const [pk, pky] = peak(s);
  const counted = `Counted by UNHCR at the end of ${lp.year}`;
  const zeroSub = lp.not_recorded ? "no record in UNHCR's data, shown as 0" : lp.value === 0 ? `${counted} · ${ZERO_NOTE}` : counted;
  kn.push({ label: `${people(N, o, word, true)} living in ${N[h].p}, ${lp.year}`, value: lp.value, year: lp.year, measure_id: measure, source_id: UNHCR, sub: zeroSub, unit: "people",
    raw_ref: lp.raw_ref, footnote: null, not_recorded: !!lp.not_recorded, note: lp.not_recorded ? lp.note : lp.note || null,
    explainer: explainer(MEAS, measure, { what: `${groupTitle(N, o, measure, h)} on 31 December ${lp.year}, as reported to UNHCR.` }) });
  if (!notRecorded && pk !== null && !(pky.length === 1 && pky[0] === lp.year)) {
    const pp = s.find((p) => p.year === pky[0]);
    kn.push({ label: `Highest on record (${yearsLabel(pky)})`, value: pk, year: pky[0], measure_id: measure, source_id: UNHCR, sub: "the most UNHCR has counted for this group at the end of a year", unit: "people",
      raw_ref: pp.raw_ref, footnote: null, years: pky,
      explainer: explainer(MEAS, measure, { what: `The highest year-end figure in UNHCR's series for this group (${s[0].year} to ${s[s.length - 1].year}).` }) });
  } else if (!notRecorded && s.length > 1) {
    // never a 0 ("0 or not reported"): the first year with a figure above 0
    const fp = s.find((p) => p.value > 0) || s[0];
    const lead0 = fp !== s[0];
    kn.push({ label: lead0 ? `First figure (${fp.year})` : `In ${fp.year}`, value: fp.value, year: fp.year, measure_id: measure, source_id: UNHCR,
      sub: lead0 ? `UNHCR shows 0 or no report before ${fp.year}` : "first year in UNHCR's data", unit: "people",
      raw_ref: fp.raw_ref, footnote: null,
      explainer: explainer(MEAS, measure, { what: `The first year-end figure above 0 in UNHCR's series for this group (${fp.year}). ${lead0 ? `Before ${fp.year} UNHCR's data shows 0, which can mean 0 or not reported. ` : ""}The latest figure (${lp.year}) is also the highest on record.` }) });
  }
  if (S.share.length) {
    const ls = S.share[S.share.length - 1];
    const who = people(N, o, word);
    kn.push({ label: `Share of all ${who} who live in ${N[h].p}`, value: ls.pct, year: ls.year, measure_id: measure, source_id: UNHCR, sub: `out of all ${who} in other countries, end of ${ls.year}`, unit: "percent",
      numerator: ls.value, denominator: ls.total, nums: [ls.value, ls.total],
      explainer: explainer(MEAS, measure, { kindOverride: "share", what: `${groupTitle(N, o, measure, h)} as a share of all ${who} in every host country on 31 December ${ls.year} ({n0} of {n1}).`,
        extraNot: "People displaced inside the country of origin, and people counted under other groups." }) });
  }
  S.key_numbers = kn.slice(0, 3);
  // headlines
  S.headlines = { ...(S.headlines || {}), over_time: notRecorded ? { text: `${subject}: no record in UNHCR's data, shown as 0`, nums: [], years: [] } : overTimeHeadline(subject, s) };
  delete S.headlines.where_people_are;
  if (S.share.length) {
    const big = Math.max(...S.share.map((p) => p.value));
    const s0 = S.share.find((p) => p.value >= 0.01 * big);
    const s1 = S.share[S.share.length - 1];
    const who = people(N, o, word);
    const where = N[h].p;
    S.headlines.where_people_are = { text: `{p0} of all ${who} in other countries live in ${where} (${s1.year}), ${s1.pct < s0.pct ? "down" : "up"} from {p1} in ${s0.year}`,
      pcts: [s1.pct, s0.pct], years: [s1.year, s0.year] };
  }
  // limitations: the page's own (team-written) ones stay; the automatic ones follow this group
  const own = (S.limitations || []).filter((l) => !l.auto);
  const lims = [...own, ...autoLimitations(s)];
  if (notRecorded) lims.unshift({ kind: "missing", auto: true, text: "No record in UNHCR's data", detail: notRecorded });
  else if (s.some((p) => p.value === 0)) lims.push({ kind: "missing", auto: true, text: "Some years show 0", detail: `In UNHCR's data a 0 can mean 0 or not reported; it doesn't distinguish. ${s.filter((p) => p.value === 0).length} of ${s.length} years show 0.` });
  S.limitations = lims;
  // from the first year with a figure above 0 (as build_web.py first_last and the key card): an earlier 0 can mean
  // "not reported"
  S.years = [(s.find((p) => p.value > 0) || s[0]).year, s[s.length - 1].year];
  S.steps = { ...(S.steps || {}), key_numbers: true, over_time: s.length >= 2 || notRecorded, where_people_are: S.share.length > 0, limitations: true, sources: true };
  S.not_recorded = !!notRecorded;
  return S;
}

/** Point a built pair page at another people type (?m=asylum_seekers): key numbers, charts, headlines and the age
 *  and sex block follow it. */
export async function retarget(S, measure, MEAS) {
  if (S.type !== "pair" || !CROSS.includes(measure) || measure === S.main_measure) return S;
  const N = await loadNames();
  await fillMain(S, measure, N, MEAS);
  await attachDemo(S, N);
  return S;
}

/** Who is in this group: age and sex, for the page's own people type only (data/web/demo/<o>.json for refugees,
 *  <o>-<measure>.json for asylum seekers and OIP; demo-index.json says which exist). No row for this type: null, and
 *  the block says UNHCR has no age or sex breakdown for this group (never another type's or another year's). */
async function attachDemo(S, N) {
  const o = S.origin_iso3, h = S.host_iso3, m = S.main_measure;
  const idx = await getOptionalJSON("data/web/demo-index.json");
  const has = !!idx && !Array.isArray(idx) && (idx[o] || []).includes(m);
  const file = m === "refugees" ? `${o.toLowerCase()}.json` : `${o.toLowerCase()}-${m}.json`;
  const demo = has ? (await getOptionalJSON(`data/web/demo/${file}`))?.[h] || null : null;
  const src = UNHCR.replace("pop", "demographics");
  S.demo_group = groupTitle(N, o, m, h);
  const words = { refugees: "refugees", asylum_seekers: "asylum seekers", oip: "people in need of international protection" }[m];
  S.demographics = demo ? { ...demo, measure: m, words, group: S.demo_group, source_id: src, n_parts: 1, note: null, traceable: true } : null;
  S.missing_items = demo ? [...(demo.sex.women + demo.sex.men === 0 ? [{ item: "Sex", why: "women and men are not reported for this group." }] : []),
    ...(demo.age.age_known === 0 ? [{ item: "Age", why: "no age groups are reported for this group." }] : [])] : [];
  S.steps = { ...(S.steps || {}), other_angles: true };
  S.datasets = (S.datasets || []).filter((d) => d !== src);
  if (demo) S.datasets.push(src);
}

/** Parse "<o>-<h>" / "<c>-idp" into ISO3 codes, or null. */
export function parseId(id) {
  const m = /^([a-z]{3})-([a-z]{3})$/i.exec(id || "");
  if (!m) return null;
  return { o: m[1].toUpperCase(), h: m[2].toUpperCase() };
}

/** A page built in the browser for any pair or any <c>-idp. Throws (status 404) for codes we don't know. */
export async function buildAuto(id, { MEAS, measure = null } = {}) {
  const p = parseId(id);
  const N = await loadNames();
  const notFound = () => Object.assign(new Error("There is no situation with this id."), { status: 404 });
  if (!p || !N[p.o]) throw notFound();
  if (p.h === "IDP") return buildIdp(p.o, N, MEAS);
  if (!N[p.h] || p.o === p.h) throw notFound();
  const { o, h } = p;
  const docs = Object.fromEntries(await Promise.all([...CROSS, "returns"].map(async (m) => [m, await rowsDoc(o, m)])));
  const series = {};
  for (const m of CROSS) {
    const s = pairSeries(docs[m], h);
    if (s.length) series[m] = s;
  }
  const ret = pairSeries(docs.returns, h);
  if (ret.length) series.returns = ret;
  // lead with the group asked for, else the one with the largest latest value (build_web.py main_measure_for)
  let main = CROSS.includes(measure) ? measure : null;
  if (!main) {
    let key = null;
    for (const m of CROSS) {
      const s = series[m];
      if (!s?.length) continue;
      const k = [s[s.length - 1].value, Math.max(...s.map((x) => x.value))];
      if (!key || k[0] > key[0] || (k[0] === key[0] && k[1] > key[1])) { key = k; main = m; }
    }
    main ||= "refugees";
  }
  const S = {
    id: id.toLowerCase(), title: "", type: "pair", origin_iso3: o, host_iso3: h, origin_name: o === "XXA" ? "no country (stateless)" : N[o].n, host_name: N[h].n,
    years: null, region: N[o].r, aliases: [], status: "auto", status_note: null, note: null, auto: true,
    main_measure: main, series, share: [], origin_total: [], hosts_latest: [], key_numbers: [], compare: [], compare_why: null,
    conflict: [], conflicts: [], main_years: [], violence_deaths: [], events: [], limitations: [],
    demographics_coverage: 0, sex_coverage: 0, demographics_year: null, missing: [], reading: [],
    datasets: [UNHCR, ...(ret.length ? ["unhcr-solutions-2026"] : [])], other_angles: {}, headlines: {},
    steps: { brief: false, inside_outside: false, compare: false, context: false, other_angles: false },
    brief_sources: [], footnotes: {}, raw_files: {}, raw_rows: {},
  };
  await fillMain(S, main, N, MEAS);
  await attachDemo(S, N);
  return S;
}

/** <c>-idp for a country without a built page: IDMC and UNHCR have no internal displacement figures for it. */
function buildIdp(c, N, MEAS) {
  const note = `IDMC and UNHCR have no internal displacement figures for ${N[c].p}.`;
  const s = [];
  for (let y = 1993; y <= 2025; y++) s.push({ year: y, value: 0, source_id: UNHCR, footnote: null, raw_ref: null, not_recorded: true, note });
  return {
    id: `${c.toLowerCase()}-idp`, title: `Internal displacement in ${N[c].p}`, type: "idp", origin_iso3: c, host_iso3: null,
    origin_name: N[c].n, host_name: null, years: [1993, 2025], region: N[c].r, aliases: [], status: "auto", auto: true,
    main_measure: "idps_unhcr", series: { idps_unhcr: s }, share: [], origin_total: [], hosts_latest: [],
    key_numbers: [{ label: `People forced from home by conflict, still inside ${N[c].p} (UNHCR count), 2025`, value: 0, year: 2025, measure_id: "idps_unhcr", source_id: UNHCR,
      sub: "no figures recorded, shown as 0", unit: "people", raw_ref: null, not_recorded: true, note,
      explainer: explainer(MEAS, "idps_unhcr", { what: `People displaced inside ${N[c].p} by conflict or violence on 31 December 2025, as reported to UNHCR. ${note}` }) }],
    compare: [], compare_why: null, conflict: [], conflicts: [], main_years: [], violence_deaths: [], events: [],
    limitations: [{ kind: "missing", auto: true, text: "No internal displacement figures", detail: `${note} Shown as 0.` }],
    demographics_coverage: 0, sex_coverage: 0, demographics_year: null, missing: [], reading: [], datasets: [UNHCR, "idmc-conflict-2026"],
    other_angles: {}, headlines: { over_time: { text: `Internal displacement in ${N[c].p}: no figures, shown as 0`, nums: [], years: [] } },
    steps: { brief: false, key_numbers: true, over_time: true, where_people_are: false, inside_outside: false, compare: false, context: false, other_angles: false, limitations: true, sources: true },
    brief_sources: [], footnotes: {}, raw_files: {}, raw_rows: {}, not_recorded: true,
  };
}
