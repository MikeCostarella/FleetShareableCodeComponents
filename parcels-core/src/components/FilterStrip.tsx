import { useState, type ReactNode } from "react";
import { copyToClipboard } from "../data/clipboard";
import "./views.css";

/**
 * The fleet's filter strip, for a parcels app (parcels-core 1.13.0): one row under the tabs with
 * a Filters button, a search box, a chip for each filter that is on, Copy link and Clear all.
 * It shows on every tab, because the Map, the Parcels List and the Reports all obey the same
 * filters.
 *
 * In the statewide apps the Filters button unfolds the choices inside the strip. A county has
 * dozens of jurisdictions and taxing districts, which do not fit there, so here the button opens
 * the app's slide-out Filters panel instead. Everything else is the same strip.
 *
 * On a phone the strip is folded to one row by default (Filters button with its count, search
 * box, and a small unfold button), so it does not take the map's room. Unfolding shows the
 * chips, Copy link and Clear all. On a wide screen there is nothing to fold and no button.
 *
 * Help (1.14.3): when the app passes `onHelp`, a round "?" button opens its Help drawer from the
 * strip, so help is one click away on every tab. It used to be a button floating on the map,
 * which went away with the map on the Parcels List and Reports tabs. It sits at the right end of
 * the row on a wide screen, and in the first row (after the search box) on a phone, where it
 * stays visible while the strip is folded.
 */
export interface StripChip {
  label: string;
  /** Turn this one filter off. */
  clear: () => void;
}

interface FilterStripProps {
  /** Whether the Filters panel is open. */
  open: boolean;
  onToggle: () => void;
  chips: StripChip[];
  onClearAll: () => void;
  /** The text in the search box. */
  query: string;
  onQueryChange: (q: string) => void;
  /** Enter was pressed: run the search. */
  onSearch: () => void;
  /** The link Copy link hands out: this tab, this report and sort, and the filters a link can carry. */
  shareLink: () => string;
  /** Anything else for the row, drawn after the chips. */
  children?: ReactNode;
  /** Open the app's Help drawer. Leave it out and the strip has no "?" button. */
  onHelp?: () => void;
}

export default function FilterStrip({ open, onToggle, chips, onClearAll, query, onQueryChange, onSearch, shareLink, children, onHelp }: FilterStripProps) {
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  // Phones only (the CSS ignores it on a wide screen): whether the second part of the strip shows.
  const [unfolded, setUnfolded] = useState(false);
  const copy = async () => {
    setCopied((await copyToClipboard(shareLink())) ? "yes" : "no");
    window.setTimeout(() => setCopied(""), 2200);
  };
  return (
    <div className={"filter-strip" + (unfolded ? "" : " folded")} role="region" aria-label="Filters">
      <form
        className="fs-row"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          onSearch();
        }}
      >
        <button
          type="button"
          className={"fs-toggle" + (open ? " open" : "")}
          aria-expanded={open}
          title={open ? "Close the Filters panel" : "Open the Filters panel: classes, jurisdictions, value and acreage"}
          onClick={onToggle}
        >
          <span className="fs-chevron" aria-hidden="true">&#9656;</span>
          Filters{chips.length ? ` (${chips.length})` : ""}
        </button>
        <input
          type="search"
          className="fs-search"
          placeholder="Search address or parcel #"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          aria-label="Search parcels"
          title="Type an address, a parcel number or a ZIP code and press Enter. The map, the list and the reports narrow to the parcels that match"
        />
        <button
          type="button"
          className="fs-more"
          aria-expanded={unfolded}
          aria-label={unfolded ? "Hide the filter chips, Copy link and Clear all" : "Show the filters that are on, Copy link and Clear all"}
          title={unfolded ? "Hide the filter chips, Copy link and Clear all" : "Show the filters that are on, Copy link and Clear all"}
          onClick={() => setUnfolded((v) => !v)}
        >
          <span aria-hidden="true">{unfolded ? "\u25B4" : "\u25BE"}</span>
        </button>
        {onHelp && (
          // Here in the markup so it is in the first row on a phone; views.css moves it to the
          // right end of the row on a wide screen.
          <button type="button" className="fs-help" aria-label="Help and guide" title="Help and guide: what the map, the Parcels List and the Reports show, how the filters and search work, and where the data comes from" onClick={onHelp}>
            ?
          </button>
        )}
        <div className="fs-chips" aria-label="Filters that are on">
          {chips.length === 0 && <span className="fs-none">No filters on</span>}
          {chips.map((c) => (
            <button key={c.label} type="button" className="af-chip" onClick={c.clear} title={`Remove this filter: ${c.label}`}>
              {c.label} <span aria-hidden="true">&#10005;</span>
            </button>
          ))}
        </div>
        {children}
        <button type="button" className="fs-copy" onClick={copy} title="Copy a link to this view (the tab, the report and its sort, and the class, acreage, value and search filters) to send to someone">
          {copied === "yes" ? "Link copied" : copied === "no" ? "Copy it from the address bar" : "Copy link"}
        </button>
        {chips.length > 0 && (
          <button type="button" className="af-clear" onClick={onClearAll} title="Turn every filter off and show all of the county's parcels">
            Clear all
          </button>
        )}
      </form>
    </div>
  );
}
