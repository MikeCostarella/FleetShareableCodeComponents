// src/components/TractHoverLayer.tsx
//
// One unified hover for all tract-keyed overlays. Instead of each overlay
// binding its own competing tooltip, this owns a single transparent,
// interactive layer over the tract polygons and — on hover — assembles ONE
// tooltip showing every currently-active tract overlay's value for that tract.
//
// The fill layers (PlacesLayer, FoodAccessLayer, LifeExpectancyLayer) keep
// painting color but no longer bind tooltips; this layer is the only hover
// surface. It sits just below the markers so provider pins still take clicks.
//
// Geometry source: the tract polygons already in placesData.json (2020-vintage,
// 11-digit GEOID). All tract overlays join on that GEOID.

import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import {
  PLACES_DATA_URL,
  PLACES_MEASURES,
  type PlacesFC,
  type PlacesProps,
  type PlacesMeasureId,
} from "../data/placesData";
import { LE_DATA } from "../data/lifeExpectancyData";
import { FOOD_ACCESS_DATA_URL, type FoodAccessFC } from "../data/foodAccessData";
import { locateJurisdiction } from "../utils/locateJurisdiction";
import { tractLabel } from "../data/tractHealth";

interface TractHoverLayerProps {
  /** Which overlays are currently on — drives which rows appear. */
  placesVisible: boolean;
  placesMeasure: PlacesMeasureId;
  leVisible: boolean;
  foodVisible: boolean;
  /** Any tract overlay on? If none, this layer stays inert (no hover). */
  anyActive: boolean;
}

// Transparent hover surface sits just under the markers (600) but above all
// the fills (340–343) so it always wins the mouseover among area layers.
const PANE = "tractHover";
const PANE_Z = 590;

const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;",
  );

export default function TractHoverLayer({
  placesVisible,
  placesMeasure,
  leVisible,
  foodVisible,
  anyActive,
}: TractHoverLayerProps) {
  const map = useMap();
  const placesRef = useRef<PlacesFC | null>(null);
  const foodRef = useRef<Map<string, { fd: number | null; from?: string }> | null>(
    null,
  );
  const layerRef = useRef<L.GeoJSON | null>(null);
  // geoid -> jurisdiction label ("Girard (City)", "Warren (Township)"),
  // resolved once per tract from its centroid and cached for the session.
  const jurisRef = useRef<Map<string, string>>(new Map());

  // Keep the latest props in a ref so the (stable) tooltip callback reads
  // current values without rebinding the whole layer on every toggle.
  const stateRef = useRef({
    placesVisible,
    placesMeasure,
    leVisible,
    foodVisible,
    anyActive,
  });
  stateRef.current = {
    placesVisible,
    placesMeasure,
    leVisible,
    foodVisible,
    anyActive,
  };

  // Build the tooltip HTML for a tract from whatever overlays are active.
  function buildHtml(geoid: string, placesProps: PlacesProps | null): string {
    // 2010 tracts whose figures this 2020 tract is showing (see the crosswalk).
    const carriedFrom = new Set<string>();
    const s = stateRef.current;
    const rows: string[] = [];

    if (s.placesVisible && placesProps) {
      const def = PLACES_MEASURES.find((m) => m.id === s.placesMeasure);
      const v = placesProps[s.placesMeasure];
      if (typeof v === "number") {
        rows.push(
          `<span>${escapeHtml(def?.label ?? s.placesMeasure)}</span>` +
            `<span class="th-val">${v.toFixed(1)}%</span>`,
        );
      }
    }

    if (s.leVisible) {
      const rec = LE_DATA[geoid];
      if (rec) {
        rows.push(
          `<span>Life expectancy</span>` +
            `<span class="th-val">${rec.le.toFixed(1)} yrs</span>`,
        );
        if (rec.from) carriedFrom.add(rec.from);
      }
    }

    if (s.foodVisible) {
      const food = foodRef.current?.get(geoid);
      if (food && food.fd != null) {
        rows.push(
          `<span>Food access</span>` +
            `<span class="th-val">${food.fd === 1 ? "Food desert" : "Not a desert"}</span>`,
        );
        if (food.from) carriedFrom.add(food.from);
      }
    }

    const pop = placesProps?.pop;
    const juris = jurisRef.current.get(geoid);
    const locBits: string[] = [];
    if (juris) locBits.push(escapeHtml(juris));
    locBits.push(`Census tract ${escapeHtml(tractLabel(geoid))}`);
    if (pop != null) locBits.push(`pop ${pop.toLocaleString()}`);
    const sub = `<div class="th-sub">${locBits.join(" · ")}</div>`;

    const body = rows.length
      ? `<div class="th-grid">${rows.join("")}</div>`
      : `<div class="th-empty">No active overlay data for this tract</div>`;

    // Say so when a figure belongs to the 2010 tract this one was cut from.
    const carried = carriedFrom.size
      ? `<div class="th-note">From 2010 tract ${[...carriedFrom]
          .map((g) => escapeHtml(tractLabel(g)))
          .join(", ")}, which covers most of this one</div>`
      : "";

    return `<div class="th-title">Tract details</div>${sub}${body}${carried}`;
  }

  useEffect(() => {
    let cancelled = false;

    if (!map.getPane(PANE)) {
      const pane = map.createPane(PANE);
      pane.style.zIndex = String(PANE_Z);
    }

    async function load() {
      try {
        if (!placesRef.current) {
          const res = await fetch(PLACES_DATA_URL);
          const fc = (await res.json()) as PlacesFC;
          if (cancelled || !fc?.features) return;
          placesRef.current = fc;
        }
        if (!foodRef.current) {
          try {
            const fres = await fetch(FOOD_ACCESS_DATA_URL);
            const ffc = (await fres.json()) as FoodAccessFC;
            const m = new Map<string, { fd: number | null; from?: string }>();
            for (const f of ffc.features ?? []) {
              if (f.properties?.GEOID)
                m.set(f.properties.GEOID, {
                  fd: f.properties.foodDesert,
                  from: f.properties.from2010,
                });
            }
            foodRef.current = m;
          } catch {
            foodRef.current = new Map();
          }
        }
        if (!cancelled) build();
      } catch {
        // Hover is an enhancement; fail silent.
      }
    }

    function build() {
      const fc = placesRef.current;
      if (!fc || layerRef.current) return;

      const placesByGeoid = new Map<string, PlacesProps>();
      for (const f of fc.features) {
        if (f.properties?.GEOID) placesByGeoid.set(f.properties.GEOID, f.properties);
      }

      const layer = L.geoJSON(fc, {
        pane: PANE,
        style: {
          fillColor: "#000",
          fillOpacity: 0,
          weight: 0,
          interactive: true,
        },
        onEachFeature: (feat, lyr) => {
          const geoid = (feat.properties as PlacesProps)?.GEOID;
          if (!geoid) return;
          // Resolve the tract's jurisdiction once (from its centroid) so the
          // hover always has a place name, even when no overlay data exists.
          if (!jurisRef.current.has(geoid)) {
            const c = (lyr as L.Polygon).getBounds().getCenter();
            locateJurisdiction(c.lat, c.lng).then((j) => {
              if (j) jurisRef.current.set(geoid, j);
            });
          }
          lyr.bindTooltip(() => buildHtml(geoid, placesByGeoid.get(geoid) ?? null), {
            sticky: true,
            className: "tract-hover",
            direction: "top",
          });
          lyr.on("mouseover", () => {
            (lyr as L.Path).setStyle({ weight: 1.5, color: "#333", fillOpacity: 0.04 });
          });
          lyr.on("mouseout", () => {
            (lyr as L.Path).setStyle({ weight: 0, fillOpacity: 0 });
          });
        },
      });
      layer.addTo(map);
      layerRef.current = layer;
      applyActive();
    }

    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  // Enable the hover surface only when at least one tract overlay is on, so it
  // never blocks interaction (or shows "no data") when all are off.
  function applyActive() {
    const pane = map.getPane(PANE);
    if (pane) pane.style.pointerEvents = stateRef.current.anyActive ? "auto" : "none";
  }
  useEffect(() => {
    applyActive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anyActive, map]);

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
