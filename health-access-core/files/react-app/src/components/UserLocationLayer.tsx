import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import { locateJurisdiction } from "../utils/locateJurisdiction";
import type { UserCoords } from "../hooks/useUserLocation";
import { COUNTY_BOUNDS } from "../config/county";

/**
 * "You are here" geolocation marker.
 *
 * The geolocation request itself now lives in the app-level useUserLocation
 * hook (so the list view's distance column reads the same point). This layer
 * receives that coordinate via props and handles the map-side presentation:
 * region gating, the pulsing dot + permanent tooltip, the detail popup
 * (coordinates, accuracy, lazily-resolved jurisdiction), and the one-time
 * flyTo. If coords is null (denied/unavailable) we render nothing and keep
 * the default Warren-centered view, exactly as before.
 *
 * Uses the useMap escape hatch (same pattern as the choropleth layers)
 * because the marker, tooltip, flyTo, and jurisdiction popup are imperative
 * Leaflet/browser side effects rather than declarative react-leaflet children.
 */

// {{COUNTY}} County extent (WGS84), used to decide how to frame the locate fly:
// inside the county we zoom in close on the user; outside it we frame the whole
// county together with the user's position so {{COUNTY}} County stays visible.
// Closest zoom used when framing an out-of-county user with the whole county in
// view (keeps the county from filling the screen for a user just over the line).
const OUT_OF_COUNTY_MAX_ZOOM = 11;

function isInCounty(lat: number, lng: number): boolean {
  return (
    lat >= COUNTY_BOUNDS.south &&
    lat <= COUNTY_BOUNDS.north &&
    lng >= COUNTY_BOUNDS.west &&
    lng <= COUNTY_BOUNDS.east
  );
}

interface UserLocationLayerProps {
  /** Shared coordinate from useUserLocation, or null if none resolved. */
  coords: UserCoords | null;
}

export function UserLocationLayer({ coords }: UserLocationLayerProps) {
  const map = useMap();
  // Only ever fly to the user once, even if coords object identity changes.
  const flownRef = useRef(false);

  useEffect(() => {
    if (!coords) {
      // Location turned off: the next Locate me flies to the visitor again.
      flownRef.current = false;
      return;
    }
    const { lat, lng, accuracy } = coords;

    // Pulsing cyan dot. CSS (.user-location-marker, in global.css) handles
    // the dot + two staggered pulse rings.
    const userIcon = L.divIcon({
      className: "",
      html:
        '<div class="user-location-marker">' +
        '<div class="ulm-pulse"></div>' +
        '<div class="ulm-dot"></div>' +
        "</div>",
      iconSize: [28, 28],
      iconAnchor: [14, 14],
      tooltipAnchor: [0, -12],
    });

    const userMarker = L.marker([lat, lng], {
      icon: userIcon,
      zIndexOffset: 1000, // float above facility markers
      keyboard: false,
      interactive: true,
      alt: "Your approximate location",
    }).bindTooltip("You are here", {
      className: "user-location-tooltip",
      direction: "top",
      offset: [0, -4],
      permanent: true, // always visible -- don't hide on mouseout
    });

    // Click -> detail popup: GPS coordinates (copy-pasteable into any maps
    // app), reported accuracy, and the {{COUNTY}} jurisdiction. The
    // jurisdiction needs a boundary fetch + point-in-polygon, so it resolves
    // lazily after the popup opens; coordinates show immediately. 5 decimals
    // ~= 1 m, matching GPS precision.
    const coordsText = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    const accuracyRow = Number.isFinite(accuracy)
      ? `<div class="ulp-row"><span class="ulp-label">Accuracy</span>&plusmn;${Math.round(accuracy)} m</div>`
      : "";
    const baseHtml =
      '<div class="ulp">' +
      '<div class="ulp-title">Your location</div>' +
      `<div class="ulp-row"><span class="ulp-label">GPS</span>${coordsText}</div>` +
      accuracyRow;

    userMarker.bindPopup(
      baseHtml +
        '<div class="ulp-row"><span class="ulp-label">Jurisdiction</span>Looking up&hellip;</div>' +
        "</div>",
      { offset: [0, -8], className: "user-location-popup" },
    );

    let jurisdictionHtml: string | null = null;
    userMarker.on("popupopen", () => {
      if (jurisdictionHtml !== null) return; // already resolved
      locateJurisdiction(lat, lng).then((jur) => {
        jurisdictionHtml = jur
          ? `<div class="ulp-row"><span class="ulp-label">Jurisdiction</span>${jur}</div>`
          : "";
        userMarker.setPopupContent(baseHtml + jurisdictionHtml + "</div>");
      });
    });

    userMarker.addTo(map);

    // Inside {{COUNTY}} County -> neighborhood zoom (13), which frames the user
    // plus the surrounding few miles of facilities. Outside the county (e.g.
    // Akron, Pittsburgh) -> frame the whole county together with the user's
    // position via flyToBounds, so {{COUNTY}} County stays visible rather than
    // zooming in on a far-away spot. Fly only once.
    const fly = () => {
      if (isInCounty(lat, lng)) {
        map.flyTo([lat, lng], 13, {
          duration: 1.2,
          easeLinearity: 0.25,
        });
      } else {
        const bounds = L.latLngBounds(
          [COUNTY_BOUNDS.south, COUNTY_BOUNDS.west],
          [COUNTY_BOUNDS.north, COUNTY_BOUNDS.east],
        ).extend([lat, lng]);
        map.flyToBounds(bounds, {
          padding: [40, 40],
          maxZoom: OUT_OF_COUNTY_MAX_ZOOM,
          duration: 1.2,
          easeLinearity: 0.25,
        });
      }
    };
    // While the Provider List is showing, the map is mounted but hidden
    // (display:none), so Leaflet measures it as 0 x 0. A flyTo on a 0 x 0
    // map throws "Invalid LatLng (NaN, NaN)", which takes the whole app
    // down to a blank page. So a hidden map waits: it flies the first time
    // it has a size again (useInvalidateSize re-measures it when the map
    // view comes back, and Leaflet then fires "resize").
    const hasSize = () => {
      const size = map.getSize();
      return size.x > 0 && size.y > 0;
    };
    const flyWhenShown = () => {
      if (flownRef.current || !hasSize()) return;
      flownRef.current = true;
      map.off("resize", flyWhenShown);
      fly();
    };
    if (!flownRef.current) {
      if (hasSize()) flyWhenShown();
      else map.on("resize", flyWhenShown);
    }

    return () => {
      map.off("resize", flyWhenShown);
      userMarker.remove();
    };
  }, [coords, map]);

  return null;
}
