import { useEffect, useRef, useState } from "react";
import styles from "./MainMenu.module.css";

/** Which top-level view is showing: the map or the table/list. */
export type ViewMode = "map" | "list" | "reports";

interface MainMenuProps {
  view: ViewMode;
  onViewChange: (v: ViewMode) => void;
  onOpenFilters: () => void;
  onOpenLayers: () => void;
  onOpenHelp: () => void;
  /** Number of active data filters, shown as a badge on the Filters item. */
  activeFilterCount: number;
  /** Download the currently-shown (filtered) resources as CSV. */
  onExportCsv: () => void;
  /** Turn the visitor's location on or off ("You are here", distances). */
  onToggleLocate: () => void;
  located: boolean;
  /** How many resources the export will include (shown next to Export). */
  exportCount: number;
}

/**
 * Hamburger main menu, ported from the Hydrants app's MainMenu pattern.
 * Two grouped sections:
 *   VIEW  — Map / List (the active one is highlighted)
 *   TOOLS — Filters… (opens the Filters drawer)
 *           Map Layers… (opens the Layers drawer; map view only, since
 *           overlays don't apply to the list)
 * Click-outside and Escape close the menu. Each action also closes the menu
 * so the drawer it opened isn't hidden behind it.
 */
export function MainMenu({
  view,
  onViewChange,
  onOpenFilters,
  onOpenLayers,
  onOpenHelp,
  activeFilterCount,
  onExportCsv,
  onToggleLocate,
  located,
  exportCount,
}: MainMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pickView = (v: ViewMode) => {
    onViewChange(v);
    setOpen(false);
  };

  const openFilters = () => {
    onOpenFilters();
    setOpen(false);
  };

  const openLayers = () => {
    onOpenLayers();
    setOpen(false);
  };

  const openHelp = () => {
    onOpenHelp();
    setOpen(false);
  };

  const exportCsv = () => {
    onExportCsv();
    setOpen(false);
  };

  return (
    <div className={styles.mainmenu} ref={ref}>
      <button
        className={styles.btn}
        onClick={() => setOpen((o) => !o)}
        aria-label="Main menu"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <span className={styles.bars} aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </button>

      {open && (
        <div className={styles.panel} role="menu">
          {/* Statehouse Home is always the first menu item (FleetStandards: statehouse-home). */}
          <a
            className={styles.item}
            role="menuitem"
            href="https://mikecostarella.github.io/StatehouseHome/"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            <span>Statehouse Home</span>
            <span className={styles.hint} aria-hidden="true">&#8599;</span>
          </a>
          <div className={styles.section}>View</div>
          <button
            className={`${styles.item} ${view === "map" ? styles.active : ""}`}
            role="menuitemradio"
            aria-checked={view === "map"}
            onClick={() => pickView("map")}
          >
            Map
          </button>
          <button
            className={`${styles.item} ${view === "list" ? styles.active : ""}`}
            role="menuitemradio"
            aria-checked={view === "list"}
            onClick={() => pickView("list")}
          >
            Provider List
          </button>
          <button
            className={`${styles.item} ${view === "reports" ? styles.active : ""}`}
            role="menuitemradio"
            aria-checked={view === "reports"}
            onClick={() => pickView("reports")}
          >
            Reports
          </button>

          <div className={styles.divider} />

          <div className={styles.section}>Tools</div>
          <button className={styles.item} role="menuitem" onClick={openFilters}>
            <span>Filters&hellip;</span>
            {activeFilterCount > 0 && (
              <span className={styles.badge}>{activeFilterCount}</span>
            )}
          </button>
          {view === "map" && (
            <button
              className={styles.item}
              role="menuitem"
              onClick={openLayers}
            >
              Map Layers&hellip;
            </button>
          )}
          <button
            className={styles.item}
            role="menuitem"
            onClick={() => {
              onToggleLocate();
              setOpen(false);
            }}
          >
            {located ? "Hide my location" : "Locate me"}
          </button>
          <button
            className={styles.item}
            role="menuitem"
            onClick={exportCsv}
            disabled={exportCount === 0}
          >
            <span>Export CSV</span>
            <span className={styles.hint}>{exportCount}</span>
          </button>

          <div className={styles.divider} />

          <button className={styles.item} role="menuitem" onClick={openHelp}>
            Help
          </button>
          <div className={styles.section}>Links</div>
          <a
            className={styles.item}
            role="menuitem"
            href="https://mikecostarella.github.io/OhioCounties/#/county/{{SLUG}}"
            target="_blank"
            rel="noopener noreferrer"
            title="{{COUNTY}} County on the Ohio Counties hub: the county's other apps"
            onClick={() => setOpen(false)}
          >
            <span>Ohio Counties: {{COUNTY}}</span>
            <span className={styles.hint} aria-hidden="true">&#8599;</span>
          </a>
          <a
            className={styles.item}
            role="menuitem"
            href="https://mikecostarella.github.io/MyWebSite/"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            <span>MyWebSite</span>
            <span className={styles.hint} aria-hidden="true">&#8599;</span>
          </a>
          <a
            className={styles.item}
            role="menuitem"
            href="https://github.com/MikeCostarella/{{REPO}}"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            <span>GitHub Repository</span>
            <span className={styles.hint} aria-hidden="true">&#8599;</span>
          </a>
          <a
            className={styles.item}
            role="menuitem"
            href="https://github.com/MikeCostarella/{{REPO}}/actions"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            <span>GitHub Actions</span>
            <span className={styles.hint} aria-hidden="true">&#8599;</span>
          </a>
        </div>
      )}
    </div>
  );
}
