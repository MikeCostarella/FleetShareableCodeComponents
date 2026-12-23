import { useCallback, useEffect, useMemo, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";

/**
 * Opens the map framed on the whole county, whatever the window's size (parcels-core 1.13.0).
 * The fleet's FitOhio (OhioSchoolDistricts, OhioJurisdictions), for one county.
 *
 * Before this the apps opened at a fixed centre and zoom. That fits one window size at best: a
 * tall county was cut off top and bottom on a wide desktop, more so once the tabs and the filter
 * strip took two rows from the map.
 *
 * The frame is the extent of the county's own located parcels, with the outermost thousandth
 * trimmed from each edge so one mislocated parcel cannot shrink the county to a dot. It is kept
 * as the window is resized or the Map tab is shown again, until the visitor (or a link, a search,
 * Where am I?) moves the map; after that the view is theirs and is never pulled back.
 *
 * Give the MapContainer zoomSnap={0.25} so the fit can stop between whole zoom levels; with
 * whole levels only, the best fit is often half the size the window could show.
 *
 * Renders nothing; it only drives the map.
 */
interface FitCountyProps {
  /** The parcels drawn on the map. Only their positions are read. */
  points: readonly { lat: number; lon: number }[];
  /** False when the app is restoring a view it saved (a remount): leave that view alone. */
  enabled?: boolean;
}

export default function FitCounty({ points, enabled = true }: FitCountyProps) {
  const map = useMap();
  const interacted = useRef(!enabled);
  const fitting = useRef(false);

  const bounds = useMemo(() => {
    if (points.length < 2) return null;
    const lats = points.map((p) => p.lat).sort((a, b) => a - b);
    const lons = points.map((p) => p.lon).sort((a, b) => a - b);
    const cut = Math.floor(points.length / 1000);
    const b = L.latLngBounds([lats[cut], lons[cut]], [lats[lats.length - 1 - cut], lons[lons.length - 1 - cut]]);
    return b.isValid() ? b : null;
  }, [points]);
  const boundsRef = useRef(bounds);
  boundsRef.current = bounds;

  const fit = useCallback(() => {
    const b = boundsRef.current;
    const el = map.getContainer();
    // Nothing to measure while the Map tab is hidden.
    if (!b || interacted.current || el.clientWidth === 0 || el.clientHeight === 0) return;
    // Unanimated, so the move is over before the flag drops: any zoom or drag after this line
    // is the visitor's or the app's own, and either one ends the auto-framing.
    fitting.current = true;
    map.invalidateSize();
    map.fitBounds(b, { padding: [24, 24], animate: false });
    fitting.current = false;
  }, [map]);

  // Once the map is moved by anything but this, stop re-framing.
  useEffect(() => {
    const onUser = () => {
      if (!fitting.current) interacted.current = true;
    };
    map.on("dragstart", onUser);
    map.on("zoomstart", onUser);
    return () => {
      map.off("dragstart", onUser);
      map.off("zoomstart", onUser);
    };
  }, [map]);

  // Frame the county when its parcels arrive.
  useEffect(() => {
    if (!bounds) return;
    const id = requestAnimationFrame(fit);
    return () => cancelAnimationFrame(id);
  }, [bounds, fit]);

  // Keep the frame as the window changes size, or the Map tab comes back from hidden.
  useEffect(() => {
    const ro = new ResizeObserver(() => fit());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map, fit]);

  return null;
}
