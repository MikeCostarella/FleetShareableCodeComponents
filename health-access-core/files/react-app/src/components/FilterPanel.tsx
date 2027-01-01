import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { ResourceServices } from "../types/resource";
import { SERVICE_FILTERS } from "../data/filters";
import type { FilterState } from "../state/filterReducer";
import styles from "./FilterPanel.module.css";

interface FilterPanelProps {
  open: boolean;
  onClose: () => void;
  filters: FilterState;
  cities: string[];
  cityCounts: Map<string, number>;
  specialties: string[];
  onToggleService: (s: keyof ResourceServices) => void;
  onToggleCity: (c: string) => void;
  onToggleSpecialty: (s: string) => void;
  onClear: () => void;
}

/** Collapsible section with a header row, a "selected" count badge, and a
 *  chevron that rotates when open. Mirrors the Hydrants filter drawer look. */
function Group({
  title,
  badge,
  defaultOpen = true,
  children,
}: {
  title: string;
  badge?: number;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={styles.group}>
      <button
        type="button"
        className={styles.groupHead}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span
          className={`${styles.chevron} ${open ? styles.chevronOpen : ""}`}
          aria-hidden="true"
        >
          ▸
        </span>
        <span className={styles.groupTitle}>{title}</span>
        {badge ? <span className={styles.badge}>{badge}</span> : null}
      </button>
      {open && <div className={styles.groupBody}>{children}</div>}
    </div>
  );
}

/**
 * Right-side filter drawer. Slides in from the right edge over the map, styled
 * after the Hydrants app: a white panel with a titled header, collapsible
 * groups (Services / Jurisdiction / Specialty) each showing a count badge of active
 * selections, clean checkbox rows, and a clear-all action pinned at the
 * bottom.
 *
 * Non-modal: there is no backdrop, so the map (zoom, pan, markers) and the
 * other floating controls stay fully interactive while filtering. Close via
 * the × button or the Escape key. All filtering behaviour is unchanged.
 */
export function FilterPanel({
  open,
  onClose,
  filters,
  cities,
  cityCounts,
  specialties,
  onToggleService,
  onToggleCity,
  onToggleSpecialty,
  onClear,
}: FilterPanelProps) {
  const [specSearch, setSpecSearch] = useState("");

  // With no backdrop to click away on, Escape is the keyboard path out.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const visibleSpecialties = specSearch
    ? specialties.filter((s) =>
        s.toLowerCase().includes(specSearch.toLowerCase()),
      )
    : specialties;

  return (
    <aside
      className={`${styles.panel} ${open ? styles.open : ""}`}
      role="region"
      aria-label="Filters"
      aria-hidden={!open}
    >
      <div className={styles.head}>
        <h2 className={styles.panelTitle}>Filters</h2>
        <button
          className={styles.close}
          onClick={onClose}
          aria-label="Close filters"
        >
          &times;
        </button>
      </div>

      <div className={styles.body}>
        <Group title="Services Offered" badge={filters.services.size}>
          <div className={styles.options}>
            {SERVICE_FILTERS.map(({ key, label }) => (
              <label key={key} className={styles.option}>
                <input
                  type="checkbox"
                  checked={filters.services.has(key)}
                  onChange={() => onToggleService(key)}
                />
                <span className={styles.optionLabel}>{label}</span>
              </label>
            ))}
          </div>
        </Group>

        <Group title="Jurisdiction" badge={filters.cities.size}>
          <div className={`${styles.options} ${styles.scrollList}`}>
            {cities.map((c) => {
              const count = cityCounts.get(c) ?? 0;
              return (
                <label
                  key={c}
                  className={`${styles.option} ${styles.cityOption} ${
                    count === 0 ? styles.empty : ""
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={filters.cities.has(c)}
                    onChange={() => onToggleCity(c)}
                  />
                  <span className={styles.cityName}>{c}</span>
                  <span className={styles.cityCount}>{count}</span>
                </label>
              );
            })}
          </div>
        </Group>

        <Group title="Specialty" badge={filters.specialties.size}>
          <input
            className={styles.specSearch}
            type="search"
            value={specSearch}
            onChange={(e) => setSpecSearch(e.target.value)}
            placeholder="Filter specialties…"
            aria-label="Filter specialty list"
          />
          <div className={`${styles.options} ${styles.scrollList}`}>
            {visibleSpecialties.map((s) => (
              <label key={s} className={styles.option}>
                <input
                  type="checkbox"
                  checked={filters.specialties.has(s)}
                  onChange={() => onToggleSpecialty(s)}
                />
                <span className={styles.optionLabel}>{s}</span>
              </label>
            ))}
          </div>
        </Group>
      </div>

      <div className={styles.footer}>
        <button className={styles.clear} onClick={onClear}>
          Clear all filters
        </button>
      </div>
    </aside>
  );
}
