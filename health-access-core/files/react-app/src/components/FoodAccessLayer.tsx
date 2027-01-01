// src/components/FoodAccessLayer.tsx
//
// USDA food-desert choropleth (categorical). One tract layer: food-desert
// tracts filled orange, others faint. Mirrors PlacesLayer's structure (useMap
// escape hatch, own pane below markers, static-snapshot data joined by GEOID),
// but with a two-state categorical fill instead of a measure ramp.

import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import {
  FOOD_ACCESS_DATA_URL,
  foodAccessColor,
  foodAccessOpacity,
  type FoodAccessFC,
  type FoodAccessProps,
} from "../data/foodAccessData";

interface FoodAccessLayerProps {
  visible: boolean;
}

// Pane z-index: sits with the other area fills, below markers (600). Order:
// poverty(340) < placesFill(341) < le(342) < foodAccess(343) < townships(350).
const PANE = "foodAccessFill";
const PANE_Z = 343;

export default function FoodAccessLayer({ visible }: FoodAccessLayerProps) {
  const map = useMap();
  const dataRef = useRef<FoodAccessFC | null>(null);
  const layerRef = useRef<L.GeoJSON | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (!map.getPane(PANE)) {
      const pane = map.createPane(PANE);
      pane.style.zIndex = String(PANE_Z);
      pane.style.pointerEvents = "none";
    }

    async function load() {
      if (dataRef.current) {
        paint();
        return;
      }
      try {
        const res = await fetch(FOOD_ACCESS_DATA_URL);
        const fc = (await res.json()) as FoodAccessFC;
        if (cancelled) return;
        if (!fc || !Array.isArray(fc.features)) return;
        dataRef.current = fc;
        paint();
      } catch {
        // Non-critical overlay; fail silent like the other choropleths.
      }
    }

    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  function paint() {
    const fc = dataRef.current;
    if (!fc) return;

    if (layerRef.current) {
      layerRef.current.remove();
      layerRef.current = null;
    }

    const layer = L.geoJSON(fc, {
      pane: PANE,
      style: (feat) => {
        const props = feat?.properties as FoodAccessProps;
        return {
          fillColor: foodAccessColor(props.foodDesert),
          fillOpacity: foodAccessOpacity(props.foodDesert),
          weight: props.foodDesert === 1 ? 0.5 : 0,
          color: "#a63603",
          interactive: false,
        };
      },
    });

    layer.addTo(map);
    layerRef.current = layer;
    const pane = map.getPane(PANE);
    if (pane) pane.style.display = visible ? "" : "none";
  }

  useEffect(() => {
    const pane = map.getPane(PANE);
    if (pane) pane.style.display = visible ? "" : "none";
  }, [map, visible]);

  useEffect(() => {
    return () => {
      if (layerRef.current) {
        layerRef.current.remove();
        layerRef.current = null;
      }
    };
  }, []);

  return null;
}
