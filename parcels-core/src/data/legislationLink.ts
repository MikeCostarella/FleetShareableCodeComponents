/**
 * Link from a parcel to its state legislators (1.16.0).
 *
 * The fleet's Ohio Legislation app takes a point and shows the Ohio House and Ohio Senate
 * district there, the members holding those seats and the bills they sponsored:
 *
 *   https://mikecostarella.github.io/OhioLegislation/?at=<lat>,<lon>&for=<what the point is>
 *
 * It reads the two districts from the U.S. Census Bureau's district map at that spot, so the
 * answer is right for a parcel in a city or township that is split between districts. `for`
 * is the words it shows beside the result ("Parcel 14-418400, Trumbull County"), plain text,
 * cut there to 80 characters. Latitude comes first.
 *
 * Every parcels app builds the link here so the format lives in one place. The parcel dialog
 * (components/PointDialog.tsx, each county's own file) shows a "State Legislators" button when
 * this returns a link. Null when the parcel has no coordinate.
 */

export const LEGISLATION_APP_URL = "https://mikecostarella.github.io/OhioLegislation/";

/** The fields of a parcel this needs; every county's parcel type has them. */
export interface LegislationPoint {
  hasCoord: boolean;
  lat: number;
  lon: number;
  parcelNumber: string;
}

export function legislationUrl(point: LegislationPoint, county: string): string | null {
  if (!point.hasCoord || !Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return null;
  const q = new URLSearchParams({
    at: `${point.lat.toFixed(6)},${point.lon.toFixed(6)}`,
    for: `Parcel ${point.parcelNumber}, ${county} County`,
  });
  return `${LEGISLATION_APP_URL}?${q.toString()}`;
}
