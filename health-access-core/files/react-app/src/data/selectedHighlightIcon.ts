import L from "leaflet";

/**
 * Highlight marker for the provider a user "Go To on Map"-ed from the list.
 * A pulsing amber ring — distinct from the cyan "You are here" marker and from
 * the facility-type marker colors — drawn as a CSS divIcon (no image asset).
 * The ring is hollow so the underlying facility marker stays visible inside
 * it. Animation and colors live in global.css (.sel-hl-*).
 */
export const selectedHighlightIcon = L.divIcon({
  className: "sel-hl-icon",
  html:
    '<div class="sel-hl-pulse"></div>' +
    '<div class="sel-hl-pulse sel-hl-pulse2"></div>' +
    '<div class="sel-hl-ring"></div>',
  iconSize: [72, 72],
  iconAnchor: [36, 36],
});
