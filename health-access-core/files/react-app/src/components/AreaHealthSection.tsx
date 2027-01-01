import type { Resource } from "../types/resource";
import { useAreaHealth } from "../hooks/useAreaHealth";
import styles from "./AreaHealthSection.module.css";

interface AreaHealthSectionProps {
  resource: Resource;
  /** The dialog's own section / label classes, so this matches its siblings. */
  sectionClass: string;
  labelClass: string;
}

const pct = (v: number | null) => (v == null ? "No data" : `${v.toFixed(1)}%`);

/**
 * "Area health data" in the provider dialog: every map overlay's value for
 * the provider's census tract (CDC PLACES, life expectancy, food access) and
 * jurisdiction (poverty), as text. On the map these exist only as colors, so
 * this is what lets the list view stand in for the map (WCAG 1.1.1 / 1.4.1).
 */
export function AreaHealthSection({ resource, sectionClass, labelClass }: AreaHealthSectionProps) {
  const state = useAreaHealth(resource);
  if (!state) return null;

  return (
    <section className={sectionClass} aria-labelledby="area-health-title">
      <h4 id="area-health-title" className={labelClass} style={{ margin: "0 0 6px" }}>
        Area health data
      </h4>
      {state.status === "loading" && <p className={styles.sub}>Loading area data&hellip;</p>}
      {state.status === "error" && (
        <p className={styles.sub}>Area data could not be loaded.</p>
      )}
      {state.status === "ready" && (
        <>
          <p className={styles.sub}>
            {state.data.tract
              ? `Census tract ${state.data.tract}${
                  state.data.pop != null ? ` · pop ${state.data.pop.toLocaleString()}` : ""
                }`
              : "Outside the county's census tracts"}
          </p>
          <dl className={styles.grid}>
            {state.data.tract &&
              state.data.places.map((m) => (
                <div key={m.id} style={{ display: "contents" }}>
                  <dt>{m.label}</dt>
                  <dd>{pct(m.value)}</dd>
                </div>
              ))}
            {state.data.tract && (
              <>
                <dt>Life expectancy</dt>
                <dd>
                  {state.data.lifeExpectancy != null
                    ? `${state.data.lifeExpectancy.toFixed(1)} yrs`
                    : "No data"}
                </dd>
                <dt>Food access</dt>
                <dd>
                  {state.data.foodDesert == null
                    ? "No data"
                    : state.data.foodDesert
                      ? "Food desert"
                      : "Not a food desert"}
                </dd>
              </>
            )}
            <dt>
              Poverty rate{state.data.povertyArea ? `, ${state.data.povertyArea}` : ""}
            </dt>
            <dd>
              {state.data.povertyRate != null
                ? `${(state.data.povertyRate * 100).toFixed(1)}%`
                : "No data"}
            </dd>
          </dl>
          <p className={styles.note}>
            Sources: CDC PLACES; CDC/NCHS USALEEP (2010–2015); USDA Food Access
            Research Atlas; ACS 5-year estimates. Same data as the map overlays.
          </p>
        </>
      )}
    </section>
  );
}
