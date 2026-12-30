/**
 * The Reports tab of a parcels app (parcels-core 1.13.0): what each report is and how its rows
 * are worked out. No drawing here; components/ReportsView.tsx draws what this returns.
 *
 * Two kinds of report:
 *
 * - Summaries group the parcels (by jurisdiction, by class, by land-use code, by taxing
 *   district) and total each group. A row opens the Parcels List on that group, where the app
 *   has a filter for it.
 * - Rankings list single parcels (highest value, largest, latest sales, not on the map), cut
 *   off at ROW_CAP rows. A row opens that parcel.
 *
 * Every report is built from the parcels the app's filters leave, the same set the Map and the
 * Parcels List show, so a report never contradicts the tab beside it. The one number that
 * ignores the filters is a ranking's "County #": a parcel's place among every parcel in the
 * county, which stays the same however the list is narrowed.
 *
 * Owner names are not in any report. The apps never show them.
 */
import type { Parcel } from "../types/point";
import { colorForType, nameForType, STRUCT_TYPE_LIST } from "./structTypes";
import { hasCountyLandUseNames, landUseCode, landUseName } from "./landUse";
import type { ReportId, SortDir } from "./viewLink";

/** Most rows a ranking shows. The caption says how many parcels it was cut from. */
export const ROW_CAP = 500;

export type CellKind = "text" | "int" | "pct" | "acres" | "money" | "date" | "rank";
export type Cell = string | number | null;

export interface ReportCol {
  /** The column's name in a link (?sortedby=acres). Lower-case letters and digits only. */
  key: string;
  label: string;
  /** Hover text for the heading: what the column holds. */
  tip: string;
  kind: CellKind;
}

/** What clicking a summary row narrows the Parcels List to. */
export type RowGroup = { kind: "jurisdiction"; name: string } | { kind: "class"; code: number } | { kind: "taxing"; name: string };

export interface ReportRow<P extends Parcel = Parcel> {
  id: string;
  vals: Record<string, Cell>;
  /** Set on ranking rows: the parcel the row opens. */
  parcel?: P;
  /** Set on summary rows the app can filter to. */
  group?: RowGroup;
  /** A class colour to draw as a dot before the first cell. */
  dot?: string;
  /** Hover text for the row, where the row has something to say beyond what it opens (1.14.8). */
  tip?: string;
}

export interface ReportDef {
  id: ReportId;
  label: string;
  /** One or two sentences above the table. */
  blurb: string;
  /** The report's own order, in words: "most parcels first". */
  order: string;
  /** File-name stem for the CSV download. */
  file: string;
}

export interface Report<P extends Parcel = Parcel> {
  def: ReportDef;
  cols: ReportCol[];
  rows: ReportRow<P>[];
  /** How many rows the report has before the cap. */
  total: number;
  /** A note under the blurb for something the reader should know about these rows, or "". */
  note: string;
  /** For a report with a County # column: how many parcels in the county are ranked. */
  rankOf?: number;
}

const DEFS: Record<ReportId, ReportDef> = {
  jurisdictions: { id: "jurisdictions", label: "By jurisdiction", file: "ByJurisdiction", order: "most parcels first",
    blurb: "Every city, village and township with its parcels, acreage and market value. Click a row to see that jurisdiction's parcels in the Parcels List." },
  classes: { id: "classes", label: "By class", file: "ByClass", order: "the Auditor's class order, Agricultural to Other",
    blurb: "The major classes the Auditor sorts land into, from the first digit of each parcel's land-use code. Click a row to see that class in the Parcels List." },
  landuse: { id: "landuse", label: "By land-use code", file: "ByLandUseCode", order: "most parcels first",
    blurb: "Every Ohio land-use code in use in this county and what it means, a finer cut than the major class. The app has no filter for a single code, so these rows do not open a list." },
  taxing: { id: "taxing", label: "By taxing district", file: "ByTaxingDistrict", order: "most parcels first",
    blurb: "The Auditor's taxing districts with their parcels, acreage and market value. Click a row to see that district's parcels in the Parcels List." },
  value: { id: "value", label: "Highest value", file: "HighestValue", order: "highest total market value first",
    blurb: "The parcels with the highest total market value on the Auditor's books. Click a row for the parcel's details." },
  acres: { id: "acres", label: "Largest parcels", file: "LargestParcels", order: "most acres first",
    blurb: "The largest parcels by the Auditor's acreage. Click a row for the parcel's details." },
  sales: { id: "sales", label: "Latest sales", file: "LatestSales", order: "most recent sale date first",
    blurb: "The parcels with the most recent sale date on the Auditor's books. Click a row for the parcel's details." },
  unmapped: { id: "unmapped", label: "Not on the map", file: "NotOnTheMap", order: "by parcel number",
    blurb: "Parcels in the Auditor's data that have no location here, so they are in the Parcels List but cannot be drawn on the Map. Click a row for the parcel's details." },
};

/**
 * What the county's parcel file carries beyond number, address, acreage and position. It decides
 * which reports the county gets and which columns its rankings show (1.14.0).
 */
export interface DataHave { codes: boolean; taxing: boolean; sales: boolean; valuation: boolean; acres: boolean }

/**
 * 1.14.7: a county "has acreage" when at least one parcel in a hundred carries one. Lucas has 7
 * in 204,336 and Jackson 11 in 27,867: their Acres columns were all zeros and their Largest
 * parcels report a handful of rows (27 Dec 2026).
 */
const ACRES_SHARE = 100;

export function dataHave(all: Parcel[], hasValuation: boolean): DataHave {
  let codes = false, taxing = false, sales = false, withAcres = 0;
  for (const p of all) {
    if (p.landUse) codes = true;
    if (p.taxingDistrict) taxing = true;
    if (p.saleDate) sales = true;
    if (Number.isFinite(p.acres) && p.acres > 0) withAcres++;
  }
  return { codes, taxing, sales, valuation: hasValuation, acres: withAcres * ACRES_SHARE >= all.length };
}

/**
 * 1.14.6: the sentence above a grouped report names only the figures the county's file carries.
 * Henry's By jurisdiction said "with its parcels, acreage and market value" over a table with no
 * value column (26 Dec 2026). The table already followed the data; now the sentence does.
 */
function describe(def: ReportDef, have: DataHave): ReportDef {
  if (def.id !== "jurisdictions" && def.id !== "taxing") return def;
  if (have.valuation && have.acres) return def;
  // 1.14.7: acreage is named only where the county has it, like market value since 1.14.6.
  const figures = ["parcels", ...(have.acres ? ["acreage"] : []), ...(have.valuation ? ["market value"] : [])];
  return { ...def, blurb: def.blurb.replace("parcels, acreage and market value", figures.join(" and ")) };
}

/**
 * The reports this county has, in tab order. A report its data cannot fill is left out: By class
 * and By land-use code where no parcel has a land-use code (they would each be one row, "Other"
 * and "(none)", holding every parcel: Columbiana, 24 Dec 2026), By taxing district where there are
 * no districts, Highest value where there is no valuation, Latest sales where there are no dates.
 */
export function availableReports(all: Parcel[], hasValuation: boolean): ReportDef[] {
  const have = dataHave(all, hasValuation);
  const ids: ReportId[] = ["jurisdictions"];
  if (have.codes) ids.push("classes", "landuse");
  if (have.taxing) ids.push("taxing");
  if (have.valuation) ids.push("value");
  if (have.acres) ids.push("acres");
  if (have.sales) ids.push("sales");
  ids.push("unmapped");
  return ids.map((id) => describe(DEFS[id], have));
}

/** A kind of figure the county's parcel file lacks, and the reports left out for want of it. */
export interface MissingData { what: string; reports: ReportDef[] }

/**
 * What availableReports left out and why, for the note the Reports tab shows, so a missing
 * report reads as "the county's data does not have this" and not as an app with fewer reports.
 * Empty for a county with everything.
 */
export function missingReports(all: Parcel[], hasValuation: boolean): MissingData[] {
  const have = dataHave(all, hasValuation);
  const out: MissingData[] = [];
  if (!have.codes) out.push({ what: "land-use codes", reports: [DEFS.classes, DEFS.landuse] });
  if (!have.taxing) out.push({ what: "taxing districts", reports: [DEFS.taxing] });
  if (!have.valuation) out.push({ what: "market values", reports: [DEFS.value] });
  if (!have.acres) out.push({ what: "acreage", reports: [DEFS.acres] });
  if (!have.sales) out.push({ what: "sale dates", reports: [DEFS.sales] });
  return out;
}

const num = (n: number): number => (Number.isFinite(n) ? n : 0);

interface Tally { parcels: number; acres: number; value: number; valued: number }

function summaryCols(first: ReportCol[], what: string, have: DataHave): ReportCol[] {
  const cols: ReportCol[] = [
    ...first,
    { key: "parcels", label: "Parcels", kind: "int", tip: `How many parcels are in this ${what}.` },
    { key: "share", label: "Share", kind: "pct", tip: "This row's parcels as a share of all the parcels in the report." },
  ];
  if (have.acres) cols.push({ key: "acres", label: "Acres", kind: "acres", tip: `The Auditor's acreage for this ${what}'s parcels, added up.` });
  if (have.valuation) {
    cols.push(
      { key: "value", label: "Market value", kind: "money", tip: `Total market value of this ${what}'s parcels, added up.` },
      { key: "average", label: "Average value", kind: "money", tip: "Market value divided by the parcels that have a value. Parcels with no value on file are left out of the average." },
    );
  }
  return cols;
}

function tallyBy<P extends Parcel>(points: P[], keyOf: (p: P) => string): Map<string, Tally> {
  const m = new Map<string, Tally>();
  for (const p of points) {
    const k = keyOf(p);
    let t = m.get(k);
    if (!t) m.set(k, (t = { parcels: 0, acres: 0, value: 0, valued: 0 }));
    t.parcels++;
    t.acres += num(p.acres);
    const v = num(p.totalMarket);
    t.value += v;
    if (v > 0) t.valued++;
  }
  return m;
}

function tallyVals(t: Tally, of: number, hasValuation: boolean): Record<string, Cell> {
  const vals: Record<string, Cell> = { parcels: t.parcels, share: of ? (t.parcels / of) * 100 : null, acres: t.acres };
  if (hasValuation) {
    vals.value = t.value;
    vals.average = t.valued ? t.value / t.valued : null;
  }
  return vals;
}

const byParcelsThenName = (a: ReportRow, b: ReportRow): number =>
  (b.vals.parcels as number) - (a.vals.parcels as number) || String(a.vals.name ?? a.vals.code).localeCompare(String(b.vals.name ?? b.vals.code));

/** 1 for the highest, shared by equal values ("1, 2, 2, 4"). Parcels with nothing to rank get no place. */
export function countyRanks<P extends Parcel>(all: P[], measure: (p: P) => number): { rank: Map<P, number>; of: number } {
  const have = all.filter((p) => num(measure(p)) > 0).sort((a, b) => measure(b) - measure(a));
  const rank = new Map<P, number>();
  let place = 0;
  let last = NaN;
  have.forEach((p, i) => {
    const v = measure(p);
    if (v !== last) { place = i + 1; last = v; }
    rank.set(p, place);
  });
  return { rank, of: have.length };
}

/** A ranking's columns. Class and Last sale are left out where the county has nothing to put in them. */
function parcelCols(have: DataHave, rankTip: string | null): ReportCol[] {
  const hasValuation = have.valuation;
  const cols: ReportCol[] = [];
  if (rankTip) cols.push({ key: "countyrank", label: "County #", kind: "rank", tip: rankTip });
  cols.push(
    { key: "parcel", label: "Parcel #", kind: "text", tip: "The parcel number as the Auditor prints it." },
    { key: "address", label: "Address", kind: "text", tip: "The parcel's street address. Vacant land often has none." },
  );
  if (have.codes) cols.push({ key: "class", label: "Class", kind: "text", tip: "The major class, from the first digit of the land-use code." });
  cols.push({ key: "jurisdiction", label: "Jurisdiction", kind: "text", tip: "The city, village or township the parcel is in." });
  if (have.acres) cols.push({ key: "acres", label: "Acres", kind: "acres", tip: "The Auditor's acreage for the parcel." });
  if (hasValuation) cols.push({ key: "value", label: "Market value", kind: "money", tip: "Total market value: land plus buildings." });
  if (have.sales) cols.push({ key: "sale", label: "Last sale", kind: "date", tip: "The most recent sale date on the Auditor's books." });
  return cols;
}

/** One ranking row. The class-colour dot is left off where the county has no land-use codes: every dot would be the same grey (1.14.1). */
function parcelRow<P extends Parcel>(p: P, i: number, carries: DataHave, rank?: { rank: Map<P, number>; of: number }): ReportRow<P> {
  const hasValuation = carries.valuation;
  const vals: Record<string, Cell> = {
    parcel: p.parcelNumber,
    address: p.address || null,
    class: nameForType(p.type),
    jurisdiction: p.jurisdiction || null,
    acres: num(p.acres) > 0 ? p.acres : null,
    sale: p.saleDate || null,
  };
  if (hasValuation) vals.value = num(p.totalMarket) > 0 ? p.totalMarket : null;
  if (rank) vals.countyrank = rank.rank.get(p) ?? null;
  return { id: `${p.parcelNumber}-${i}`, vals, parcel: p, dot: carries.codes ? colorForType(p.type) : undefined };
}

/**
 * Build one report.
 *
 * - `filtered`: the parcels the app's filters leave (what the Map and List show).
 * - `all`: every parcel in the county, for a ranking's "County #".
 * - `today`: YYYY-MM-DD; a sale dated after it is a keying mistake and is left out of Latest sales.
 */
export function buildReport<P extends Parcel>(id: ReportId, filtered: P[], all: P[], hasValuation: boolean, today: string): Report<P> {
  const n = filtered.length;
  const carries = dataHave(all, hasValuation);
  const def = describe(DEFS[id], carries);

  if (id === "jurisdictions" || id === "taxing") {
    const tax = id === "taxing";
    const what = tax ? "taxing district" : "jurisdiction";
    // Grouped by the value exactly as the parcel carries it, because that is what the app's
    // filter matches on; a blank is only given a name for the reader.
    const keyOf = (p: P) => (tax ? p.taxingDistrict : p.jurisdiction);
    const rows: ReportRow<P>[] = [...tallyBy(filtered, keyOf)].map(([name, t]) => ({
      id: name || "(blank)",
      vals: { name: name || "Unassigned", ...tallyVals(t, n, hasValuation) },
      group: tax ? { kind: "taxing", name } : { kind: "jurisdiction", name },
    }));
    rows.sort(byParcelsThenName);
    const first: ReportCol = { key: "name", label: tax ? "Taxing district" : "Jurisdiction", kind: "text", tip: tax ? "The Auditor's name for the taxing district." : "The city, village or township." };
    return { def, cols: summaryCols([first], what, carries), rows, total: rows.length, note: "" };
  }

  if (id === "classes") {
    const tallies = tallyBy(filtered, (p) => String(p.type));
    const rows: ReportRow<P>[] = STRUCT_TYPE_LIST.filter((t) => tallies.has(String(t.code))).map((t) => ({
      id: String(t.code),
      vals: { name: t.name, series: t.code === 0 ? null : `${t.code}00s`, ...tallyVals(tallies.get(String(t.code)) as Tally, n, hasValuation) },
      group: { kind: "class", code: t.code },
      dot: t.color,
    }));
    const first: ReportCol[] = [
      { key: "name", label: "Class", kind: "text", tip: "The major class of land." },
      { key: "series", label: "Codes", kind: "text", tip: "The land-use codes that fall in this class: 100s are 100 to 199." },
    ];
    return { def, cols: summaryCols(first, "class", carries), rows, total: rows.length, note: "" };
  }

  if (id === "landuse") {
    const rows: ReportRow<P>[] = [...tallyBy(filtered, (p) => p.landUse || "")].map(([code, t]) => {
      const type = code ? Number(code[0]) || 0 : 0;
      const use = landUseName(code);
      // A file that prints a label after the number ("510: Res-Single Family") shows the number here
      // and the meaning in the Use column.
      const shown = landUseCode(code);
      const tip = !code ? "Parcels with no land-use code on file."
        : use ? `${shown}: ${use}. ${nameForType(type)} class.`
        : `${shown}: a code of this county's own, in the ${nameForType(type)} class. The state's list does not name it.`;
      return { id: code || "none", vals: { code: shown || "(none)", use, class: nameForType(type), ...tallyVals(t, n, hasValuation) }, dot: colorForType(type), tip };
    });
    rows.sort(byParcelsThenName);
    const own = hasCountyLandUseNames();
    const first: ReportCol[] = [
      { key: "code", label: "Code", kind: "text", tip: own
        ? "The County Auditor's own land-use code for the parcel. (none) means no code is on file."
        : "The three-digit Ohio land-use code the Auditor gave the parcel. (none) means no code is on file." },
      { key: "use", label: "Use", kind: "text", tip: own
        ? "What the code means, in the County Auditor's own words."
        : "What the code means in the Ohio Department of Taxation's list (Ohio Administrative Code 5703-25-10). CAUV is the current agricultural use value program, which taxes farmland on its use as a farm. A blank is a code of the county's own; a county may also use a state code its own way." },
      { key: "class", label: "Class", kind: "text", tip: "The major class the code falls in, from its first digit." },
    ];
    // A county with its own codes (Cuyahoga's four digits) is not described as using the state's.
    const landDef = own ? { ...def, blurb: def.blurb.replace("Every Ohio land-use code in use in this county and what it means", "Every land-use code the County Auditor uses and what it means, in the Auditor's own words") } : def;
    return { def: landDef, cols: summaryCols(first, "code", carries).filter((c) => c.key !== "average"), rows, total: rows.length, note: "" };
  }

  if (id === "value" || id === "acres") {
    const measure = id === "value" ? (p: P) => num(p.totalMarket) : (p: P) => num(p.acres);
    const have = filtered.filter((p) => measure(p) > 0).sort((a, b) => measure(b) - measure(a) || a.parcelNumber.localeCompare(b.parcelNumber));
    const rank = countyRanks(all, measure);
    const rankTip = `The parcel's place among all ${rank.of.toLocaleString("en-US")} parcels in the county with ${id === "value" ? "a market value" : "an acreage"} on file, where 1 is the ${id === "value" ? "highest" : "largest"}. It does not change when the list is filtered. Equal ${id === "value" ? "values" : "acreages"} share a place.`;
    const left = n - have.length;
    return {
      def, cols: parcelCols(carries, rankTip), rows: have.slice(0, ROW_CAP).map((p, i) => parcelRow(p, i, carries, rank)), total: have.length, rankOf: rank.of,
      note: left ? `${left.toLocaleString("en-US")} parcel${left === 1 ? " has" : "s have"} no ${id === "value" ? "market value" : "acreage"} on file and ${left === 1 ? "is" : "are"} not ranked.` : "",
    };
  }

  if (id === "sales") {
    const sold = filtered.filter((p) => p.saleDate !== "");
    const have = sold.filter((p) => p.saleDate <= today).sort((a, b) => b.saleDate.localeCompare(a.saleDate) || a.parcelNumber.localeCompare(b.parcelNumber));
    const future = sold.length - have.length;
    return {
      def, cols: parcelCols(carries, null), rows: have.slice(0, ROW_CAP).map((p, i) => parcelRow(p, i, carries)), total: have.length,
      note: future ? `${future.toLocaleString("en-US")} parcel${future === 1 ? " has" : "s have"} a sale date in the future in the Auditor's data and ${future === 1 ? "is" : "are"} left out.` : "",
    };
  }

  // unmapped
  const have = filtered.filter((p) => !p.hasCoord).sort((a, b) => a.parcelNumber.localeCompare(b.parcelNumber));
  return {
    def, cols: parcelCols(carries, null), rows: have.slice(0, ROW_CAP).map((p, i) => parcelRow(p, i, carries)), total: have.length,
    note: n ? `${have.length.toLocaleString("en-US")} of ${n.toLocaleString("en-US")} parcels (${((have.length / n) * 100).toFixed(1)}%) have no location.` : "",
  };
}

/** Numbers and dates start highest/latest first; text starts A to Z. County # starts at 1. */
export function defaultDir(col: ReportCol): SortDir {
  return col.kind === "text" || col.kind === "rank" ? "up" : "down";
}

/**
 * The rows sorted by one column. An unknown column name returns the rows as they came (the
 * report's own order). Blank cells go last in either direction.
 */
export function sortRows<R extends ReportRow>(rows: R[], cols: ReportCol[], by: string | null, dir: SortDir | null): R[] {
  const col = cols.find((c) => c.key === by);
  if (!col) return rows;
  const sign = (dir ?? defaultDir(col)) === "up" ? 1 : -1;
  const text = col.kind === "text" || col.kind === "date";
  return [...rows].sort((a, b) => {
    const x = a.vals[col.key];
    const y = b.vals[col.key];
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
    return (text ? String(x).localeCompare(String(y), "en", { numeric: true }) : (x as number) - (y as number)) * sign;
  });
}

/** "most parcels first" in words for a sorted column: "highest first", "A to Z". */
export function dirWords(col: ReportCol, dir: SortDir): string {
  if (col.kind === "text") return dir === "up" ? "A to Z" : "Z to A";
  if (col.kind === "date") return dir === "up" ? "oldest first" : "latest first";
  if (col.kind === "rank") return dir === "up" ? "1 first" : "1 last";
  return dir === "up" ? "lowest first" : "highest first";
}

/** A cell as the CSV holds it: plain numbers, no "$" or "ac", so a spreadsheet can add them up. */
function csvValue(v: Cell, kind: CellKind): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (kind === "pct") return v.toFixed(1);
  if (kind === "money" || kind === "int" || kind === "rank") return String(Math.round(v));
  return String(Math.round(v * 10000) / 10000);
}

/** The report as CSV text in the order given: a header row, every cell quoted, CRLF line ends. */
export function reportCsv(cols: ReportCol[], rows: ReportRow[]): string {
  const cell = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const lines = [cols.map((c) => cell(c.kind === "pct" ? `${c.label} (%)` : c.label)).join(",")];
  for (const r of rows) lines.push(cols.map((c) => cell(csvValue(r.vals[c.key] ?? null, c.kind))).join(","));
  return lines.join("\r\n");
}

/** Download text as a file, with the UTF-8 mark Excel needs. */
export function downloadCsv(text: string, filename: string): void {
  const blob = new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
