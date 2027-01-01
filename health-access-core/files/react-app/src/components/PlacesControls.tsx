import { useEffect, useState } from "react";
import {
  PLACES_LEGEND,
  PLACES_MEASURES,
  type PlacesMeasureId,
} from "../data/placesData";
import { useIsMobile } from "../hooks/useIsMobile";
import styles from "./LifeExpectancyControls.module.css";

interface PlacesControlsProps {
  visible: boolean;
  measure: PlacesMeasureId;
  onMeasureChange: (m: PlacesMeasureId) => void;
}

/** CDC PLACES legend + measure picker (bottom-right), shown only when the
 *  overlay is on. The on/off toggle lives in the Map Layers drawer
 *  (LayersPanel); the measure dropdown lives here because it's only relevant
 *  while the layer is visible. Reuses the LifeExpectancyControls stylesheet so
 *  the card matches the other overlay legends. Starts collapsed on mobile and
 *  auto-collapses when the viewport crosses into mobile width. */
export function PlacesControls({
  visible,
  measure,
  onMeasureChange,
}: PlacesControlsProps) {
  const isMobile = useIsMobile();
  const [legendOpen, setLegendOpen] = useState(!isMobile);

  useEffect(() => {
    setLegendOpen(!isMobile);
  }, [isMobile]);

  const measureLabel =
    PLACES_MEASURES.find((m) => m.id === measure)?.label ?? "Health measure";

  return (
    <>
      {visible && (
        <div
          className={`${styles.legend} ${legendOpen ? "" : styles.collapsed}`}
        >
          <button
            className={styles.legendHeader}
            aria-expanded={legendOpen}
            onClick={() => setLegendOpen((v) => !v)}
          >
            <span className={styles.legendTitle}>{measureLabel}</span>
            <span className={styles.chev}>▾</span>
          </button>
          {legendOpen && (
            <div className={styles.legendBody}>
              <select
                value={measure}
                onChange={(e) =>
                  onMeasureChange(e.target.value as PlacesMeasureId)
                }
                aria-label="Select health measure"
                style={{ width: "100%", marginBottom: 8 }}
              >
                <optgroup label="Access">
                  {PLACES_MEASURES.filter((m) => m.group === "access").map(
                    (m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ),
                  )}
                </optgroup>
                <optgroup label="Chronic conditions">
                  {PLACES_MEASURES.filter((m) => m.group === "chronic").map(
                    (m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ),
                  )}
                </optgroup>
              </select>
              {PLACES_LEGEND.map((row) => (
                <div key={row.label} className={styles.row}>
                  <span
                    className={styles.swatch}
                    style={{ background: row.color }}
                  />
                  {row.label}
                </div>
              ))}
              <div className={styles.note}>
                CDC PLACES, crude prevalence, by census tract.
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
