/**
 * Link from a parcel to its property taxes (1.17.0).
 *
 * The fleet's Ohio Property Taxes app takes a point and opens the taxing district there: every
 * levy and rate, where each dollar goes, and an estimated yearly tax on a market value:
 *
 *   https://mikecostarella.github.io/OhioPropertyTaxes/#/at/<lat>,<lon>?home=<value>&owner=0&class=2&for=<what the point is>
 *
 * - The district is found from the point, never from the parcel's own taxing district: only 16
 *   counties carry one, and those are the Auditor's local names and codes ("16", "E13",
 *   "School 101"), not the state's district number. Taxing districts have no published boundary
 *   file, so the app works from the township, city or village and school district lines and may
 *   list other districts as "also possible".
 * - `home` is the value the estimate is run on, and it is sent only where the county's file has
 *   the Auditor's figures (45 of the 88 counties, counted 2 Jan 2027) and the parcel is taxed in
 *   the ordinary way: agricultural, mineral, industrial, commercial, residential or public
 *   utility (major classes 1 to 5 and 8). An exempt parcel (6), an abated one (7) and a parcel
 *   with no class get the link with no value: the app opens the district with its own default
 *   and the person types a value.
 * - The value is what the parcel is taxed on, as a market value. For most parcels that is the
 *   total market value: the assessed (taxable) value is 35% of it, give or take the Auditor's
 *   rounding to the dollar or to ten dollars. Where the assessed value is clearly lower than
 *   that (farmland in CAUV, taxed on what it earns as a farm: up to a quarter of the parcels in
 *   the rural counties), `home` is the assessed value divided by 0.35, because the app taxes 35%
 *   of `home`. An assessed value above 35% of market is not believed: the market value is used.
 *   With no assessed value (Licking, Lucas, Pickaway), the market value.
 * - `owner=0` goes with every value: the file does not say whether the owner lives there, so the
 *   estimate starts without the owner-occupied credit and the person can turn it on.
 * - `class=2` asks for the commercial and industrial rates: mineral, industrial, commercial and
 *   public utility parcels (2, 3, 4, 8). Agricultural and residential parcels take the app's
 *   default, the residential and agricultural rates.
 * - `for` is the words the app shows beside the answer ("Parcel 14-418400, Trumbull County"),
 *   plain text, cut there to 80 characters. Latitude comes first, to five places (about a metre),
 *   which is what the app keeps.
 *
 * It is an estimate and the app says so: special assessments, credits and the homestead
 * exemption are not in a parcel file. The button's hover text says so too.
 *
 * Every parcels app builds the link here so the format lives in one place. The parcel dialog
 * (components/PointDialog.tsx, each county's own file) shows a "Property Taxes" button when
 * propertyTaxUrl returns a link. Null when the parcel has no coordinate.
 */

export const PROPERTY_TAXES_APP_URL = "https://mikecostarella.github.io/OhioPropertyTaxes/";

/** The fields of a parcel this needs; every county's parcel type has them. */
export interface PropertyTaxPoint {
  hasCoord: boolean;
  lat: number;
  lon: number;
  parcelNumber: string;
  /** Major class, the first digit of the land-use code. */
  type: number;
  totalMarket: number;
  totalAssessed: number;
}

/** Ohio taxes real property on 35% of its value. */
const ASSESSED_SHARE = 0.35;
/** Major classes taxed in the ordinary way, so a value makes a fair estimate. */
const VALUED_CLASSES = [1, 2, 3, 4, 5, 8];
/** Major classes that pay the commercial and industrial (class 2) rates. */
const BUSINESS_CLASSES = [2, 3, 4, 8];

/**
 * The market value to run the estimate on, in whole dollars; null when the file has no figure
 * for the parcel or the parcel is exempt, abated or unclassed.
 */
export function propertyTaxValue(point: PropertyTaxPoint): number | null {
  if (!VALUED_CLASSES.includes(point.type)) return null;
  const market = Number.isFinite(point.totalMarket) && point.totalMarket > 0 ? point.totalMarket : 0;
  const assessed = Number.isFinite(point.totalAssessed) && point.totalAssessed > 0 ? point.totalAssessed : 0;
  // Clearly under 35% of market: more than 1% and ten dollars short, which the Auditor's rounding never is.
  const taxedLower = market > 0 && assessed > 0 && assessed < market * ASSESSED_SHARE * 0.99 - 10;
  const value = Math.round(taxedLower || market === 0 ? assessed / ASSESSED_SHARE : market);
  return value > 0 && value <= 1e9 ? value : null;
}

export function propertyTaxUrl(point: PropertyTaxPoint, county: string): string | null {
  if (!point.hasCoord || !Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return null;
  const q = new URLSearchParams();
  const value = propertyTaxValue(point);
  if (value !== null) {
    q.set("home", String(value));
    q.set("owner", "0");
  }
  if (BUSINESS_CLASSES.includes(point.type)) q.set("class", "2");
  q.set("for", `Parcel ${point.parcelNumber}, ${county} County`);
  return `${PROPERTY_TAXES_APP_URL}#/at/${point.lat.toFixed(5)},${point.lon.toFixed(5)}?${q.toString()}`;
}
