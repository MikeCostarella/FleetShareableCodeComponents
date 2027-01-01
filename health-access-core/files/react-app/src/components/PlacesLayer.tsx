// src/components/PlacesLayer.tsx
//
// CDC PLACES health-measure choropleth. One tract layer, one visible measure at
// a time (selected in MapLayersControl). Mirrors the life-expectancy layer:
// uses the `useMap` escape hatch, draws into its own pane below the markers,
// and joins data to tract polygons by 11-digit GEOID.
//
// Unlike the LE layer (runtime TIGERweb fetch), data here is a committed
// build-time snapshot, so there's no GIS-server dependency at runtime.

import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import {
  PLACES_DATA_URL,
  placesColor,
  placesLookup,
  type PlacesFC,
  type PlacesMeasureId,
  type PlacesProps,
} from "../data/placesData";

interface PlacesLayerProps {
  visible: boolean;
  measure: PlacesMeasureId;
}

// Pane z-index: below LE (342) would hide it when both on, so give PLACES its
// own slot. Order under markers(600): poverty(340) < placesFill(341) <
// le(342) < townships(350) < munis(360). Only one of LE/PLACES is typically on
// at once, but the explicit ordering avoids surprises.
const PANE = "placesFill";
const PANE_Z = 341;

export default function PlacesLayer({ visible, measure }: PlacesLayerProps) {
  const map = useMap();
  const dataRef = useRef<PlacesFC | null>(null);
  const layerRef = useRef<L.GeoJSON | null>(null);
  const measureRef = useRef<PlacesMeasureId>(measure);
  measureRef.current = measure;

  // One-time: create pane + fetch the static snapshot, then paint.
  useEffect(() => {
    let cancelled = false;

    if (!map.getPane(PANE)) {
      const pane = map.createPane(PANE);
      pane.style.zIndex = String(PANE_Z);
      pane.style.pointerEvents = "none"; // tooltips handled per-feature below
    }

    async function load() {
      if (dataRef.current) {
        paint();
        return;
      }
      try {
        const res = await fetch(PLACES_DATA_URL);
        // Static asset: a real 404 won't be JSON, so guard the parse.
        const fc = (await res.json()) as PlacesFC;
        if (cancelled) return;
        if (!fc || !Array.isArray(fc.features)) return; // nice-to-have overlay
        dataRef.current = fc;
        paint();
      } catch {
        // Overlay is non-critical; fail silent like the other choropleths.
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

    const measureNow = measureRef.current;

    const layer = L.geoJSON(fc, {
      pane: PANE,
      style: (feat) => {
        const props = feat?.properties as PlacesProps;
        const v = placesLookup(props, measureNow);
        return {
          fillColor: placesColor(v),
          fillOpacity: 0.65,
          weight: 0,
          interactive: false,
        };
      },
    });

    layer.addTo(map);
    layerRef.current = layer;
    // Apply current visibility immediately after (re)building.
    const pane = map.getPane(PANE);
    if (pane) pane.style.display = visible ? "" : "none";
  }

  // Repaint when the selected measure changes (restyle in place would also work,
  // but repaint keeps tooltip text in sync simply).
  useEffect(() => {
    if (dataRef.current) paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure]);

  // Toggle visibility via the pane, same trick as poverty/LE layers.
  useEffect(() => {
    const pane = map.getPane(PANE);
    if (pane) pane.style.display = visible ? "" : "none";
  }, [map, visible]);

  // Cleanup on unmount.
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
