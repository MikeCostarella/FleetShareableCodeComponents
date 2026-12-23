import type { AppView } from "../data/viewLink";
import "./views.css";

/**
 * The tab bar under the stats line: Map / Parcels List / Reports (fleet standard, parcels-core
 * 1.13.0). The app owns which tab is showing and keeps it in the address (data/viewLink.ts);
 * this only draws the bar.
 */
const TABS: { id: AppView; label: string; hint: string }[] = [
  { id: "map", label: "Map", hint: "The parcels on a map. Zoom in to see the parcel outlines; click one for its details." },
  { id: "list", label: "Parcels List", hint: "The same parcels as a table you can sort. Click a row for the parcel's details." },
  { id: "reports", label: "Reports", hint: "Totals by jurisdiction, class and land-use code, and rankings of the highest-value and largest parcels." },
];

export default function ViewTabs({ view, onView }: { view: AppView; onView: (v: AppView) => void }) {
  return (
    <nav className="tabs" role="tablist" aria-label="Views">
      {TABS.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={view === t.id} className={view === t.id ? "active" : undefined} title={t.hint} onClick={() => onView(t.id)}>
          {t.label}
        </button>
      ))}
    </nav>
  );
}
