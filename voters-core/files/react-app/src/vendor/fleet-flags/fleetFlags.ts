// Fleet flags: one small file in the OhioCounties hub that every fleet app reads on start.
//
//   https://mikecostarella.github.io/OhioCounties/fleet-flags.json     { "csvDownload": true }
//
// Changing that one file (OhioCounties\react-app\public\fleet-flags.json) and deploying the hub
// changes every app on its next load; no other app is rebuilt.
//
// The rule is "hidden unless the switch says show":
//   - the file was read and the flag is exactly true   -> on
//   - the file was read and the flag is anything else  -> off
//   - the file could not be read                       -> the last value this browser saw, else off
// A flag hides a control. It does not protect the data behind it.
//
// Provenance: FleetShareableCodeComponents/fleet-flags/src. Do not edit a vendored copy.
import { useEffect, useState } from "react";

export const FLEET_FLAGS_URL = "https://mikecostarella.github.io/OhioCounties/fleet-flags.json";
export const FLEET_FLAGS_STORE_KEY = "fleet-flags";
/** Every flag the fleet knows. Add a name here and to fleet-flags.json together. */
export type FleetFlag = "csvDownload";

/** The flag in a file that was read: true only when the file says exactly true. null when there is no readable file. */
export function flagIn(file: unknown, name: FleetFlag): boolean | null {
  if (file === null || typeof file !== "object" || Array.isArray(file)) return null;
  return (file as Record<string, unknown>)[name] === true;
}

/** What to show: the fetched value wins, then the remembered one, then off. */
export function decide(fetched: boolean | null, remembered: boolean | null): boolean {
  return fetched ?? remembered ?? false;
}

function remembered(): unknown {
  try {
    const text = localStorage.getItem(FLEET_FLAGS_STORE_KEY);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

let pending: Promise<unknown> | null = null;

/** Fetch the flags file once per page load. Resolves to the parsed file, or null when it could not be read. */
export function loadFleetFlags(): Promise<unknown> {
  if (pending) return pending;
  pending = (async () => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 8000);
    try {
      const res = await fetch(FLEET_FLAGS_URL, { cache: "no-store", signal: stop.signal });
      if (!res.ok) return null;
      const file: unknown = await res.json();
      if (file === null || typeof file !== "object" || Array.isArray(file)) return null;
      try {
        localStorage.setItem(FLEET_FLAGS_STORE_KEY, JSON.stringify(file));
      } catch {
        /* private mode or storage full: the flag still works for this page load */
      }
      return file;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  })();
  return pending;
}

/** True when the fleet switch says this feature is on. Starts from the last value this browser saw (off if none). */
export function useFleetFlag(name: FleetFlag): boolean {
  const [on, setOn] = useState<boolean>(() => decide(null, flagIn(remembered(), name)));
  useEffect(() => {
    let alive = true;
    void loadFleetFlags().then((file) => {
      if (alive) setOn(decide(flagIn(file, name), flagIn(remembered(), name)));
    });
    return () => {
      alive = false;
    };
  }, [name]);
  return on;
}
