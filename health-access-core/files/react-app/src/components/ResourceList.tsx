import { useMemo, useState } from "react";
import type { Resource } from "../types/resource";
import type { UserCoords } from "../hooks/useUserLocation";
import { metaFor } from "../data/facilityTypes";
import { OUTSIDE_COUNTY } from "../data/jurisdictions";
import { haversineMiles, formatMiles } from "../utils/distance";
import { useIsMobile } from "../hooks/useIsMobile";
import styles from "./ResourceList.module.css";

interface ResourceListProps {
  /** Already-filtered resources -- same array the map markers use. */
  resources: Resource[];
  /** Row click opens the shared detail modal. */
  onSelect: (resource: Resource) => void;
  /** User location for distance, or null if unavailable/denied. */
  userCoords: UserCoords | null;
}

/** A resource paired with its distance from the user (null if no location). */
interface Row {
  resource: Resource;
  miles: number | null;
}

/** Sortable desktop columns. "default" = the implicit nearest-first / A–Z
 *  ordering used when the user hasn't clicked a header. */
type SortKey =
  | "default"
  | "name"
  | "type"
  | "addr"
  | "city"
  | "zip"
  | "jurisdiction"
  | "distance";
type SortDir = "asc" | "desc";

/**
 * A "tel:" link for a phone number as it is written on the record, so a tap
 * on a phone dials it. null when there are too few digits to be a number.
 */
function telHref(phone: string | null): string | null {
  const digits = (phone ?? "").replace(/[^\d+]/g, "");
  return digits.replace(/\D/g, "").length >= 7 ? `tel:${digits}` : null;
}

/**
 * Scrollable list of the same filtered providers shown on the map. When the
 * user's location is known, rows default to nearest-first and show a distance
 * badge; otherwise they default to alphabetical by name with no distance.
 *
 * Two layouts:
 *   - Mobile (≤720px): stacked cards, each row a tappable button. Always uses
 *     the default ordering (no column headers to sort by).
 *   - Desktop (>720px): a real <table> with Name / Type / Phone / Address / City /
 *     Jurisdiction / Distance columns. Headers are clickable to sort; clicking
 *     the active column flips direction. Default keeps the nearest-first / A–Z
 *     ordering until a header is chosen.
 * Both open the existing ResourceModal (same handler the markers use).
 */
export function ResourceList({
  resources,
  onSelect,
  userCoords,
}: ResourceListProps) {
  const rows = useMemo<Row[]>(() => {
    const withDist: Row[] = resources.map((resource) => ({
      resource,
      miles: userCoords
        ? haversineMiles(
            userCoords.lat,
            userCoords.lng,
            resource.lat,
            resource.lng,
          )
        : null,
    }));

    if (userCoords) {
      withDist.sort((a, b) => (a.miles ?? Infinity) - (b.miles ?? Infinity));
    } else {
      withDist.sort((a, b) => a.resource.name.localeCompare(b.resource.name));
    }
    return withDist;
  }, [resources, userCoords]);

  const isMobile = useIsMobile();
  const hasDistance = userCoords !== null;

  const [sortKey, setSortKey] = useState<SortKey>("default");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  // Apply an explicit column sort on top of the default-ordered rows. When
  // sortKey is "default", rows keep their nearest-first / A–Z ordering.
  const sortedRows = useMemo<Row[]>(() => {
    if (sortKey === "default") return rows;

    const collator = new Intl.Collator(undefined, {
      sensitivity: "base",
      numeric: true,
    });

    // Split an address into its leading house number and the street remainder,
    // so Address can sort by street name first, then by number within a street.
    // "447 Churchill Rd" -> { street: "churchill rd", num: 447 }
    // Addresses with no leading number sort by the whole string, number last.
    const parseAddr = (addr: string): { street: string; num: number } => {
      const m = addr.trim().match(/^(\d+)\s+(.*)$/);
      if (m) return { street: m[2].toLowerCase(), num: parseInt(m[1], 10) };
      return { street: addr.trim().toLowerCase(), num: Infinity };
    };

    const strOf = (row: Row): string => {
      const r = row.resource;
      switch (sortKey) {
        case "name":
          return r.name;
        case "type":
          return r.type;
        case "city":
          return r.city ?? "";
        case "zip":
          return r.zip ?? "";
        case "jurisdiction":
          return r.jurisdiction && r.jurisdiction !== OUTSIDE_COUNTY
            ? r.jurisdiction
            : "";
        default:
          return "";
      }
    };

    const sorted = [...rows].sort((a, b) => {
      if (sortKey === "distance") {
        // Missing distances always sink to the bottom; the asc/desc flip
        // (applied below) only reorders rows that actually have a distance.
        const aHas = a.miles !== null;
        const bHas = b.miles !== null;
        if (aHas !== bHas) return aHas ? -1 : 1;
        const cmp = (a.miles ?? 0) - (b.miles ?? 0);
        return sortDir === "desc" ? -cmp : cmp;
      }
      if (sortKey === "addr") {
        const pa = parseAddr(a.resource.addr ?? "");
        const pb = parseAddr(b.resource.addr ?? "");
        const streetCmp = collator.compare(pa.street, pb.street);
        const cmp = streetCmp !== 0 ? streetCmp : pa.num - pb.num;
        return sortDir === "desc" ? -cmp : cmp;
      }
      const cmp = collator.compare(strOf(a), strOf(b));
      return sortDir === "desc" ? -cmp : cmp;
    });

    return sorted;
  }, [rows, sortKey, sortDir]);

  // Click a header: sort by it ascending, or flip direction if already active.
  const onSort = (key: Exclude<SortKey, "default">) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  // Arrow indicator for a header; empty when the column isn't the active sort.
  const arrow = (key: Exclude<SortKey, "default">) =>
    sortKey === key ? (sortDir === "asc" ? " \u2191" : " \u2193") : "";

  const ariaSort = (
    key: Exclude<SortKey, "default">,
  ): "ascending" | "descending" | "none" =>
    sortKey === key ? (sortDir === "asc" ? "ascending" : "descending") : "none";

  // Desktop: tabular layout.
  if (!isMobile) {
    return (
      <div className={styles.listWrap} role="region" aria-label="Provider list">
        <table className={styles.table}>
          <thead>
            <tr>
              <th
                className={styles.thName}
                scope="col"
                aria-sort={ariaSort("name")}
              >
                <button
                  type="button"
                  className={styles.sortBtn}
                  onClick={() => onSort("name")}
                >
                  Name{arrow("name")}
                </button>
              </th>
              <th
                className={styles.thType}
                scope="col"
                aria-sort={ariaSort("type")}
              >
                <button
                  type="button"
                  className={styles.sortBtn}
                  onClick={() => onSort("type")}
                >
                  Type{arrow("type")}
                </button>
              </th>
              {/* Phone: not sortable (an order by phone number means nothing). */}
              <th scope="col" className={styles.thPhone}>
                Phone
              </th>
              <th
                className={styles.thAddr}
                scope="col"
                aria-sort={ariaSort("addr")}
              >
                <button
                  type="button"
                  className={styles.sortBtn}
                  onClick={() => onSort("addr")}
                >
                  Address{arrow("addr")}
                </button>
              </th>
              <th
                className={styles.thCity}
                scope="col"
                aria-sort={ariaSort("city")}
              >
                <button
                  type="button"
                  className={styles.sortBtn}
                  onClick={() => onSort("city")}
                >
                  City{arrow("city")}
                </button>
              </th>
              <th
                className={styles.thZip}
                scope="col"
                aria-sort={ariaSort("zip")}
              >
                <button
                  type="button"
                  className={styles.sortBtn}
                  onClick={() => onSort("zip")}
                >
                  ZIP{arrow("zip")}
                </button>
              </th>
              <th
                className={styles.thJuris}
                scope="col"
                aria-sort={ariaSort("jurisdiction")}
              >
                <button
                  type="button"
                  className={styles.sortBtn}
                  onClick={() => onSort("jurisdiction")}
                >
                  Jurisdiction{arrow("jurisdiction")}
                </button>
              </th>
              {hasDistance && (
                <th
                  className={styles.thDist}
                  scope="col"
                  aria-sort={ariaSort("distance")}
                >
                  <button
                    type="button"
                    className={`${styles.sortBtn} ${styles.sortBtnRight}`}
                    onClick={() => onSort("distance")}
                  >
                    Distance{arrow("distance")}
                  </button>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {sortedRows.map(({ resource: r, miles }) => {
              const meta = metaFor(r.type);
              return (
                <tr
                  key={r.id}
                  className={styles.trow}
                  tabIndex={0}
                  role="button"
                  aria-label={`${r.name}, ${r.type}. View details.`}
                  onClick={() => onSelect(r)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelect(r);
                    }
                  }}
                >
                  <td className={styles.tdName}>
                    <span className={styles.nameCell}>
                      <span
                        className={styles.chip}
                        style={{ background: meta.color }}
                        dangerouslySetInnerHTML={{ __html: meta.icon }}
                        aria-hidden="true"
                      />
                      <span className={styles.nameText}>{r.name}</span>
                    </span>
                  </td>
                  <td className={styles.tdType}>{r.type}</td>
                  <td className={styles.tdPhone}>
                    {r.phone ? (
                      telHref(r.phone) ? (
                        // A click on the number dials it; it does not open the
                        // row's details.
                        <a
                          href={telHref(r.phone) ?? undefined}
                          onClick={(e) => e.stopPropagation()}
                          title={`Call ${r.name}`}
                        >
                          {r.phone}
                        </a>
                      ) : (
                        r.phone
                      )
                    ) : (
                      "\u2014"
                    )}
                  </td>
                  <td className={styles.tdAddr}>{r.addr}</td>
                  <td className={styles.tdCity}>{r.city}</td>
                  <td className={styles.tdZip}>{r.zip}</td>
                  <td className={styles.tdJuris}>
                    {r.jurisdiction && r.jurisdiction !== OUTSIDE_COUNTY
                      ? r.jurisdiction
                      : "\u2014"}
                  </td>
                  {hasDistance && (
                    <td className={styles.tdDist}>
                      {miles !== null ? formatMiles(miles) : ""}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  // Mobile: stacked cards.
  return (
    <div className={styles.listWrap} role="region" aria-label="Provider list">
      <ul className={styles.list}>
        {rows.map(({ resource: r, miles }) => {
          const meta = metaFor(r.type);
          const cityZip = [r.city, r.zip].filter(Boolean).join(" ");
          const addr = [r.addr, cityZip].filter(Boolean).join(", ");
          return (
            <li key={r.id} className={styles.item}>
              <button
                type="button"
                className={styles.row}
                onClick={() => onSelect(r)}
                aria-label={`${r.name}, ${r.type}. View details.`}
              >
                <span
                  className={styles.chip}
                  style={{ background: meta.color }}
                  dangerouslySetInnerHTML={{ __html: meta.icon }}
                  aria-hidden="true"
                />
                <span className={styles.text}>
                  <span className={styles.name}>{r.name}</span>
                  <span className={styles.type}>{r.type}</span>
                  {addr && <span className={styles.addr}>{addr}</span>}
                  {r.phone && <span className={styles.phone}>{r.phone}</span>}
                </span>
                {miles !== null && (
                  <span className={styles.dist}>{formatMiles(miles)}</span>
                )}
              </button>
              {/* Beside the card, not inside it: a link cannot sit inside a
                  button. One tap dials; the card itself still opens details. */}
              {telHref(r.phone) && (
                <a
                  className={styles.call}
                  href={telHref(r.phone) ?? undefined}
                  aria-label={`Call ${r.name} at ${r.phone}`}
                  title={`Call ${r.phone}`}
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                    <path
                      d="M6.6 3h3l1.5 4.5-2 1.5a12 12 0 0 0 5.9 5.9l1.5-2L21 14.4v3a2.6 2.6 0 0 1-2.8 2.6A16.6 16.6 0 0 1 4 5.8 2.6 2.6 0 0 1 6.6 3Z"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                  </svg>
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
