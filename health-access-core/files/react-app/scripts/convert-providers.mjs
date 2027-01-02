/**
 * convert-providers.mjs
 *
 * Build the {{COUNTY}} County provider dataset the map plots as markers.
 *
 *   node scripts/convert-providers.mjs
 *
 * Source: Ohio Department of Health OneSource statewide provider export
 *   ../Data/fullStateofOhiofiles/Ohio_Active_Providers.csv
 * We filter to LOCATIONCOUNTY == COUNTY (county-providers.mjs), classify each record into one of
 * the app's twelve FacilityType categories, derive service flags, and write
 *   public/data/{{county}}.json
 * in the RawResource shape (see src/types/resource.ts).
 *
 * Jurisdiction is left blank here; scripts/assign-jurisdictions.mjs stamps it
 * afterward by point-in-polygon against the county GIS boundary.
 *
 * Non-human-health records (veterinary facilities, animal shelters) are
 * dropped — this is a human health-access map. OneSource files a facility once
 * per license, so multiple identical rows are collapsed to one marker.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(
  __dirname,
  "../../Data/fullStateofOhiofiles/Ohio_Active_Providers.csv",
);
const OUT = resolve(__dirname, "../public/data/{{county}}.json");

// The county's own inputs: which county, the coordinate box, known bad
// coordinates, and the three hand-kept lists that reconcile the state file with
// HRSA's health center sites (see scripts/county-providers.mjs).
//   HRSA_FQHC        state records that are HRSA sites: typed FQHC. A Set of
//                    keys, or a Map of key -> options for a record that needs
//                    them: { flagsAs: "<type>" } takes that type's service
//                    flags (default: the flags of the category the state
//                    filed), { keepSpecialty: true } leaves the state's
//                    category as the specialty (default: the FQHC specialty).
//   HRSA_NOT_LISTED  records the state calls an FQHC at an address HRSA does
//                    not list: Map of key -> the type to show instead.
//   HRSA_ADDITIONS   HRSA sites the state file has no record for; `flagsAs` is
//                    the type whose service flags the site gets.
// Keys are BUSINESSNAME + "|" + LOCATIONADDRESSLINE1, upper case.
import {
  COUNTY,
  COORD_BOX,
  COORD_CORRECTIONS,
  HRSA_FQHC,
  HRSA_NOT_LISTED,
  HRSA_ADDITIONS,
} from "./county-providers.mjs";

const FQHC_TYPE = "FQHC (Federally Qualified Health Center)";
const FQHC_SPECIALTY = "Federally Qualified Health Centers (FQHC)";

/* ---------- minimal RFC-4180 CSV parser (quotes + embedded commas/newlines) ---------- */
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/* ---------- helpers ---------- */
const up = (s) => (s || "").toUpperCase();

function has(hay, ...needles) {
  const h = up(hay);
  return needles.some((n) => h.includes(n));
}

const NAME_FIXUPS = {
  Llc: "LLC",
  Inc: "Inc",
  Pc: "PC",
  Dba: "DBA",
  Dds: "DDS",
  Md: "MD",
  Do: "DO",
  Ii: "II",
  Iii: "III",
  Va: "VA",
  Ems: "EMS",
  Uh: "UH",
  Uhhs: "UHHS",
  Caa: "CAA",
};
function titleCase(s) {
  return (s || "")
    .toLowerCase()
    .replace(/\b[\w']+/g, (w) => {
      const t = w.charAt(0).toUpperCase() + w.slice(1);
      return NAME_FIXUPS[t] ?? t;
    })
    .replace(/\s+/g, " ")
    .trim();
}

function formatPhone(raw) {
  const d = (raw || "").replace(/\D/g, "");
  if (d.length === 10)
    return "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6);
  if (d.length === 11 && d[0] === "1")
    return "(" + d.slice(1, 4) + ") " + d.slice(4, 7) + "-" + d.slice(7);
  return raw ? raw.trim() : null;
}

function normalizeWeb(raw) {
  let w = (raw || "").trim();
  if (!w || /^n\/?a$/i.test(w) || w === "-") return null;
  if (!/^https?:\/\//i.test(w)) w = "https://" + w;
  return w;
}

/**
 * Classify a OneSource record into one of the twelve FacilityType values.
 * The ODH category is authoritative for institutional types (hospital, FQHC,
 * pharmacy, clinic, health department) because a hospital system's EMS units,
 * clinics, and practitioner corps all carry the hospital's name and would
 * otherwise be miscounted as hospitals. Specialty signals that only appear in
 * the NAME (dental, vision, pharmacy) are checked first.
 */
function classify(name, category, desc) {
  const n = up(name);
  const cat = up(category);
  const d = up(desc);

  if (has(n, "PLANNED PARENTHOOD")) return "Planned Parenthood";

  if (has(n, "DENTAL", "DDS", "DENTIST", "ORTHODONT", "ENDODONT", "PERIODONT"))
    return "Dental Practice";
  if (has(n, "OPTOM", "OPHTHALM", "EYE CARE", "EYE CENTER", "EYECARE", "VISION CENTER"))
    return "Vision / Optometry";
  if (has(n, "APOTHECARY", "PHARMACY")) return "Pharmacy";

  if (cat.includes("HOSPITAL")) return "Hospital";
  if (cat.includes("FEDERALLY QUALIFIED") || d.includes("FEDERALLY QHC"))
    return "FQHC (Federally Qualified Health Center)";
  if (cat.includes("URGENT CARE") || has(n, "URGENT CARE", "CONVENIENT CARE"))
    return "Urgent Care";
  if (cat.includes("PHARMACY")) return "Pharmacy";
  if (
    cat.includes("LOCAL HEALTH DEPARTMENT") ||
    has(n, "HEALTH DEPARTMENT", "HEALTH DISTRICT", "BOARD OF HEALTH")
  )
    return "Health Department";
  if (
    cat.includes("MENTAL HEALTH") ||
    cat.includes("BUPRENORPHINE") ||
    d.includes("OPIOID TREATMENT") ||
    d.includes("OTP") ||
    has(n, "BEHAVIORAL", "MENTAL HEALTH", "COUNSELING", "PSYCHIATR", "RECOVERY CENTER")
  )
    return "Behavioral / Mental Health";
  if (cat.includes("RURAL HEALTH") || cat.includes("CLINIC"))
    return "Primary Care Clinic";

  if (cat.includes("PRACTITIONER")) {
    if (
      has(
        n,
        "FAMILY",
        "PRIMARY",
        "INTERNAL MEDICINE",
        "GENERAL PRACTICE",
        "FAMILY PRACTICE",
        "FAMILY MEDICINE",
        "PEDIATRIC",
      )
    )
      return "Primary Care Clinic";
    return "Specialty Practice";
  }

  return "Other";
}

/** The name with punctuation and company suffixes removed, for spotting the
 *  same facility filed more than once. */
function dedupeName(name) {
  return up(name)
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\b(LLC|INC|INCORPORATED|CORP|CORPORATION|CO|LTD|PLLC|PC)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A street address reduced to a comparable form: punctuation out, the common
 *  street words and directions abbreviated, "SUITE"/"UNIT"/"#" as STE. The
 *  suite stays in, so two offices in one building are still two. */
const ADDR_WORDS = {
  ROAD: "RD", STREET: "ST", AVENUE: "AVE", AVE: "AVE", DRIVE: "DR", BOULEVARD: "BLVD",
  HIGHWAY: "HWY", LANE: "LN", COURT: "CT", PARKWAY: "PKWY", PLACE: "PL", CIRCLE: "CIR",
  TRAIL: "TRL", NORTH: "N", SOUTH: "S", EAST: "E", WEST: "W",
  SUITE: "STE", UNIT: "STE", APT: "STE", ROOM: "STE", RM: "STE",
};
function dedupeAddr(line1, line2, zip) {
  const words = up(line1 + " " + line2)
    .replace(/#/g, " STE ")
    .replace(/[^A-Z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => ADDR_WORDS[w] ?? w);
  if (!words.length || !/^\d/.test(words[0])) return ""; // no street number: don't trust it
  return words.join(" ") + " " + zip;
}

/** Derive boolean service flags from the final type + name. */
function services(type, name) {
  const s = {
    primary: false,
    dental: false,
    mentalHealth: false,
    substanceUse: false,
    prenatal: false,
    pediatric: false,
    vision: false,
    pharmacy: false,
  };
  const n = up(name);
  switch (type) {
    case "FQHC (Federally Qualified Health Center)":
      s.primary = s.dental = s.mentalHealth = s.prenatal = s.pediatric = true;
      break;
    case "Hospital":
      s.primary = true;
      break;
    case "Primary Care Clinic":
      s.primary = true;
      break;
    case "Urgent Care":
      s.primary = true;
      break;
    case "Dental Practice":
      s.dental = true;
      break;
    case "Vision / Optometry":
      s.vision = true;
      break;
    case "Pharmacy":
      s.pharmacy = true;
      break;
    case "Behavioral / Mental Health":
      s.mentalHealth = true;
      if (has(n, "RECOVERY", "SUBSTANCE", "ADDICTION", "OPIOID", "SUBOXONE"))
        s.substanceUse = true;
      break;
    default:
      break;
  }
  if (has(n, "PEDIATR", "CHILDREN")) s.pediatric = true;
  if (has(n, "WOMEN", "OB/GYN", "OBGYN", "MATERNAL", "MATERNITY", "PRENATAL"))
    s.prenatal = true;
  return s;
}

/* ---------- main ---------- */
const text = readFileSync(SRC, "utf8");
const rows = parseCSV(text);
const header = rows[0].map((h) => h.trim());
const idx = Object.fromEntries(header.map((h, i) => [h, i]));
const col = (r, name) => (r[idx[name]] ?? "").trim();

const out = [];
const seen = new Set();
const seenExact = new Set();
const seenAddr = new Set();
let merged = 0;
let mergedByAddr = 0;
let dropped = 0;
let skippedNonHuman = 0;
let deduped = 0;
let seq = 0;

for (let i = 1; i < rows.length; i++) {
  const r = rows[i];
  if (up(col(r, "LOCATIONCOUNTY")) !== COUNTY) continue;

  const category = col(r, "BUSINESSTYPECATEGORYDESC");
  const desc = col(r, "BUSINESSTYPEDESCRIPTION");
  const rawName = col(r, "BUSINESSNAME");

  if (
    up(category).includes("VETERINARY") ||
    up(desc).includes("VET FACILITY") ||
    up(desc).includes("ANIMAL SHELTER")
  ) {
    skippedNonHuman++;
    continue;
  }

  const fix = COORD_CORRECTIONS[up(rawName)];
  const lat = fix ? fix.lat : Number(col(r, "LOCATIONLAT"));
  const lng = fix ? fix.lng : Number(col(r, "LOCATIONLONG"));
  // Guard against missing/zero and corrupt source coordinates: anything
  // outside the county's generous box (county-providers.mjs) is dropped.
  const validCoord =
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat > COORD_BOX.south &&
    lat < COORD_BOX.north &&
    lng > COORD_BOX.west &&
    lng < COORD_BOX.east;
  if (!validCoord) {
    dropped++;
    continue;
  }

  const classified = classify(rawName, category, desc);
  const hrsaKey = up(rawName) + "|" + up(col(r, "LOCATIONADDRESSLINE1"));
  const hrsaOpt = HRSA_FQHC.has(hrsaKey)
    ? (HRSA_FQHC instanceof Map ? HRSA_FQHC.get(hrsaKey) ?? {} : {})
    : null;
  const hrsaFqhc = hrsaOpt !== null;
  const type = hrsaFqhc
    ? FQHC_TYPE
    : (HRSA_NOT_LISTED.get(hrsaKey) ?? classified);

  // A state record with no name (some lab certificates) gets a label from its
  // category, so the list never shows a blank row.
  const shownName =
    titleCase(rawName) ||
    "Unnamed (" + (category === "CLIA" ? "CLIA lab" : category || desc || "state record") + ")";

  // OneSource files a facility once per license, often with the name typed a
  // little differently each time ("Abc Health Care Inc" / "Abc Health Care,
  // Inc"). One pin per facility: same name once punctuation and company
  // suffixes are ignored, same type, and either the same spot (to about 100 m)
  // or the same street address.
  // Exact repeats (same name, type and coordinates) are dropped first, as they
  // always were. A near repeat is dropped too, but still uses up an id, so the
  // ids of the records that remain are the ones they had before this rule.
  const exactKey = up(rawName) + "|" + type + "|" + lat.toFixed(5) + "|" + lng.toFixed(5);
  if (seenExact.has(exactKey)) {
    deduped++;
    continue;
  }
  seenExact.add(exactKey);
  const key =
    dedupeName(shownName) + "|" + type + "|" + lat.toFixed(3) + "|" + lng.toFixed(3);
  // The state geocodes each license row on its own, so the same address can
  // land a few hundred feet apart. Same name, same type and the same street
  // address (suite included) is the same facility wherever the pin fell.
  const addrPart = dedupeAddr(
    col(r, "LOCATIONADDRESSLINE1"),
    col(r, "LOCATIONADDRESSLINE2"),
    (col(r, "LOCATIONZIP") || "").slice(0, 5),
  );
  const addrKey = addrPart ? dedupeName(shownName) + "|" + type + "|" + addrPart : "";
  if (seen.has(key) || (addrKey && seenAddr.has(addrKey))) {
    if (!seen.has(key)) mergedByAddr++;
    merged++;
    seq++;
    seen.add(key);
    if (addrKey) seenAddr.add(addrKey);
    continue;
  }
  seen.add(key);
  if (addrKey) seenAddr.add(addrKey);

  const addr2 = col(r, "LOCATIONADDRESSLINE2");
  const addr =
    titleCase(col(r, "LOCATIONADDRESSLINE1")) +
    (addr2 ? " " + titleCase(addr2) : "");

  out.push({
    id: "AC-" + String(++seq).padStart(4, "0"),
    name: shownName,
    type,
    addr: addr.trim(),
    city: titleCase(col(r, "LOCATIONCITY")),
    state: col(r, "LOCATIONSTATE") || "OH",
    zip: (col(r, "LOCATIONZIP") || "").slice(0, 5),
    lat,
    lng,
    specialty:
      hrsaFqhc && !hrsaOpt.keepSpecialty
        ? FQHC_SPECIALTY
        : category || desc || null,
    phone: formatPhone(col(r, "VOICEPHONE")),
    web: normalizeWeb(col(r, "WEBSITE")),
    services: services(hrsaFqhc ? (hrsaOpt.flagsAs ?? classified) : type, rawName),
    jurisdiction: undefined,
  });
}

for (const a of HRSA_ADDITIONS) {
  out.push({
    id: "AC-" + String(++seq).padStart(4, "0"),
    name: a.name,
    type: FQHC_TYPE,
    addr: a.addr,
    city: a.city,
    state: "OH",
    zip: a.zip,
    lat: a.lat,
    lng: a.lng,
    specialty: FQHC_SPECIALTY,
    phone: a.phone,
    web: null,
    services: services(a.flagsAs, a.name),
    jurisdiction: undefined,
  });
}

writeFileSync(OUT, JSON.stringify(out, null, 2) + "\n", "utf8");

const byType = {};
for (const o of out) byType[o.type] = (byType[o.type] ?? 0) + 1;
console.log("{{COUNTY}} providers written: " + out.length);
console.log("  dropped (no coords): " + dropped);
console.log("  skipped (veterinary/animal): " + skippedNonHuman);
console.log("  deduped (duplicate license rows): " + deduped);
console.log("  merged (same facility, name typed differently): " + merged);
console.log("    of those, matched by street address (pins apart): " + mergedByAddr);
console.log("By type:");
for (const [t, n] of Object.entries(byType).sort((a, b) => b[1] - a[1]))
  console.log("  " + String(n).padStart(4) + "  " + t);
console.log("Wrote " + OUT);
