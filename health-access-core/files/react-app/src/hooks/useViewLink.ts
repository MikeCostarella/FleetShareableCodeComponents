import { useEffect, useState } from "react";
import { replaceSearch } from "../lib/shareLink";

/**
 * View state seeded from ?view= and mirrored back into the address bar, so
 * "?view=list" is a link that opens the Provider List. Drop-in for
 * useState<View>("map"). The default view is left out of the address.
 *
 * Same behaviour and signature as the fleet a11y kit's useViewParam
 * (TrumbullHealthAccessMap uses that one); swap to it when this app takes
 * the a11y kit.
 */
export function useViewLink<T extends string>(allowed: readonly T[], defaultView: T) {
  const [view, setView] = useState<T>(() => {
    const v = new URLSearchParams(window.location.search).get("view");
    return allowed.includes(v as T) ? (v as T) : defaultView;
  });
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (view === defaultView) p.delete("view");
    else p.set("view", view);
    const qs = p.toString().replace(/%2C/g, ",").replace(/\+/g, "%20");
    replaceSearch(qs ? `?${qs}` : "");
  }, [view, defaultView]);
  return [view, setView] as const;
}
