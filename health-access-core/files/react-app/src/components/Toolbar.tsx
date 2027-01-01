import { useRef } from "react";
import styles from "./Toolbar.module.css";

interface ToolbarProps {
  search: string;
  onSearch: (value: string) => void;
  /** Toggles the facility-key legend (the rail/drawer). */
  onToggleLegend: () => void;
  /** Opens or closes the Filters drawer. */
  onToggleFilters: () => void;
  filtersOpen: boolean;
  /** Filters that are on (services, places, specialties), for the badge. */
  filterCount: number;
  /** Copies a link to exactly this view (view, search, filters, layers). */
  onCopyLink: () => void;
  /** Result of the last copy: "yes", "no" (clipboard blocked), or null. */
  linkCopied: "yes" | "no" | null;
}

/**
 * Toolbar row: the legend (facility-key) hamburger plus the search box.
 * View switching, Filters, and Map Layers now live in the header MainMenu,
 * so the previous Filters button has been removed from here. This hamburger
 * is specifically the facility-key toggle, distinct from the header's main
 * menu hamburger.
 */
export function Toolbar({
  search,
  onSearch,
  onToggleLegend,
  onToggleFilters,
  filtersOpen,
  filterCount,
  onCopyLink,
  linkCopied,
}: ToolbarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClear = () => {
    onSearch("");
    inputRef.current?.focus();
  };

  return (
    <div className={styles.bar}>
      <button
        className={styles.hamburger}
        onClick={onToggleLegend}
        aria-label="Toggle facility key"
        title="Facility key"
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            d="M3 6h18M3 12h18M3 18h18"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>

      <div className={styles.searchWrap}>
        <svg
          className={styles.searchIcon}
          viewBox="0 0 24 24"
          width="18"
          height="18"
          aria-hidden="true"
        >
          <circle
            cx="11"
            cy="11"
            r="7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path
            d="m20 20-3.5-3.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        <input
          ref={inputRef}
          className={styles.search}
          type="search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search by name, city, or specialty…"
          aria-label="Search resources"
        />
        {search && (
          <button
            type="button"
            className={styles.clear}
            onClick={handleClear}
            aria-label="Clear search"
            title="Clear search"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path
                d="M6 6l12 12M18 6L6 18"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
      </div>

      {/* Filters: the same drawer as Menu > Filters, one press away. On a
          phone it is the funnel icon with its count. */}
      <button
        type="button"
        className={styles.filterToggle}
        onClick={onToggleFilters}
        aria-expanded={filtersOpen}
        aria-label={filterCount > 0 ? `Filters, ${filterCount} on` : "Filters"}
        title="Narrow the providers by services offered, city or township, and specialty"
      >
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path
            d="M3 5h18l-7 8v6l-4-2v-4L3 5Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
        <span className={styles.filterLabel}>Filters</span>
        {filterCount > 0 && <span className={styles.badge}>{filterCount}</span>}
      </button>

      {/* Fleet standard copy-link-query: the link has no "#" in it and
          carries the view, search, filters and map layers. On a phone the
          words are dropped and the link icon stands alone. */}
      <button
        type="button"
        className={styles.copyLink}
        onClick={onCopyLink}
        data-state={linkCopied ?? undefined}
        aria-label="Copy link to this view"
        title="Copy a link to exactly this view (map or list, search, filters and map layers) to send to someone"
      >
        <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
          <path
            d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className={styles.copyLabel} role="status">
          {linkCopied === "yes"
            ? "Link copied"
            : linkCopied === "no"
              ? "Copy it from the address bar"
              : "Copy link"}
        </span>
      </button>
    </div>
  );
}
