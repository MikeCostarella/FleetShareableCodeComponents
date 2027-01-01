// src/hooks/useTractData.ts
//
// The tract table (data/tractHealth) for a component, with the place names
// arriving a moment later when the county boundary service answers.

import { useEffect, useState } from "react";
import { loadTractPlaces, loadTracts, type Tract } from "../data/tractHealth";

export interface TractData {
  status: "loading" | "error" | "ready";
  tracts: Tract[];
  /** geoid -> "Girard (City)"; empty until (or unless) the names arrive. */
  places: Map<string, string>;
}

const NO_PLACES = new Map<string, string>();

export function useTractData(): TractData {
  const [state, setState] = useState<TractData>({
    status: "loading",
    tracts: [],
    places: NO_PLACES,
  });

  useEffect(() => {
    let cancelled = false;
    loadTracts()
      .then((tracts) => {
        if (cancelled) return;
        setState((s) => ({ ...s, status: "ready", tracts }));
        return loadTractPlaces().then((places) => {
          if (!cancelled && places.size) setState((s) => ({ ...s, places }));
        });
      })
      .catch(() => {
        if (!cancelled) setState((s) => ({ ...s, status: "error" }));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
