import { useMemo, useState } from "react";
import type { Parcel } from "../types/point";
import { COUNTY_NAME, HAS_VALUATION } from "../../../config/county";
import { copyToClipboard } from "../data/clipboard";
import { money } from "../data/format";
import {
  availableReports, buildReport, defaultDir, dirWords, downloadCsv, missingReports, reportCsv, ROW_CAP, sortRows,
  type Cell, type ReportCol, type ReportRow, type RowGroup,
} from "../data/reports";
import type { ReportId, SortDir } from "../data/viewLink";
import "./views.css";

/**
 * The Reports tab of a parcels app (parcels-core 1.13.0). data/reports.ts works out the rows;
 * this draws them: a button per report, the report's introduction, a line saying how the rows
 * are filtered and sorted, and a table whose headings sort.
 *
 * Which report and which sort are the app's, kept in the address (data/viewLink.ts), so a
 * report can be linked to. Nothing here is remembered in component state except "Copied".
 */
interface ReportsViewProps<P extends Parcel> {
  /** The parcels the app's filters leave: what the Map and the Parcels List show. */
  points: P[];
  /** Every parcel in the county. */
  all: P[];
  report: ReportId;
  sortBy: string | null;
  sortDir: SortDir | null;
  onReport: (id: ReportId) => void;
  onSort: (by: string | null, dir: SortDir | null) => void;
  /** A ranking row was clicked: open the parcel's details. */
  onOpenParcel: (p: P) => void;
  /** A summary row was clicked: narrow the Parcels List to it. */
  onOpenGroup: (g: RowGroup) => void;
  /** Whether the app has a filter for this kind of row. Rows it cannot filter to are not clickable. */
  canOpenGroup: (g: RowGroup) => boolean;
  /** The filters in force, in words ("class: Agricultural; at least 10 acres"), or "" for none. */
  filterText: string;
  /** The fleet-wide CSV switch. */
  csvOn: boolean;
  /**
   * The link a Copy link button here hands out. Leave it out when the app has the filter strip
   * (components/FilterStrip.tsx), which carries the one Copy link for every tab.
   */
  shareLink?: () => string;
  /**
   * A county whose app has the reports this one's data cannot fill, linked from the note that
   * lists them (1.14.0): { county: "Mahoning", url: ".../MahoningCountyParcels/#/report/classes" }.
   * Leave it out and the note has no link. A county with every report shows no note at all.
   */
  missingExample?: { county: string; url: string };
}

const DASH = <span className="rp-muted">&mdash;</span>;

function show(v: Cell | undefined, col: ReportCol, rankOf?: number) {
  if (v == null || v === "") return DASH;
  if (typeof v === "string") return v;
  switch (col.kind) {
    case "money": return money(v);
    case "pct": return `${v.toFixed(1)}%`;
    case "acres": return v.toLocaleString("en-US", { maximumFractionDigits: v > 0 && v < 0.01 ? 4 : 2 });
    case "rank": return rankOf ? `${v.toLocaleString("en-US")} of ${rankOf.toLocaleString("en-US")}` : v.toLocaleString("en-US");
    default: return Math.round(v).toLocaleString("en-US");
  }
}

const isNum = (c: ReportCol) => c.kind !== "text" && c.kind !== "date";

export default function ReportsView<P extends Parcel>({
  points, all, report, sortBy, sortDir, onReport, onSort, onOpenParcel, onOpenGroup, canOpenGroup, filterText, csvOn, shareLink, missingExample,
}: ReportsViewProps<P>) {
  const [copied, setCopied] = useState(false);
  const defs = useMemo(() => availableReports(all, HAS_VALUATION), [all]);
  // The reports this county's data cannot fill, and what each is waiting for.
  const missing = useMemo(() => missingReports(all, HAS_VALUATION), [all]);
  // A link to a report this county does not have (taxing districts where none are published)
  // opens the first report instead of an empty page.
  const id = defs.some((d) => d.id === report) ? report : defs[0].id;
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const built = useMemo(() => buildReport(id, points, all, HAS_VALUATION, today), [id, points, all, today]);
  const { def, cols } = built;

  const sortCol = cols.find((c) => c.key === sortBy) ?? null;
  const dir: SortDir | null = sortCol ? (sortDir ?? defaultDir(sortCol)) : null;
  const rows = useMemo(() => sortRows(built.rows, cols, sortBy, sortDir), [built.rows, cols, sortBy, sortDir]);
  // Rankings number their rows; the number is the row's place in the list on screen.
  const numbered = id === "value" || id === "acres" || id === "sales";
  const capped = built.total > built.rows.length;

  const click = (c: ReportCol) => {
    if (sortCol && sortCol.key === c.key) onSort(c.key, dir === "up" ? "down" : "up");
    else onSort(c.key, defaultDir(c));
  };
  const open = (r: ReportRow<P>) => {
    if (r.parcel) onOpenParcel(r.parcel);
    else if (r.group && canOpenGroup(r.group)) onOpenGroup(r.group);
  };
  const opens = (r: ReportRow<P>) => !!r.parcel || (!!r.group && canOpenGroup(r.group));
  // A row with words of its own (a land-use code's meaning, 1.14.8) says them; the rest say what they open.
  const rowTip = (r: ReportRow<P>) => r.tip ?? (r.parcel ? `Open the details for parcel ${r.parcel.parcelNumber}` : opens(r) ? `See these parcels in the Parcels List` : undefined);

  const copy = async () => {
    if (shareLink && (await copyToClipboard(shareLink()))) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };
  const exportCsv = () => downloadCsv(reportCsv(cols, rows), `${COUNTY_NAME}CountyParcels_${def.file}.csv`);

  return (
    <div id="reports-wrap">
      <div className="rp-bar">
        <div className="seg" role="tablist" aria-label="Reports">
          {defs.map((d) => (
            <button key={d.id} type="button" role="tab" aria-selected={d.id === id} className={d.id === id ? "active" : undefined} title={d.blurb} onClick={() => onReport(d.id)}>
              {d.label}
            </button>
          ))}
        </div>
        <label className="rp-pick">
          <span>Report</span>
          <select value={id} onChange={(e) => onReport(e.target.value as ReportId)}>
            {defs.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
          </select>
        </label>
        <span className="rp-actions">
          {shareLink && (
            <button type="button" className="rp-btn" title="Copy a link that opens this report with the same filters and the same sort. The link holds the question, not the numbers, so it always shows current data." onClick={copy}>
              {copied ? "\u2713 Copied" : "Copy link"}
            </button>
          )}
          {csvOn && (
            <button type="button" className="rp-btn" title="Download this report as a spreadsheet file, in the order shown" onClick={exportCsv} disabled={!rows.length}>
              Download CSV
            </button>
          )}
        </span>
      </div>

      <p className="rp-blurb">
        <b>{COUNTY_NAME} County: {def.label}.</b> {def.blurb}
      </p>
      {missing.length > 0 && (
        <p className="rp-blurb" title={`These reports are built from figures in the County Auditor's property records. The parcel file this app has for ${COUNTY_NAME} County does not carry them, so the reports are left out instead of being shown empty. They appear here by themselves once the file has them`}>
          <b>Not in {COUNTY_NAME} County&rsquo;s parcel data:</b>{" "}
          {missing.map((m, i) => (
            <span key={m.what}>
              {i > 0 ? "; " : ""}{m.what} ({m.reports.map((d) => d.label).join(", ")})
            </span>
          ))}
          . Those reports are left out here and appear once the parcel file carries {missing.map((m) => m.what).join(" and ")}.
          {missingExample && (
            <>
              {" "}
              <a className="rp-link" href={missingExample.url} target="_blank" rel="noreferrer" title={`Open the ${missingExample.county} County Parcels app on its Reports tab, where the Auditor's data fills every report`}>
                See them for {missingExample.county} County &#8599;
              </a>
            </>
          )}
        </p>
      )}
      {filterText ? (
        <p className="report-filter" role="status">
          This report is filtered like the Map and the Parcels List: <b>{points.length.toLocaleString("en-US")}</b> of {all.length.toLocaleString("en-US")} parcels ({filterText}).
        </p>
      ) : null}
      {built.note ? <p className="rp-note">{built.note}</p> : null}
      {rows.length > 0 && (
        <p className="sort-note" role="status">
          {capped && <>Showing the first <b>{built.rows.length.toLocaleString("en-US")}</b> of {built.total.toLocaleString("en-US")}. </>}
          {sortCol && dir ? (
            <>
              <b>Sorted by {sortCol.label}</b>, {dirWords(sortCol, dir)}{capped ? ` (the ${ROW_CAP} rows shown, not the whole county)` : ""}.{" "}
              <button type="button" className="rp-link" title={`Put the rows back in the report's own order: ${def.order}`} onClick={() => onSort(null, null)}>
                Back to report order
              </button>
            </>
          ) : (
            <>
              <b>Report order</b>: {def.order}.<span className="rp-wide"> Click a column heading to sort by it.</span>
            </>
          )}
        </p>
      )}
      {rows.length > 0 && (
        <div className="rp-sortpick">
          <label>
            <span>Sort by</span>
            <select value={sortCol?.key ?? ""} onChange={(e) => { const c = cols.find((x) => x.key === e.target.value); if (c) onSort(c.key, defaultDir(c)); else onSort(null, null); }}>
              <option value="">Report order</option>
              {cols.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </label>
          {sortCol && dir && (
            <button type="button" className="rp-btn" title="Reverse the order" aria-label={`Reverse the order (now ${dirWords(sortCol, dir)})`} onClick={() => onSort(sortCol.key, dir === "up" ? "down" : "up")}>
              {dir === "up" ? "\u25B2" : "\u25BC"}
            </button>
          )}
        </div>
      )}

      <div className="table-scroll">
        {rows.length === 0 ? (
          <p className="rp-empty">
            {id === "unmapped" && points.length ? "Every one of these parcels is on the map." : "Nothing in this report. No parcels match the current filters."}
          </p>
        ) : (
          <table className="rp-table">
            <thead>
              <tr>
                {numbered && <th className="num static" title="The row's place in the list on screen. It re-numbers when the list is sorted or filtered.">#</th>}
                {cols.map((c) => {
                  const active = sortCol?.key === c.key;
                  return (
                    <th key={c.key} className={`${isNum(c) ? "num" : ""}${active ? " sorted" : ""}` || undefined} aria-sort={active ? (dir === "up" ? "ascending" : "descending") : "none"}>
                      <button type="button" title={`${c.tip} Click to sort, ${dirWords(c, active && dir === defaultDir(c) ? (dir === "up" ? "down" : "up") : defaultDir(c))}.`} onClick={() => click(c)}>
                        {c.label}{active ? (dir === "up" ? " \u25B2" : " \u25BC") : ""}
                      </button>
                    </th>
                  );
                })}
                <th className="spacer-col" aria-hidden="true"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, n) => {
                const can = opens(r);
                return (
                  <tr key={r.id} className={can ? "opens" : undefined} title={rowTip(r)} tabIndex={can ? 0 : undefined} onClick={can ? () => open(r) : undefined} onKeyDown={can ? (e) => { if (e.key === "Enter") open(r); } : undefined}>
                    {numbered && <td className="num rank" data-label="#">{(n + 1).toLocaleString("en-US")}</td>}
                    {cols.map((c, i) => (
                      <td key={c.key} className={`${isNum(c) ? "num" : ""}${i === (cols[0].kind === "rank" ? 1 : 0) ? " lead" : ""}${sortCol?.key === c.key ? " sorted" : ""}` || undefined} data-label={c.label}>
                        {i === (cols[0].kind === "rank" ? 1 : 0) && r.dot ? <span className="type-dot" style={{ background: r.dot }} /> : null}
                        {show(r.vals[c.key], c, built.rankOf)}
                      </td>
                    ))}
                    <td className="spacer-col"></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
