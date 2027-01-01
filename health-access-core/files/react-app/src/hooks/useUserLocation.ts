import { useCallback, useRef, useState } from "react";

/**
 * Browser geolocation, on request, lifted to app level.
 *
 * Nothing is asked for until the visitor presses Locate me (fleet
 * convention: OhioHospitals and the other fleet apps locate only when
 * asked). Opening the app, or a link someone sent, never raises the browser's
 * location prompt and never moves the map away from what the link shows.
 *
 * The map's "You are here" marker (UserLocationLayer) and the list view's
 * distance column both read the one coordinate from here, so there is one
 * permission prompt and one answer.
 *
 * Two-stage, as in the fleet's useGeolocation: a fast coarse fix first so the
 * map can move right away, then a GPS fix that replaces it. The position
 * stays in the browser; it is never put in a link.
 */

export interface UserCoords {
  lat: number;
  lng: number;
  accuracy: number;
}

export type LocateStatus =
  | "idle"
  | "locating"
  | "ready"
  | "denied"
  | "unavailable";

export interface UserLocation {
  /** The visitor's position, or null until they ask and a fix arrives. */
  coords: UserCoords | null;
  status: LocateStatus;
  /** Ask the browser where the visitor is. */
  locate: () => void;
  /** Forget the position and take the marker off the map. */
  clear: () => void;
}

export function useUserLocation(): UserLocation {
  const [coords, setCoords] = useState<UserCoords | null>(null);
  const [status, setStatus] = useState<LocateStatus>("idle");
  // Each request gets a number, so an answer that arrives after Clear, or
  // after a newer request, is ignored.
  const run = useRef(0);

  const locate = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setStatus("unavailable");
      return;
    }
    const id = ++run.current;
    setStatus("locating");
    const ok = (p: GeolocationPosition) => {
      if (id !== run.current) return;
      setCoords({
        lat: p.coords.latitude,
        lng: p.coords.longitude,
        accuracy: p.coords.accuracy,
      });
      setStatus("ready");
    };
    const fail = (refine: boolean) => (e: GeolocationPositionError) => {
      if (id !== run.current) return;
      if (e.code === e.PERMISSION_DENIED) {
        setCoords(null);
        setStatus("denied");
      } else if (refine) {
        // The GPS fix failed: keep the coarse one if it came, else give up.
        setStatus((s) => (s === "ready" ? "ready" : "unavailable"));
      }
    };
    navigator.geolocation.getCurrentPosition(ok, fail(false), {
      enableHighAccuracy: false,
      timeout: 8000,
      maximumAge: 5 * 60 * 1000,
    });
    navigator.geolocation.getCurrentPosition(ok, fail(true), {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 0,
    });
  }, []);

  const clear = useCallback(() => {
    run.current++;
    setCoords(null);
    setStatus("idle");
  }, []);

  return { coords, status, locate, clear };
}
