import styles from "./LayersPanel.module.css";
import BaseMapPicker from "../vendor/basemaps/BaseMapPicker";
import type { BaseMapId } from "../vendor/basemaps/basemaps";

interface LayersPanelProps {
  /** Expanded (true) or collapsed to its header (false). */
  open: boolean;
  onToggle: () => void;
  /** Base map choice and its setter (useBaseMap in App). */
  baseMap: BaseMapId;
  onBaseMapChange: (id: BaseMapId) => void;
  leVisible: boolean;
  povertyVisible: boolean;
  onToggleLe: () => void;
  onTogglePoverty: () => void;
  placesVisible: boolean;
  onTogglePlaces: () => void;
  foodVisible: boolean;
  onToggleFood: () => void;
}

/**
 * Map Layers panel: the fleet's floating map panel, always on the map at the
 * top right, collapsed to its header until the chevron is pressed. Holds the
 * base map choice and the four overlay toggles, so a layer is one click away
 * (it used to be reachable only through the main menu, and closed with an X).
 * The menu's "Map Layers…" item still exists and opens this same panel. The
 * header says how many overlays are on, so a shaded map is never a mystery
 * while the panel is collapsed. Same header-and-chevron pattern as the
 * overlay legends at the bottom right.
 */
export function LayersPanel({
  open,
  onToggle,
  baseMap,
  onBaseMapChange,
  leVisible,
  povertyVisible,
  onToggleLe,
  onTogglePoverty,
  placesVisible,
  onTogglePlaces,
  foodVisible,
  onToggleFood,
}: LayersPanelProps) {
  const on = [leVisible, povertyVisible, placesVisible, foodVisible].filter(
    Boolean,
  ).length;
  return (
    <div
      className={`${styles.drawer} ${open ? styles.open : styles.collapsed}`}
      role="group"
      aria-label="Map layers"
    >
      <button
        className={styles.head}
        aria-expanded={open}
        onClick={onToggle}
        title={
          open
            ? "Collapse the layers panel"
            : "Map layers: choose the base map and turn overlays on or off" +
              (on ? ` (${on} overlay${on === 1 ? "" : "s"} on)` : "")
        }
      >
        <span className={styles.title}>Layers</span>
        {on > 0 && (
          <span className={styles.count} aria-label={`${on} overlays on`}>
            {on} on
          </span>
        )}
        <span className={styles.chev} aria-hidden="true">
          ▾
        </span>
      </button>

      {open && (
        <div className={styles.body}>
      <BaseMapPicker
        value={baseMap}
        onChange={onBaseMapChange}
        optionClassName={styles.row}
        hints={false}
      />

      <p className={styles.hint}>Overlays drawn on top of the map.</p>

      <label className={styles.row}>
        <input
          type="checkbox"
          checked={leVisible}
          onChange={onToggleLe}
          aria-label="Show life expectancy overlay"
        />
        <span className={`${styles.dot} ${styles.leDot}`} aria-hidden="true" />
        <span>Life expectancy</span>
      </label>

      <label className={styles.row}>
        <input
          type="checkbox"
          checked={povertyVisible}
          onChange={onTogglePoverty}
          aria-label="Show poverty rate overlay"
        />
        <span className={`${styles.dot} ${styles.povDot}`} aria-hidden="true" />
        <span>Poverty rate</span>
      </label>

      <label className={styles.row}>
        <input
          type="checkbox"
          checked={placesVisible}
          onChange={onTogglePlaces}
          aria-label="Show health measures overlay"
        />
        <span
          className={`${styles.dot} ${styles.placesDot}`}
          aria-hidden="true"
        />
        <span>Health measures</span>
      </label>

      <label className={styles.row}>
        <input
          type="checkbox"
          checked={foodVisible}
          onChange={onToggleFood}
          aria-label="Show food access overlay"
        />
        <span
          className={`${styles.dot} ${styles.foodDot}`}
          aria-hidden="true"
        />
        <span>Food access</span>
      </label>
        </div>
      )}
    </div>
  );
}
