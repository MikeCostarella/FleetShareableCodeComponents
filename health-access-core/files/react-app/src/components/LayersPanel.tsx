import styles from "./LayersPanel.module.css";
import BaseMapPicker from "../vendor/basemaps/BaseMapPicker";
import type { BaseMapId } from "../vendor/basemaps/basemaps";

interface LayersPanelProps {
  open: boolean;
  onClose: () => void;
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
 * Map Layers drawer, opened from the main menu's "Map Layers…" item. Holds
 * the choropleth overlay toggles (life expectancy, poverty rate) that used to
 * live in the floating top-right card. Overlays are map-only, so this drawer
 * is only reachable in map view (the menu hides the item in list view) and
 * App closes it on a switch to list. Mirrors the Filters drawer's slide-in
 * presentation for a consistent feel.
 */
export function LayersPanel({
  open,
  onClose,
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
  return (
    <div
      className={`${styles.drawer} ${open ? styles.open : ""}`}
      role="dialog"
      aria-label="Map layers"
      aria-hidden={!open}
    >
      <div className={styles.head}>
        <h3 className={styles.title}>Map Layers</h3>
        <button
          className={styles.close}
          onClick={onClose}
          aria-label="Close map layers"
        >
          &times;
        </button>
      </div>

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
  );
}
