import type { FacilityType } from "../types/resource";
import { FACILITY_TYPES_IN_ORDER, metaFor } from "../data/facilityTypes";
import styles from "./Legend.module.css";

interface LegendProps {
  enabledTypes: Set<FacilityType>;
  countsByType: Map<FacilityType, number>;
  onToggleType: (t: FacilityType) => void;
  /** Back to showing every type (nothing picked). */
  onShowAll: () => void;
  /** Mobile drawer: whether visible, and a close handler. */
  open: boolean;
  onClose: () => void;
  /** Desktop rail-collapse: whether collapsed to the icon rail, and a toggle. */
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

export function Legend({
  enabledTypes,
  countsByType,
  onToggleType,
  onShowAll,
  open,
  onClose,
  collapsed,
  onToggleCollapsed,
}: LegendProps) {
  // The key is a picker. Nothing picked (every type on) shows everything;
  // once a type is picked, only the picked types show and the rest dim.
  const picking = FACILITY_TYPES_IN_ORDER.some((t) => !enabledTypes.has(t));
  const picked = FACILITY_TYPES_IN_ORDER.filter(
    (t) => countsByType.has(t) && enabledTypes.has(t),
  ).length;

  return (
    <aside
      className={`${styles.legend} ${open ? styles.open : ""} ${
        collapsed ? styles.collapsed : ""
      }`}
      aria-label="Facility type filter"
    >
      <button
        className={styles.closeBtn}
        onClick={onClose}
        aria-label="Close facility key"
      >
        &times;
      </button>

      {/* Desktop-only collapse/expand toggle. Hidden on mobile (the drawer
          uses the hamburger + closeBtn instead). */}
      <button
        className={styles.collapseBtn}
        onClick={onToggleCollapsed}
        aria-label={collapsed ? "Expand facility key" : "Collapse facility key"}
        aria-expanded={!collapsed}
        title={collapsed ? "Expand facility key" : "Collapse facility key"}
      >
        <span className={styles.collapseChevron} aria-hidden="true">
          {collapsed ? "\u00BB" : "\u00AB"}
        </span>
      </button>

      <div className={styles.inner}>
        <h2 className={styles.title}>Facility Key</h2>
        <p className={styles.sub}>
          {picking
            ? `Showing ${picked} ${picked === 1 ? "type" : "types"}: click to add or remove`
            : "Showing all: click a type to show only it"}
        </p>

        <ul className={styles.list}>
          {FACILITY_TYPES_IN_ORDER.filter((t) => countsByType.has(t)).map(
            (type) => {
              const meta = metaFor(type);
              const on = enabledTypes.has(type);
              const label = meta.short ?? type;
              const count = countsByType.get(type);
              const hint = !picking
                ? `Click to show only ${label} on the Map, List and Reports`
                : on
                  ? `${label} is showing. Click to stop showing it`
                  : `Click to show ${label} as well`;
              return (
                <li key={type}>
                  <button
                    className={styles.item}
                    aria-pressed={picking && on}
                    data-dim={picking && !on ? "true" : undefined}
                    onClick={() => onToggleType(type)}
                    // Hover text: what the type means, in plain words, then
                    // what a click does. When collapsed, the label/count are
                    // visually hidden, so the tooltip names them too.
                    title={
                      collapsed
                        ? `${label} (${count}). ${meta.about} ${hint}.`
                        : `${meta.about} ${hint}.`
                    }
                  >
                    <span
                      className={styles.marker}
                      style={{ background: meta.color }}
                      dangerouslySetInnerHTML={{ __html: meta.icon }}
                    />
                    <span className={styles.label}>{label}</span>
                    <span className={styles.count}>{count}</span>
                  </button>
                </li>
              );
            },
          )}
        </ul>

        <div className={styles.actions}>
          <button
            className={styles.actionBtn}
            onClick={onShowAll}
            disabled={!picking}
            title={
              picking
                ? "Stop picking types and show every facility type again"
                : "Every facility type is already showing"
            }
          >
            Show all types
          </button>
        </div>
      </div>
    </aside>
  );
}
