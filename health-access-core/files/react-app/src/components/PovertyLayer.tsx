import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import type { GeoJsonObject, Feature } from "geojson";
import {
  BOUNDARY_DATA_URL,
  povertyColor,
  povertyLookup,
} from "../data/povertyData";

interface PovertyLayerProps {
  visible: boolean;
}

type Kind = "township" | "muni";

/**
 * Poverty choropleth overlay. Imperative by necessity: the polygons are loaded
 * from the committed county boundary GeoJSON
 * (public/data/{{county}}-boundaries.json) and rendered through Leaflet panes we
 * manage directly. One FeatureCollection holds cities, villages, and townships,
 * split here by the `type` property.
 *
 * Panes (z-index): poverty fill (340) < township outlines (350) <
 * muni outlines (360), all below markers (600). The boundary outline panes stay
 * visible at all times; the poverty toggle only shows/hides the fill pane.
 */
export function PovertyLayer({ visible }: PovertyLayerProps) {
  const map = useMap();
  const fillPaneRef = useRef<HTMLElement | null>(null);
  const loadedRef = useRef(false);
  const labelMarkersRef = useRef<L.Marker[]>([]);

  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;

    const fillPane = map.createPane("poverty");
    fillPane.style.zIndex = "340";
    fillPaneRef.current = fillPane;

    const townshipPane = map.createPane("townships");
    townshipPane.style.zIndex = "350";
    const muniPane = map.createPane("munis");
    muniPane.style.zIndex = "360";
    const labelPane = map.createPane("boundaryLabels");
    labelPane.style.zIndex = "370";
    labelPane.style.pointerEvents = "none";

    const addBoundaryLabel = (
      layer: L.Layer,
      displayName: string,
      kind: Kind,
    ) => {
      let center: L.LatLng;
      try {
        center = (layer as L.Polygon).getBounds().getCenter();
      } catch {
        return;
      }
      const labelClass =
        kind === "township"
          ? "boundary-label township-label"
          : "boundary-label muni-label";
      const labelMarker = L.marker(center, {
        pane: "boundaryLabels",
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: "",
          html: `<div class="${labelClass}">${displayName}</div>`,
          iconSize: undefined,
          iconAnchor: [0, 0],
        }),
      });
      labelMarkersRef.current.push(labelMarker);
      labelMarker.addTo(map);
    };

    // In the committed boundary file every feature exposes its name under NAME.
    const featureName = (
      feature: { properties?: Record<string, unknown> | null } | undefined,
    ): string | null => {
      const raw = feature?.properties?.NAME;
      return typeof raw === "string" ? raw : null;
    };

    const buildFill = (geo: GeoJsonObject, fillOpacity: number, kind: Kind) =>
      L.geoJSON(geo, {
        pane: "poverty",
        style: (feature) => {
          const rec = povertyLookup(featureName(feature), kind);
          return {
            color: "transparent",
            weight: 0,
            fillColor: povertyColor(rec ? rec.rate : null),
            fillOpacity,
          };
        },
        onEachFeature: (feature, layer) => {
          const rec = povertyLookup(featureName(feature), kind);
          if (rec) {
            const pct = (rec.rate * 100).toFixed(1) + "%";
            const remainder = rec.remainder
              ? ' <em style="opacity:.7">(remainder)</em>'
              : "";
            layer.bindTooltip(
              `<strong>${rec.label}</strong>${remainder}<br>` +
                `Poverty rate: <strong>${pct}</strong> (${rec.tier})<br>` +
                `<span style="opacity:.8">${rec.note}</span>`,
              { sticky: true, className: "boundary-tooltip", direction: "top" },
            );
          }
        },
      }).addTo(map);

    const buildOutline = (
      geo: GeoJsonObject,
      pane: string,
      style: L.PathOptions,
      kind: Kind,
    ) =>
      L.geoJSON(geo, {
        pane,
        style,
        onEachFeature: (feature, layer) => {
          const name = featureName(feature);
          if (name) {
            const pretty = String(name)
              .replace(/\s+TOWNSHIP\s*$/i, "")
              .replace(/\s+/g, " ")
              .trim();
            const suffix = kind === "township" ? " Township" : "";
            addBoundaryLabel(layer, `${pretty}${suffix}`, kind);
          }
          layer.on("add", () => {
            const path = (layer as L.Path & { _path?: SVGElement })._path;
            if (path) path.style.pointerEvents = "none";
          });
        },
      }).addTo(map);

    const updateLabelVisibility = () => {
      const z = map.getZoom();
      labelMarkersRef.current.forEach((m) => {
        const el = m.getElement();
        if (!el) return;
        const labelEl = el.querySelector<HTMLElement>(".boundary-label");
        if (!labelEl) return;
        const isTownship = labelEl.classList.contains("township-label");
        const threshold = isTownship ? 11 : 10;
        labelEl.style.display = z >= threshold ? "" : "none";
      });
    };
    map.on("zoomend", updateLabelVisibility);

    fetch(BOUNDARY_DATA_URL)
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          fc:
            | (GeoJsonObject & { features?: Feature[] })
            | null,
        ) => {
          if (!fc || !fc.features) return;
          const typeOf = (f: Feature) =>
            String(
              (f.properties as Record<string, unknown> | null)?.type ?? "",
            ).toLowerCase();
          const townships = {
            type: "FeatureCollection",
            features: fc.features.filter((f) => typeOf(f) === "township"),
          } as GeoJsonObject;
          const munis = {
            type: "FeatureCollection",
            features: fc.features.filter(
              (f) => typeOf(f) === "city" || typeOf(f) === "village",
            ),
          } as GeoJsonObject;

          // Townships first (fill + dashed outline), then munis on top.
          buildFill(townships, 0.65, "township");
          buildOutline(
            townships,
            "townships",
            {
              color: "#3A342B",
              weight: 1.4,
              opacity: 0.7,
              fillOpacity: 0,
              dashArray: "5,5",
            },
            "township",
          );
          buildFill(munis, 0.7, "muni");
          buildOutline(
            munis,
            "munis",
            {
              color: "#15294A",
              weight: 2.2,
              opacity: 0.95,
              fillColor: "#1F3A5F",
              fillOpacity: 0.025,
            },
            "muni",
          );
          updateLabelVisibility();
        },
      )
      .catch(() => {
        /* silent — overlay is nice-to-have */
      });

    return () => {
      map.off("zoomend", updateLabelVisibility);
    };
  }, [map]);

  useEffect(() => {
    const fill = fillPaneRef.current;
    if (fill) fill.style.display = visible ? "" : "none";
  }, [visible, map]);

  return null;
}
