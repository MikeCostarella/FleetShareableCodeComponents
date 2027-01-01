import { useEffect } from "react";
import { useMap } from "react-leaflet";

/**
 * Leaflet renders into a container whose size it measures once. If the
 * container's size settles *after* the map initializes -- common on mobile
 * (iOS Safari URL-bar transitions) and in grid/flex layouts that resolve late
 * -- the map renders into stale dimensions, leaving gray gutters or a clipped
 * map until something forces a recalculation.
 *
 * This calls invalidateSize() shortly after mount and on every window resize /
 * orientation change to keep Leaflet's idea of its size in sync with reality.
 * Ported from the original app's setTimeout(invalidateSize, 350) workaround.
 *
 * The optional `visible` flag handles the map/list toggle: when the map is
 * hidden via display:none and later shown again, its container measured zero
 * while hidden, so Leaflet must re-measure on the transition back to visible
 * -- otherwise it paints into a 0x0 (or stale) box and shows gray gutters.
 * Passing the live visibility lets us invalidate exactly when the map
 * reappears, while keeping it mounted so pan/zoom state is preserved.
 */
export function useInvalidateSize(visible = true): void {
  const map = useMap();

  useEffect(() => {
    // Defer once so the initial layout has resolved before measuring.
    const initial = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 350);

    const onResize = () => map.invalidateSize({ animate: false });
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);

    return () => {
      window.clearTimeout(initial);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, [map]);

  // Re-measure whenever the map transitions back to visible (toggle return).
  // Two rAFs ensure the container has been laid out (display:none removed)
  // before Leaflet reads its dimensions.
  useEffect(() => {
    if (!visible) return;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        map.invalidateSize({ animate: false });
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [visible, map]);
}
