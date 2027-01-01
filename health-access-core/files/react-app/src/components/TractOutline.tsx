// src/components/TractOutline.tsx
//
// Outlines one census tract on the map and brings it into view: where a row
// click in the tract reports (Reports tab) lands, and what a link with
// ?tract=<GEOID> opens. The outline stays while the map is panned and zoomed;
// the "Tract ..." chip over the map (App.tsx) takes it off.
//
// The same file in every Health Access app. Nothing in it names a county.

import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import { loadTracts } from "../data/tractHealth";

interface TractOutlineProps {
  /** 11-digit GEOID of the tract to outline, or null for none. */
  geoid: string | null;
  /** False while another tab is showing (the map stays mounted but hidden). */
  visible: boolean;
}

// Above the overlay fills and the hover surface, below the provider pins.
const PANE = "tractOutline";
const PANE_Z = 595;

export function TractOutline({ geoid, visible }: TractOutlineProps) {
  const map = useMap();
  const layerRef = useRef<L.FeatureGroup | null>(null);
  // The tract the map was last moved to, so coming back to the Map tab does
  // not snap the view back after the user has panned away.
  const fittedRef = useRef<string | null>(null);
  const visibleRef = useRef(visible);
  visibleRef.current = visible;

  const fit = () => {
    const layer = layerRef.current;
    if (!layer || !geoid || fittedRef.current === geoid) return;
    fittedRef.current = geoid;
    // A beat for the map's box to be on screen again, then re-measure it.
    window.setTimeout(() => {
      if (layerRef.current !== layer) return;
      map.invalidateSize({ animate: false });
      map.fitBounds(layer.getBounds(), { padding: [48, 48], maxZoom: 14 });
    }, 200);
  };

  useEffect(() => {
    if (!geoid) {
      fittedRef.current = null;
      return;
    }
    let cancelled = false;
    if (!map.getPane(PANE)) {
      const pane = map.createPane(PANE);
      pane.style.zIndex = String(PANE_Z);
      pane.style.pointerEvents = "none";
    }
    loadTracts()
      .then((tracts) => {
        const t = tracts.find((x) => x.geoid === geoid);
        if (cancelled || !t) return;
        const feature = {
          type: "Feature",
          properties: {},
          geometry: t.geometry,
        } as GeoJSON.Feature;
        const line = (style: L.PathOptions) =>
          L.geoJSON(feature, { pane: PANE, interactive: false, style });
        // A heavy near-black line on a white edge: unlike the navy city and
        // village boundary lines, and clear of every overlay colour.
        const layer = L.featureGroup([
          line({ color: "#ffffff", weight: 9, opacity: 0.95, fill: false }),
          line({ color: "#111111", weight: 4, opacity: 1, fill: false }),
        ]);
        layer.addTo(map);
        layerRef.current = layer;
        if (visibleRef.current) fit();
      })
      .catch(() => {
        /* the outline is a pointer, not data: without it the map still opens */
      });
    return () => {
      cancelled = true;
      if (layerRef.current) {
        layerRef.current.remove();
        layerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoid, map]);

  // Opened from the Reports tab: the map was hidden when the tract was set.
  useEffect(() => {
    if (visible) fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, geoid]);

  return null;
}
