import { useMemo, useState } from "react";
import type { Resource } from "../types/resource";
import type { Narrow } from "../state/filterReducer";
import { FACILITY_TYPES_IN_ORDER } from "../data/facilityTypes";
import { SERVICE_FILTERS } from "../data/filters";
import { JURISDICTION_OPTIONS } from "../data/jurisdictions";
import { linkWord, type LayerId } from "../lib/shareLink";
import { PLACES_MEASURES } from "../data/placesData";
import { povertyForPlace, tractAt, type Tract } from "../data/tractHealth";
import { useTractData } from "../hooks/useTractData";
import { haversineMiles } from "../utils/distance";
import styles from "./ReportsView.module.css";

/**
 * Reports tab. Follows the fleet's report-link rules (FleetStandards,
 * "Report links"): the report is named in the address, the reports obey the
 * same search and filters as the Map and List, a heading click sorts and the
 * sort is part of the link, and the sorted column is marked and said in words.
 *
 * Every number here is counted when the report is shown, from whatever data
 * the app holds that day; nothing in a link is a number.
 *
 * Two reports are by census tract and read the map's overlay data
 * (data/tractHealth): "Health by tract" and "Food deserts and care". A row
 * click in those opens the Map on the tract with the matching overlay on.
 * A column an app has no data for is left out, and the food report is not
 * offered where no tract is flagged.
 *
 * The same file in every Health Access app. Nothing in it names a county.
 */

export const REPORT_IDS = [
  "types",
  "services",
  "places",
  "specialties",
  "tracts",
  "food",
] as const;
export type ReportId = (typeof REPORT_IDS)[number];

export function isReportId(v: string | null | undefined): v is ReportId {
  return (REPORT_IDS as readonly string[]).includes(v ?? "");
}

/** "down" = highest first / Z to A. "up" = lowest first / A to Z. */
export type SortDir = "up" | "down";
export interface ReportSort {
  by: string;
  dir: SortDir;
}

/** How a cell is written. "int" (a count) when a column does not say. */
type Fmt = "int" | "pct" | "yrs" | "mi" | "rate" | "yesno";

/** The map overlay that goes with a tract report column. */
export interface TractShow {
  layer: LayerId;
  /** Health-measures overlay measure (a CDC PLACES id). */
  measure?: string;
}

interface Col {
  /** Link name: short, lower case, letters and digits. */
  key: string;
  label: string;
  tip: string;
  fmt?: Fmt;
  /** A 0 in this column is an access gap and is shaded. */
  gap?: boolean;
  /** Tract reports: the overlay a row click turns on when sorted by this column. */
  show?: TractShow;
}

interface Row {
  id: string;
  name: string;
  /** null = no data for this cell. */
  nums: Record<string, number | null>;
  /** A row click narrows the filters to this and opens the List... */
  narrow?: Narrow;
  /** ...or, for a tract row, opens the Map on this tract (GEOID). */
  tract?: string;
  /**
   * A name in two parts ("9207.00" and "Warren (Township)"): side by side on a
   * wide screen, one under the other on a phone. `name` stays the whole thing,
   * for sorting and the CSV.
   */
  parts?: [string, string];
}

/** The tract table, and which tract each provider is in. */
interface Area {
  status: "loading" | "error" | "ready";
  tracts: Tract[];
  /** geoid -> place at the tract's center. */
  places: Map<string, string>;
  /** provider id -> geoid. */
  tractOf: Map<string, string>;
}

interface Built {
  label: string;
  blurb: string;
  nameLabel: string;
  nameTip: string;
  cols: Col[];
  rows: Row[];
  /** The report's own order, as a sort and in words. */
  own: ReportSort;
  order: string;
  /** Many columns: the name column stays in view while the rest scroll. */
  wide?: boolean;
  /** What a row click does, for the row's hover text. */
  rowTip: (name: string) => string;
  /** Tract reports: the overlay a row click turns on when the sort names none. */
  show?: TractShow;
  /** Sources and cautions, under the table. */
  note?: string;
  /** A tract report whose data is still arriving, or did not arrive. */
  pending?: "loading" | "error";
  file: string;
}

const listTip = (what: string) => (name: string) =>
  `Show the ${what} for ${name} in the List`;

const SHOWN: Col = {
  key: "shown",
  label: "Shown",
  tip: "Providers counted with the current search, facility key and filters. A click sorts by this number.",
};
const ALL: Col = {
  key: "all",
  label: "All",
  tip: "Providers counted with nothing filtered, for comparison. A click sorts by this number.",
};

const PICKER: { id: ReportId; label: string }[] = [
  { id: "types", label: "By facility type" },
  { id: "services", label: "By service" },
  { id: "places", label: "By place" },
  { id: "specialties", label: "By specialty" },
  { id: "tracts", label: "Health by tract" },
  { id: "food", label: "Food deserts" },
];

// A column's link name. linkWord keeps "pharmacy" out of the address (see
// lib/shareLink.ts): the Pharmacy column sorts as ?sortedby=rx.
const serviceCol = (key: string) => linkWord(key.toLowerCase());

// Link names for the CDC PLACES measure columns.
const MEASURE_KEYS: Record<string, string> = {
  ACCESS2: "unins",
  CHECKUP: "checkup",
  DENTAL: "dentalvisit",
  DIABETES: "diabetes",
  OBESITY: "obesity",
  BPHIGH: "bp",
};
const measureKey = (id: string) =>
  MEASURE_KEYS[id] ?? id.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20);
// The two measures where a high number is the good news.
const HIGHER_IS_BETTER = new Set(["CHECKUP", "DENTAL"]);

const measureCols = (ids?: string[]): Col[] =>
  PLACES_MEASURES.filter((m) => !ids || ids.includes(m.id)).map((m) => ({
    key: measureKey(m.id),
    label: m.label,
    fmt: "pct" as const,
    tip: `${m.label}: percent of adults living in this tract, a CDC PLACES estimate. ${
      HIGHER_IS_BETTER.has(m.id) ? "Higher is better" : "Lower is better"
    }. A click sorts by it; a row click then opens the Map colored by this measure.`,
    show: { layer: "places" as const, measure: m.id },
  }));

const POP: Col = {
  key: "pop",
  label: "Population",
  tip: "People living in the tract, as published with the CDC PLACES estimates. A click sorts by this number.",
};
const LIFE: Col = {
  key: "le",
  label: "Life expectancy",
  fmt: "yrs",
  tip: "Life expectancy at birth in years, CDC/NCHS USALEEP 2010\u20132015. A click sorts by it; a row click then opens the Map with the Life expectancy layer on.",
  show: { layer: "le" },
};

/** Services the tract report counts, out of the Filters list. */
const TRACT_SERVICES = SERVICE_FILTERS.filter(({ key }) =>
  ["primary", "dental", "mentalHealth", "pharmacy"].includes(key),
);

const tractName = (t: Tract, places: Map<string, string>) => {
  const place = places.get(t.geoid);
  return place ? `${t.label} \u00B7 ${place}` : t.label;
};
const tractParts = (
  t: Tract,
  places: Map<string, string>,
): [string, string] | undefined => {
  const place = places.get(t.geoid);
  return place ? [t.label, place] : undefined;
};
const TRACT_NAME_TIP =
  "The census tract number, with the city, village or township that covers most of it. A tract can cross place lines. A click sorts by tract number.";
const mapTip = (name: string) =>
  `Open the Map on tract ${name}, outlined, with the matching layer on`;

/** Straight-line miles from the center of a tract to the nearest of `list`. */
function nearestMiles(t: Tract, list: Resource[]): number | null {
  let best: number | null = null;
  for (const r of list) {
    if (!Number.isFinite(r.lat) || !Number.isFinite(r.lng)) continue;
    const d = haversineMiles(t.lat, t.lng, r.lat, r.lng);
    if (best === null || d < best) best = d;
  }
  return best;
}

/** Leave out a column no row has a value for (an overlay this app has no data for). */
function prune(b: Built): Built {
  if (b.rows.length === 0) return b;
  const cols = b.cols.filter((c) => b.rows.some((r) => r.nums[c.key] != null));
  if (cols.length === b.cols.length) return b;
  const ownKept = b.own.by === "name" || cols.some((c) => c.key === b.own.by);
  return {
    ...b,
    cols,
    own: ownKept ? b.own : { by: "name", dir: "up" },
    order: ownKept ? b.order : "by tract number",
  };
}

function buildTracts(shown: Resource[], area: Area): Built {
  const inTract = new Map<string, Resource[]>();
  for (const r of shown) {
    const g = area.tractOf.get(r.id);
    if (!g) continue;
    const list = inTract.get(g);
    if (list) list.push(r);
    else inTract.set(g, [r]);
  }
  // What this app has data for decides the wording, the sources line and the
  // order the report opens in.
  const hasLe = area.tracts.some((t) => t.le != null);
  const hasFood = area.tracts.some((t) => t.foodDesert != null);
  const first = PLACES_MEASURES[0];
  const holds = [
    ...(hasLe ? ["life expectancy"] : []),
    "the CDC health measures",
    ...(hasFood ? ["food access"] : []),
  ].join(", ");
  const sources = [
    "CDC PLACES (health measures and population)",
    ...(hasLe ? ["CDC/NCHS USALEEP 2010\u20132015 (life expectancy)"] : []),
    ...(hasFood ? ["USDA Food Access Research Atlas 2019 (food deserts)"] : []),
  ].join(", ");
  const older = [
    ...(hasLe ? ["Life expectancy"] : []),
    ...(hasFood ? [hasLe ? "food access" : "Food access"] : []),
  ];
  return prune({
    label: "Health by census tract",
    blurb: `Every census tract with the numbers the map layers color by (${holds}) beside the providers on screen located in it. A shaded 0 is a tract with no provider for that service. Sort by a health column to bring the tracts with the greatest need to the top, then read across for what care is there. Click a tract to see it outlined on the Map.`,
    nameLabel: "Census tract",
    nameTip: TRACT_NAME_TIP,
    cols: [
      POP,
      LIFE,
      ...measureCols(),
      {
        key: "fooddesert",
        label: "Food desert",
        fmt: "yesno",
        tip: "Yes where the USDA Food Access Research Atlas (2019) marks the tract low-income and low-access: far from a supermarket, 1 mile in town or 10 miles in the country. A click sorts by it; a row click then opens the Map with the Food access layer on.",
        show: { layer: "food" },
      },
      {
        key: "total",
        label: "Providers",
        tip: "Providers located in this tract, with the current search, facility key and filters. A click sorts by this number.",
        gap: true,
      },
      {
        key: "per10k",
        label: "Per 10,000 residents",
        fmt: "rate",
        tip: "Providers located in this tract for every 10,000 people living in it. People also use care in the next tract over, so read it as a rough guide. A click sorts by this number.",
      },
      ...TRACT_SERVICES.map(({ key, label }) => ({
        key: serviceCol(key),
        label,
        gap: true,
        tip: `Providers in this tract that offer ${label.toLowerCase()}. A click sorts by this number; sort lowest first to find the gaps.`,
      })),
    ],
    rows: area.tracts.map((t) => {
      const list = inTract.get(t.geoid) ?? [];
      const nums: Record<string, number | null> = {
        pop: t.pop,
        le: t.le,
        fooddesert: t.foodDesert == null ? null : t.foodDesert ? 1 : 0,
        total: list.length,
        per10k: t.pop ? (list.length / t.pop) * 10000 : null,
      };
      for (const m of PLACES_MEASURES) nums[measureKey(m.id)] = t.measures[m.id] ?? null;
      for (const { key } of TRACT_SERVICES) {
        nums[serviceCol(key)] = list.filter((r) => r.services[key]).length;
      }
      return {
        id: t.geoid,
        name: tractName(t, area.places),
        parts: tractParts(t, area.places),
        nums,
        tract: t.geoid,
      };
    }),
    own: hasLe
      ? { by: "le", dir: "up" }
      : first
        ? { by: measureKey(first.id), dir: HIGHER_IS_BETTER.has(first.id) ? "up" : "down" }
        : { by: "name", dir: "up" },
    order: hasLe
      ? "lowest life expectancy first"
      : first
        ? `${HIGHER_IS_BETTER.has(first.id) ? "lowest" : "highest"} ${first.label.toLowerCase()} first`
        : "by tract number",
    wide: true,
    rowTip: mapTip,
    show: { layer: "places" },
    note: `Sources: ${sources}. These are estimates for small areas: use them to compare tracts, not as exact counts. Life expectancy and food access are published on 2010 tract lines; a tract redrawn since shows the figure of the 2010 tract that covers most of it.${
      older.length
        ? ` ${older.join(" and ")} ${older.length > 1 ? "were" : "was"} published for 2010 tract lines, so a tract redrawn in 2020 shows a dash.`
        : ""
    } Poverty is published by city, village and township, and is in the By place report where the app has it.`,
    file: "health-by-census-tract.csv",
  });
}

function buildFood(shown: Resource[], area: Area): Built {
  const located = new Map<string, number>();
  for (const r of shown) {
    const g = area.tractOf.get(r.id);
    if (g) located.set(g, (located.get(g) ?? 0) + 1);
  }
  const rx = shown.filter((r) => r.services.pharmacy || r.type === "Pharmacy");
  const fqhc = shown.filter((r) => r.type.startsWith("FQHC"));
  const primary = shown.filter((r) => r.services.primary);
  const deserts = area.tracts.filter((t) => t.foodDesert === true);
  // "In town" is only worth a column when the tracts differ; when they are
  // all one kind, the note under the table says which.
  const kinds = new Set(deserts.map((t) => t.urban));
  const mixed = kinds.size > 1;
  const kindNote = mixed
    ? ""
    : kinds.has(true)
      ? " All of these are in-town tracts, where low access means more than 1 mile to a supermarket."
      : kinds.has(false)
        ? " All of these are rural tracts, where low access means more than 10 miles to a supermarket."
        : "";
  return prune({
    label: "Food deserts and care",
    blurb:
      "The census tracts the USDA marks as food deserts (low-income and far from a supermarket), each with how far it is to the nearest pharmacy, federally qualified health center and primary care provider on screen. Distances are straight lines from the center of the tract, so the drive is longer. Click a tract to see it outlined on the Map with the Food access layer on.",
    nameLabel: "Census tract",
    nameTip: TRACT_NAME_TIP,
    // The distances first: they are what the report is about, and on a phone
    // they are the columns in view beside the tract.
    cols: [
      {
        key: serviceCol("pharmacy"),
        label: "Nearest pharmacy",
        fmt: "mi",
        tip: "Straight-line miles from the center of the tract to the nearest pharmacy on screen. A click sorts by it; farthest first shows who has the longest trip.",
      },
      {
        key: "fqhc",
        label: "Nearest FQHC",
        fmt: "mi",
        tip: "Straight-line miles from the center of the tract to the nearest federally qualified health center on screen. A click sorts by it.",
      },
      {
        key: "primary",
        label: "Nearest primary care",
        fmt: "mi",
        tip: "Straight-line miles from the center of the tract to the nearest provider on screen that offers primary care. A click sorts by it.",
      },
      {
        key: "total",
        label: "Providers",
        tip: "Providers located in this tract, with the current search, facility key and filters. A click sorts by this number.",
        gap: true,
      },
      POP,
      ...(mixed
        ? [
            {
              key: "urban",
              label: "In town",
              fmt: "yesno" as const,
              tip: "Yes for an urban tract, where low access means more than 1 mile to a supermarket; No for a rural tract, where it means more than 10 miles. A click sorts by it.",
            },
          ]
        : []),
      LIFE,
      ...measureCols(["ACCESS2"]),
    ],
    rows: deserts.map((t) => ({
      id: t.geoid,
      name: tractName(t, area.places),
      parts: tractParts(t, area.places),
      nums: {
        pop: t.pop,
        urban: t.urban == null ? null : t.urban ? 1 : 0,
        total: located.get(t.geoid) ?? 0,
        [serviceCol("pharmacy")]: nearestMiles(t, rx),
        fqhc: nearestMiles(t, fqhc),
        primary: nearestMiles(t, primary),
        le: t.le,
        [measureKey("ACCESS2")]: t.measures.ACCESS2 ?? null,
      },
      tract: t.geoid,
    })),
    own: { by: serviceCol("pharmacy"), dir: "down" },
    order: "farthest from a pharmacy first",
    wide: true,
    rowTip: mapTip,
    show: { layer: "food" },
    note: `Sources: USDA Food Access Research Atlas 2019 (food deserts), CDC/NCHS USALEEP 2010\u20132015 (life expectancy), CDC PLACES (uninsured, population). Food deserts and life expectancy are published on 2010 tract lines; a tract redrawn since takes the figure of the 2010 tract that covers most of it, so one 2010 food desert can be two rows here.${kindNote} Only providers in this app are measured to, so care across the county line is not counted. A dash means no provider of that kind is on screen, or no data for the tract.`,
    file: "food-deserts-and-care.csv",
  });
}

function build(id: ReportId, all: Resource[], shown: Resource[], area: Area): Built {
  if (id === "tracts" || id === "food") {
    const b = id === "tracts" ? buildTracts(shown, area) : buildFood(shown, area);
    return area.status === "ready" ? b : { ...b, rows: [], pending: area.status };
  }

  const tally = <K,>(list: Resource[], keyOf: (r: Resource) => K | null) => {
    const m = new Map<K, number>();
    for (const r of list) {
      const k = keyOf(r);
      if (k !== null) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  };

  if (id === "types") {
    const s = tally(shown, (r) => r.type);
    const a = tally(all, (r) => r.type);
    return {
      label: "Providers by facility type",
      blurb:
        "How many providers of each facility type are on screen, beside the count with nothing filtered. Click a type to see those providers in the List.",
      nameLabel: "Facility type",
      nameTip: "The facility type, as in the Facility Key. A click sorts A to Z.",
      cols: [SHOWN, ALL],
      rows: FACILITY_TYPES_IN_ORDER.map((t) => ({
        id: t,
        name: t,
        nums: { shown: s.get(t) ?? 0, all: a.get(t) ?? 0 },
        narrow: { facilityType: t },
      })),
      own: { by: "shown", dir: "down" },
      order: "most providers shown first",
      rowTip: listTip("providers"),
      file: "providers-by-facility-type.csv",
    };
  }

  if (id === "services") {
    return {
      label: "Providers by service",
      blurb:
        "How many providers offer each service. A provider that offers several services is counted under each, so the rows add up to more than the number of providers. Click a service to see those providers in the List.",
      nameLabel: "Service",
      nameTip: "The service offered, as in Filters. A click sorts A to Z.",
      cols: [SHOWN, ALL],
      rows: SERVICE_FILTERS.map(({ key, label }) => ({
        id: key,
        name: label,
        nums: {
          shown: shown.filter((r) => r.services[key]).length,
          all: all.filter((r) => r.services[key]).length,
        },
        narrow: { service: key },
      })),
      own: { by: "shown", dir: "down" },
      order: "most providers shown first",
      rowTip: listTip("providers"),
      file: "providers-by-service.csv",
    };
  }

  if (id === "specialties") {
    const s = tally(shown, (r) => r.specialty);
    const a = tally(all, (r) => r.specialty);
    return {
      label: "Providers by specialty",
      blurb:
        "How many providers list each specialty. Providers with no specialty on record are left out. Click a specialty to see those providers in the List.",
      nameLabel: "Specialty",
      nameTip: "The specialty on the provider's record. A click sorts A to Z.",
      cols: [SHOWN, ALL],
      rows: [...a.keys()].map((name) => ({
        id: name,
        name,
        nums: { shown: s.get(name) ?? 0, all: a.get(name) ?? 0 },
        narrow: { specialty: name },
      })),
      own: { by: "shown", dir: "down" },
      order: "most providers shown first",
      rowTip: listTip("providers"),
      file: "providers-by-specialty.csv",
    };
  }

  // places: every city, village and township, by service. Zeros are gaps.
  const byPlace = new Map<string, Resource[]>();
  for (const r of shown) {
    const list = byPlace.get(r.jurisdiction);
    if (list) list.push(r);
    else byPlace.set(r.jurisdiction, [r]);
  }
  return prune({
    label: "Services by place",
    blurb:
      "Every city, village and township with its poverty rate and the number of providers on screen there, then how many of them offer each service. A shaded 0 is a place with no provider for that service. Sort by poverty rate to see the highest-need places beside their gaps. Click a place to see its providers in the List.",
    nameLabel: "Place",
    nameTip: "City, village or township the provider is located in. A click sorts A to Z.",
    cols: [
      {
        key: "total",
        label: "Providers",
        tip: "Providers located in this place, with the current search, facility key and filters. A click sorts by this number.",
        gap: true,
      },
      {
        key: "poverty",
        label: "Poverty rate",
        fmt: "pct" as const,
        tip: "Share of residents below the poverty line, ACS 5-year estimate: the number the Poverty rate map layer colors by. For a township with a city or village carved out, it is the rest of the township. A click sorts by it.",
      },
      ...SERVICE_FILTERS.map(({ key, label }) => ({
        key: serviceCol(key),
        label,
        gap: true,
        tip: `Providers in this place that offer ${label.toLowerCase()}. A click sorts by this number; sort lowest first to find the gaps.`,
      })),
    ],
    rows: JURISDICTION_OPTIONS.map((place) => {
      const list = byPlace.get(place) ?? [];
      const pov = povertyForPlace(place);
      const nums: Record<string, number | null> = {
        total: list.length,
        poverty: pov ? pov.rate * 100 : null,
      };
      for (const { key } of SERVICE_FILTERS) {
        nums[serviceCol(key)] = list.filter((r) => r.services[key]).length;
      }
      return { id: place, name: place, nums, narrow: { city: place } };
    }),
    own: { by: "total", dir: "down" },
    order: "most providers first",
    wide: true,
    rowTip: listTip("providers"),
    note: "Poverty rate: ACS 5-year estimates by city, village and township. Small places have wide margins of error.",
    file: "services-by-place.csv",
  });
}

/** A cell as the table shows it. */
const cellText = (v: number | null | undefined, fmt: Fmt = "int"): string =>
  v == null
    ? "\u2014"
    : fmt === "int"
      ? v.toLocaleString()
      : fmt === "pct"
        ? `${v.toFixed(1)}%`
        : fmt === "mi"
          ? `${v.toFixed(1)} mi`
          : fmt === "yesno"
            ? v
              ? "Yes"
              : "No"
            : v.toFixed(1);

/** A cell as the spreadsheet file holds it: a plain number, the unit in the heading. */
const cellCsv = (v: number | null | undefined, fmt: Fmt = "int"): string | number =>
  v == null
    ? ""
    : fmt === "yesno"
      ? v
        ? "Yes"
        : "No"
      : fmt === "int"
        ? v
        : Number(v.toFixed(1));

const csvLabel = (c: Col) =>
  c.fmt === "pct"
    ? `${c.label} (%)`
    : c.fmt === "mi"
      ? `${c.label} (miles)`
      : c.fmt === "yrs"
        ? `${c.label} (years)`
        : c.label;

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function download(file: string, lines: (string | number)[][]) {
  const text = lines.map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n";
  const url = URL.createObjectURL(
    new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = file;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

interface ReportsViewProps {
  /** Every provider, nothing filtered. */
  resources: Resource[];
  /** Providers passing the search, facility key and filters. */
  filtered: Resource[];
  report: ReportId;
  onReport: (id: ReportId) => void;
  /** The sort from the link; null means the report's own order. */
  sort: ReportSort | null;
  onSort: (sort: ReportSort | null) => void;
  /** Narrow the filters to one row and open the List. */
  onNarrow: (narrow: Narrow) => void;
  /** Open the Map on one census tract (GEOID), outlined, with an overlay on. */
  onTract: (geoid: string, show: TractShow) => void;
}

export function ReportsView({
  resources,
  filtered,
  report,
  onReport,
  sort,
  onSort,
  onNarrow,
  onTract,
}: ReportsViewProps) {
  // The map overlays' data by tract, and which tract each provider is in.
  const tractData = useTractData();
  const area = useMemo<Area>(() => {
    const tractOf = new Map<string, string>();
    if (tractData.status === "ready") {
      for (const r of resources) {
        const t = tractAt(tractData.tracts, r.lng, r.lat);
        if (t) tractOf.set(r.id, t.geoid);
      }
    }
    return { ...tractData, tractOf };
  }, [tractData, resources]);

  const built = useMemo(
    () => build(report, resources, filtered, area),
    [report, resources, filtered, area],
  );

  // A tract report this app has nothing for is not offered (it still opens
  // from a link, and says why it is empty).
  const picker = PICKER.filter(
    (p) =>
      p.id === report ||
      area.status !== "ready" ||
      (p.id === "tracts"
        ? area.tracts.length > 0
        : p.id !== "food" || area.tracts.some((t) => t.foodDesert === true)),
  );

  // A sort name this report does not have means the report's own order.
  const known =
    sort && (sort.by === "name" || built.cols.some((c) => c.key === sort.by));
  const active = known && sort ? sort : built.own;

  const rows = useMemo(() => {
    const sign = active.dir === "up" ? 1 : -1;
    return [...built.rows].sort((a, b) => {
      if (active.by === "name") return sign * a.name.localeCompare(b.name);
      const av = a.nums[active.by] ?? null;
      const bv = b.nums[active.by] ?? null;
      // No data goes last, whichever way the column is sorted.
      if (av === null || bv === null) {
        if (av === null && bv === null) return a.name.localeCompare(b.name);
        return av === null ? 1 : -1;
      }
      const d = av - bv;
      return d !== 0 ? sign * d : a.name.localeCompare(b.name);
    });
  }, [built, active.by, active.dir]);

  const clickHeading = (key: string) => {
    if (active.by === key) {
      onSort({ by: key, dir: active.dir === "up" ? "down" : "up" });
    } else {
      // A number column starts highest first, the name column A to Z.
      onSort({ by: key, dir: key === "name" ? "up" : "down" });
    }
  };

  const sortedCol = built.cols.find((c) => c.key === active.by);
  const sortedLabel =
    active.by === "name" ? built.nameLabel : (sortedCol?.label ?? active.by);
  const dirWords =
    active.by === "name"
      ? active.dir === "up"
        ? "A to Z"
        : "Z to A"
      : sortedCol?.fmt === "yesno"
        ? active.dir === "down"
          ? "Yes first"
          : "No first"
        : active.dir === "down"
          ? "highest first"
          : "lowest first";

  // A tract row opens the Map with the overlay the sorted column is about.
  const clickRow = (r: Row) => {
    if (r.tract) onTract(r.tract, sortedCol?.show ?? built.show ?? { layer: "places" });
    else if (r.narrow) onNarrow(r.narrow);
  };
  const ariaSort = (key: string) =>
    active.by === key
      ? active.dir === "up"
        ? "ascending"
        : "descending"
      : undefined;
  const arrow = (key: string) =>
    active.by === key ? (active.dir === "up" ? " \u25B2" : " \u25BC") : "";

  // Phone only: the explanation is one tap away, so the table starts near
  // the top of the screen. Wider screens always show it.
  const [aboutOpen, setAboutOpen] = useState(false);

  const exportCsv = () =>
    download(built.file, [
      ["#", built.nameLabel, ...built.cols.map(csvLabel)],
      ...rows.map((r, i) => [
        i + 1,
        r.name,
        ...built.cols.map((c) => cellCsv(r.nums[c.key], c.fmt)),
      ]),
    ]);

  return (
    <div className={styles.wrap} id="reports">
      <div className={styles.head}>
        <div
          className={styles.picker}
          role="group"
          aria-label="Choose a report"
        >
          {picker.map((p) => (
            <button
              key={p.id}
              type="button"
              className={p.id === report ? styles.picked : ""}
              aria-pressed={p.id === report}
              onClick={() => onReport(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
        {/* Phone: the reports as one drop-down, with CSV beside it. */}
        <select
          className={styles.pickerSelect}
          aria-label="Choose a report"
          value={report}
          onChange={(e) => onReport(e.target.value as ReportId)}
        >
          {picker.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={styles.csv}
          onClick={exportCsv}
          title="Download this report, in the order shown, as a spreadsheet file"
        >
          <span className={styles.wideOnly}>Download </span>CSV
        </button>
      </div>

      <h2 className={styles.title}>{built.label}</h2>
      <p className={styles.blurb} data-open={aboutOpen ? "true" : undefined}>
        {built.blurb}
      </p>
      <p className={styles.scope}>
        Counting <strong>{filtered.length.toLocaleString()}</strong> of{" "}
        <strong>{resources.length.toLocaleString()}</strong> providers
        <span className={styles.wideOnly}>
          {filtered.length < resources.length
            ? ": the search, Facility Key and Filters that are on apply here too."
            : "."}
        </span>{" "}
        <button
          type="button"
          className={`${styles.linkBtn} ${styles.aboutBtn}`}
          aria-expanded={aboutOpen}
          onClick={() => setAboutOpen((v) => !v)}
        >
          {aboutOpen ? "Hide the explanation" : "About this report"}
        </button>
      </p>
      <p className={styles.sortNote} role="status">
        Sorted by <strong>{sortedLabel}</strong>, {dirWords}.
        {known ? (
          <>
            {" "}
            <button
              type="button"
              className={styles.linkBtn}
              onClick={() => onSort(null)}
              title={`Back to the report's own order: ${built.order}`}
            >
              Report&rsquo;s own order
            </button>
          </>
        ) : (
          <span className={styles.wideOnly}>
            {" "}
            This is the report&rsquo;s own order: {built.order}.
          </span>
        )}
      </p>

      {built.pending ? (
        <p className={styles.pending} role="status">
          {built.pending === "loading"
            ? "Loading the census tract data\u2026"
            : "The census tract data could not be loaded. Check the connection, then open this report again."}
        </p>
      ) : rows.length === 0 && (report === "tracts" || report === "food") ? (
        <p className={styles.pending} role="status">
          This app has no census tract data for this report.
        </p>
      ) : (
      <div className={styles.scroll}>
        <table className={`${styles.table} ${built.wide ? styles.wide : ""}`}>
          <thead>
            <tr>
              <th
                scope="col"
                className={styles.rank}
                title="Place in the list as it is sorted now. It re-numbers when the sort or the filters change."
              >
                #
              </th>
              <th
                scope="col"
                aria-sort={ariaSort("name")}
                className={`${styles.nameCol} ${active.by === "name" ? styles.sorted : ""}`}
              >
                <button
                  type="button"
                  onClick={() => clickHeading("name")}
                  title={built.nameTip}
                >
                  {built.nameLabel}
                  {arrow("name")}
                </button>
              </th>
              {built.cols.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={ariaSort(c.key)}
                  className={`${styles.num} ${active.by === c.key ? styles.sorted : ""}`}
                >
                  <button
                    type="button"
                    onClick={() => clickHeading(c.key)}
                    title={c.tip}
                  >
                    {c.label}
                    {arrow(c.key)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id}>
                <td className={styles.rank}>{i + 1}</td>
                <th
                  scope="row"
                  className={`${styles.nameCol} ${active.by === "name" ? styles.sorted : ""}`}
                >
                  <button
                    type="button"
                    className={styles.rowBtn}
                    onClick={() => clickRow(r)}
                    title={built.rowTip(r.name)}
                  >
                    {r.parts ? (
                      <>
                        {r.parts[0]}
                        <span className={styles.nameSep}> {"\u00B7"} </span>
                        <span className={styles.namePlace}>{r.parts[1]}</span>
                      </>
                    ) : (
                      r.name
                    )}
                  </button>
                </th>
                {built.cols.map((c) => {
                  const v = r.nums[c.key] ?? null;
                  return (
                    <td
                      key={c.key}
                      className={`${styles.num} ${active.by === c.key ? styles.sorted : ""} ${
                        c.gap && v === 0 ? styles.gap : ""
                      } ${v === null ? styles.noData : ""}`}
                      title={v === null ? "No data" : undefined}
                    >
                      {cellText(v, c.fmt)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
      {built.note && !built.pending && (
        <p className={styles.note} data-open={aboutOpen ? "true" : undefined}>
          {built.note}
        </p>
      )}
    </div>
  );
}
