// src/hooks/useAreaHealth.ts
//
// The map's overlay data, for one provider, as text. The CDC PLACES, life
// expectancy, food access and poverty overlays are only colors on the map;
// the detail dialog shows the same values for the provider's census tract and
// jurisdiction, so the list view carries everything the map does (the WCAG
// "conforming alternate version" the fleet's ADA plan relies on).
//
// Tract: point-in-polygon of the provider against the same 2020-vintage tract
// polygons the overlays draw (public/data/placesData.json). Poverty is
// jurisdiction-based, from the provider's assigned jurisdiction. The tract
// table itself is data/tractHealth.ts, shared with the Reports tab.

import { useEffect, useState } from "react";
import type { Resource } from "../types/resource";
import { PLACES_MEASURES } from "../data/placesData";
import { loadTracts, povertyForPlace, tractAt } from "../data/tractHealth";

export interface AreaHealth {
  /** 11-digit GEOID, or null when the point is in no tract polygon. */
  geoid: string | null;
  /** "9309.00" style label. */
  tract: string | null;
  pop: number | null;
  places: { id: string; label: string; value: number | null }[];
  lifeExpectancy: number | null;
  /** true = food desert, false = not, null = no data. */
  foodDesert: boolean | null;
  povertyRate: number | null;
  povertyArea: string | null;
}

type LoadState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; data: AreaHealth };

export function useAreaHealth(resource: Resource | null): LoadState | null {
  const [state, setState] = useState<LoadState | null>(null);

  useEffect(() => {
    if (!resource) {
      setState(null);
      return;
    }
    let cancelled = false;
    setState({ status: "loading" });
    loadTracts()
      .then((tracts) => {
        if (cancelled) return;
        const t = tractAt(tracts, resource.lng, resource.lat);
        const pov = povertyForPlace(resource.jurisdiction);
        setState({
          status: "ready",
          data: {
            geoid: t?.geoid ?? null,
            tract: t?.label ?? null,
            pop: t?.pop ?? null,
            places: PLACES_MEASURES.map((m) => ({
              id: m.id,
              label: m.label,
              value: t?.measures[m.id] ?? null,
            })),
            lifeExpectancy: t?.le ?? null,
            foodDesert: t?.foodDesert ?? null,
            povertyRate: pov?.rate ?? null,
            povertyArea: pov?.label ?? null,
          },
        });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [resource]);

  return state;
}
