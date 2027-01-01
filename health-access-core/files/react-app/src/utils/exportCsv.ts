import type { Resource } from "../types/resource";
import { SERVICE_FILTERS } from "../data/filters";

/**
 * CSV export for the resource list.
 *
 * Exports whatever set of resources it's handed — App passes the *filtered*
 * array, so the download matches what's currently shown on the map/list
 * (City, type, service, specialty, and search filters all applied). No
 * external dependency: we build RFC-4180 text ourselves and trigger a
 * client-side download via a Blob + object URL.
 *
 * The eight boolean service flags are flattened into "Yes"/"" columns (one
 * per service) so the file opens cleanly in Excel/Sheets without a nested
 * structure. Column order is stable and human-first (name, type, address…)
 * with coordinates last.
 */

/** Quote a single CSV field per RFC 4180: wrap in quotes if it contains a
 *  comma, quote, or newline; double any embedded quotes. */
function csvField(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/** Build the CSV text (header + rows) for a set of resources. */
export function resourcesToCsv(resources: Resource[]): string {
  const serviceCols = SERVICE_FILTERS.map((s) => s.label);

  const header = [
    "Name",
    "Facility Type",
    "Specialty",
    "Address",
    "City",
    "State",
    "ZIP",
    "Jurisdiction",
    "Phone",
    "Website",
    ...serviceCols,
    "Latitude",
    "Longitude",
  ];

  const rows = resources.map((r) => {
    const base = [
      r.name,
      r.type,
      r.specialty ?? "",
      r.addr,
      r.city,
      r.state,
      r.zip,
      r.jurisdiction,
      r.phone ?? "",
      r.web ?? "",
    ];
    const services = SERVICE_FILTERS.map(({ key }) =>
      r.services[key] ? "Yes" : "",
    );
    const coords = [r.lat, r.lng];
    return [...base, ...services, ...coords].map(csvField).join(",");
  });

  // Lead with a BOM so Excel detects UTF-8 (keeps accented names intact).
  return "\uFEFF" + [header.map(csvField).join(","), ...rows].join("\r\n");
}

/** Trigger a browser download of the given resources as a .csv file. */
export function downloadResourcesCsv(
  resources: Resource[],
  filenameBase = "{{county}}-access-to-care",
): void {
  const csv = resourcesToCsv(resources);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  // Date-stamp the filename so repeated exports don't collide.
  const stamp = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filenameBase}-${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Revoke on the next tick so the click has consumed the URL.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
