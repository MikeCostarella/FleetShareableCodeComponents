import { useEffect, useState } from "react";
import { FOOD_ACCESS_LEGEND } from "../data/foodAccessData";
import { useIsMobile } from "../hooks/useIsMobile";
import styles from "./LifeExpectancyControls.module.css";

interface FoodAccessControlsProps {
  visible: boolean;
}

/** USDA food-desert legend (bottom-right), shown only when the overlay is on.
 *  Categorical (food desert / not), so no measure picker — just the two-row
 *  key plus a source/vintage note. The on/off toggle lives in the Map Layers
 *  drawer. Reuses the LifeExpectancyControls stylesheet to match the other
 *  overlay legends. Collapses on mobile. */
export function FoodAccessControls({ visible }: FoodAccessControlsProps) {
  const isMobile = useIsMobile();
  const [legendOpen, setLegendOpen] = useState(!isMobile);

  useEffect(() => {
    setLegendOpen(!isMobile);
  }, [isMobile]);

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
            <span className={styles.legendTitle}>Food access</span>
            <span className={styles.chev}>▾</span>
          </button>
          {legendOpen && (
            <div className={styles.legendBody}>
              {FOOD_ACCESS_LEGEND.map((row) => (
                <div key={row.label} className={styles.row}>
                  <span
                    className={styles.swatch}
                    style={{ background: row.color }}
                  />
                  {row.label}
                </div>
              ))}
              <div className={styles.note}>
                USDA Food Access Research Atlas, 2019, on 2010 tract lines. A
                tract redrawn since shows the flag of the 2010 tract that covers
                most of it; where none does, it isn&rsquo;t shown.
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
