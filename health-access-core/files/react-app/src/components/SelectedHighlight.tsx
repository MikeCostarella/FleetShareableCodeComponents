import { useEffect } from "react";
import { Marker, useMap } from "react-leaflet";
import { selectedHighlightIcon } from "../data/selectedHighlightIcon";
import type { Resource } from "../types/resource";

interface SelectedHighlightProps {
  /** The provider to highlight, or null for none. */
  resource: Resource | null;
  /** Called when the highlight should clear (user panned/zoomed away). */
  onClear: () => void;
}

/**
 * Drops a pulsing amber ring on the provider the user jumped to from the list
 * via "Go To on Map", so it stands out among the other facility markers.
 * Implemented as a standalone Leaflet marker (like the "You are here" marker)
 * so it's independent of the regular marker layer.
 *
 * The highlight persists until another provider is selected or the user pans/
 * zooms the map. We arm the pan-to-clear listener only after the programmatic
 * flyTo from "Go To on Map" settles, so the arrival fly itself doesn't clear
 * it; a fallback timer arms it in case no moveend arrives (point already in
 * view).
 */
export function SelectedHighlight({ resource, onClear }: SelectedHighlightProps) {
  const map = useMap();

  useEffect(() => {
    if (!resource) return;
    let armed = false;

    const arm = () => {
      armed = true;
    };
    const clearOnInteract = () => {
      if (armed) onClear();
    };
    const onMoveEnd = () => {
      // Arm shortly after the arrival fly finishes so trailing inertia
      // doesn't trip the clear.
      window.setTimeout(arm, 250);
      map.off("moveend", onMoveEnd);
    };

    map.on("moveend", onMoveEnd);
    map.on("dragstart", clearOnInteract);
    map.on("zoomstart", clearOnInteract);
    // Fallback: if the target is already in view, no moveend fires — arm anyway.
    const fallback = window.setTimeout(arm, 1600);

    return () => {
      window.clearTimeout(fallback);
      map.off("moveend", onMoveEnd);
      map.off("dragstart", clearOnInteract);
      map.off("zoomstart", clearOnInteract);
    };
  }, [resource, map, onClear]);

  if (!resource) return null;

  return (
    <Marker
      position={[resource.lat, resource.lng]}
      icon={selectedHighlightIcon}
      interactive={false}
      keyboard={false}
      zIndexOffset={900}
    />
  );
}
