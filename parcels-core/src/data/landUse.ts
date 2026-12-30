/**
 * What a land-use code means, in words (1.14.8).
 *
 * Ohio's county auditors class every parcel with a three-digit land-use code, set out by the
 * Department of Taxation in Ohio Administrative Code 5703-25-10. The first digit is the major
 * class (structTypes.ts); the whole code says what is on the land: 510 is a single family
 * dwelling, 401 an apartment building of 4 to 19 units. The reports and the parcel details showed
 * the bare number. This file is the names.
 *
 * - OHIO_LAND_USE is the state's list, in short words. The names were first harvested from the
 *   counties whose own files print them (OhioCivicData, sql/004_seed_land_use_code.sql) and
 *   checked against the rule. CAUV is Ohio's current agricultural use value program, which taxes
 *   farmland on what it earns as a farm and not on what it would sell for.
 * - In the residential codes the last digit is the size of the tract: 0 a platted lot, 1 to 5
 *   unplatted land of 0 to 9.99, 10 to 19.99, 20 to 29.99, 30 to 39.99 and 40 or more acres. So
 *   511 is a single family dwelling on under ten unplatted acres. That is the rule, worked out
 *   here for 500, 510, 520 and 530 and not listed code by code.
 * - A county may add codes of its own (508 is a street in one county and unused in the next), and
 *   a few reuse a state code. A code that is not in the state's list has no name here: the app
 *   shows the number and its class and no guess.
 * - A county whose file carries its own name for each code (Cuyahoga's four-digit codes: 5100 is
 *   "1-FAMILY PLATTED LOT") hands them over once, in main.tsx, with setCountyLandUseNames. Its
 *   names then win, and the state's list fills what it lacks.
 * - Thirty-five counties' files print a label after the number ("510: Res-Single Family",
 *   "511: Res-Custom Code": the statewide parcel layer's wording). landUseCode takes the number off
 *   the front, the state's list names it, and the printed label is the fallback, unless it is the
 *   layer's "Custom Code" placeholder, which says nothing.
 */
export const OHIO_LAND_USE: Readonly<Record<string, string>> = {
  // Agricultural
  "100": "Agricultural vacant land",
  "101": "Cash grain or general farm",
  "102": "Livestock farm, other than dairy and poultry",
  "103": "Dairy farm",
  "104": "Poultry farm",
  "105": "Fruit and nut farm",
  "106": "Vegetable farm",
  "107": "Tobacco farm",
  "108": "Nursery",
  "109": "Greenhouse, vegetables and floriculture",
  "110": "Agricultural vacant land, in CAUV",
  "111": "Cash grain or general farm, in CAUV",
  "112": "Livestock farm, in CAUV",
  "113": "Dairy farm, in CAUV",
  "114": "Poultry farm, in CAUV",
  "115": "Fruit and nut farm, in CAUV",
  "116": "Vegetable farm, in CAUV",
  "117": "Tobacco farm, in CAUV",
  "120": "Timber or forest land",
  "121": "Timber land, in CAUV",
  "122": "Commercial timber land, in CAUV",
  "123": "Forest land, Forest Land Tax program (earlier rules)",
  "124": "Forest land, Forest Land Tax program (later rules)",
  "190": "Other agricultural use",
  "199": "Other agricultural use, in CAUV",
  // Mineral
  "210": "Coal land, surface rights",
  "220": "Coal rights, working interest",
  "230": "Coal rights, separate royalty interest",
  "240": "Oil and gas rights, working interest",
  "250": "Oil and gas rights, separate royalty interest",
  "260": "Other minerals",
  // Industrial
  "300": "Industrial vacant land",
  "310": "Food and drink processing plant and storage",
  "320": "Foundry or heavy manufacturing plant",
  "330": "Manufacturing and assembly, medium",
  "340": "Manufacturing and assembly, light",
  "350": "Industrial warehouse",
  "360": "Industrial truck terminal",
  "370": "Small shop (machine, tool and die)",
  "380": "Mine or quarry",
  "390": "Grain elevator",
  "399": "Other industrial structure",
  // Commercial
  "400": "Commercial vacant land",
  "401": "Apartments, 4 to 19 rental units",
  "402": "Apartments, 20 to 39 rental units",
  "403": "Apartments, 40 or more rental units",
  "410": "Motel or tourist cabins",
  "411": "Hotel",
  "412": "Nursing home or private hospital",
  "415": "Trailer or mobile home park",
  "416": "Commercial camp ground",
  "419": "Other commercial housing",
  "420": "Small detached retail store (under 10,000 sq ft)",
  "421": "Supermarket",
  "422": "Discount store or junior department store",
  "424": "Full line department store",
  "425": "Neighborhood shopping center",
  "426": "Community shopping center",
  "427": "Regional shopping center",
  "429": "Other retail structure",
  "430": "Restaurant, cafeteria or bar",
  "435": "Drive-in restaurant or food service",
  "439": "Other food service structure",
  "440": "Dry cleaning plant or laundry",
  "441": "Funeral home",
  "442": "Medical clinic or offices",
  "444": "Full service bank",
  "445": "Savings and loan",
  "447": "Office building, 1 or 2 stories",
  "448": "Office building, 3 or more stories, walk-up",
  "449": "Office building, 3 or more stories, elevator",
  "450": "Condominium office unit",
  "452": "Automotive service station",
  "453": "Car wash",
  "454": "Automobile sales and service",
  "455": "Commercial garage",
  "456": "Parking garage, structure or lot",
  "460": "Theater",
  "461": "Drive-in theater",
  "462": "Golf driving range or miniature golf course",
  "463": "Golf course",
  "464": "Bowling alley",
  "465": "Lodge hall or amusement park",
  "480": "Commercial warehouse",
  "482": "Commercial truck terminal",
  "490": "Marine service facility",
  "496": "Marina (small boats)",
  "499": "Other commercial structure",
  // Residential (501 to 505, 511 to 515, 521 to 525 and 531 to 535 are worked out: see tractName)
  "500": "Residential vacant land",
  "510": "Single family dwelling",
  "520": "Two family dwelling",
  "530": "Three family dwelling",
  "550": "Condominium residential unit",
  "560": "House trailer or mobile home affixed to the land",
  "599": "Other residential structure",
  // Exempt
  "600": "Exempt: owned by the United States",
  "610": "Exempt: owned by the State of Ohio",
  "620": "Exempt: owned by a county",
  "630": "Exempt: owned by a township",
  "640": "Exempt: owned by a municipality",
  "645": "Exempt: owned by a metropolitan housing authority",
  "650": "Exempt: owned by a board of education",
  "660": "Exempt: owned by a park district",
  "670": "Exempt: owned by a private college or academy",
  "680": "Exempt: charitable (hospitals, homes for the aged and the like)",
  "685": "Exempt: church or other public worship",
  "690": "Exempt: graveyard, monument or cemetery",
  // Tax abatements
  "700": "Tax abatement: community urban redevelopment corporation",
  "710": "Tax abatement: community reinvestment area",
  "720": "Tax abatement: municipal improvement",
  "730": "Tax abatement: municipal urban redevelopment",
  "740": "Other tax abatement",
  // Public utility
  "800": "Agricultural land and improvements owned by a public utility other than a railroad",
  "810": "Mineral land and improvements owned by a public utility other than a railroad",
  "820": "Industrial land and improvements owned by a public utility other than a railroad",
  "830": "Commercial land and improvements owned by a public utility other than a railroad",
  "840": "Railroad real property used in operations",
  "850": "Railroad real property not used in operations",
  "860": "Railroad personal property used in operations",
  "870": "Railroad personal property not used in operations",
  "880": "Public utility personal property, other than a railroad's",
};

/** The residential bases whose last digit is the size of the tract. */
const TRACT_BASE: Readonly<Record<string, string>> = { "50": "Residential vacant land", "51": "Single family dwelling", "52": "Two family dwelling", "53": "Three family dwelling" };
const TRACT_SIZE: Readonly<Record<string, string>> = { "1": "0 to 9.99 acres", "2": "10 to 19.99 acres", "3": "20 to 29.99 acres", "4": "30 to 39.99 acres", "5": "40 or more acres" };

/** 511 -> "Single family dwelling, unplatted, 0 to 9.99 acres"; "" for a code the tract rule does not cover. */
function tractName(code: string): string {
  if (code.length !== 3) return "";
  const base = TRACT_BASE[code.slice(0, 2)];
  const size = TRACT_SIZE[code[2]];
  return base && size ? `${base}, unplatted, ${size}` : "";
}

let countyNames: Readonly<Record<string, string>> | null = null;

/**
 * A county whose parcel file carries its own name for each land-use code hands them over here,
 * once, before the app renders (main.tsx). Pass null to go back to the state's list alone.
 */
export function setCountyLandUseNames(names: Readonly<Record<string, string>> | null): void {
  countyNames = names;
}

/** True where the county has handed over its own names (the report then says whose words they are). */
export function hasCountyLandUseNames(): boolean {
  return countyNames !== null;
}

/** "510: Res-Single Family" -> ["510", "Res-Single Family"]; "510" -> ["510", ""]; anything else is its own code. */
function split(raw: string | number | null | undefined): [string, string] {
  const s = String(raw ?? "").trim();
  const m = /^(\d{3,4})\s*[:\-]\s*(.+)$/.exec(s);
  return m ? [m[1], m[2].trim()] : [s, ""];
}

/** The code itself, without a label the county's file printed after it: "510: Res-Single Family" -> "510". */
export function landUseCode(raw: string | number | null | undefined): string {
  return split(raw)[0];
}

/**
 * What a land-use code means: the county's own name where it gave one, else the state's, else the
 * tract-size rule, else the label the file printed after the number, else "". Never a guess: a
 * code nobody has named comes back empty.
 */
export function landUseName(raw: string | number | null | undefined): string {
  const [c, printed] = split(raw);
  if (!c) return "";
  return countyNames?.[c] ?? OHIO_LAND_USE[c] ?? (tractName(c) || (/custom code/i.test(printed) ? "" : printed));
}

/** For a parcel's details: "510, Single family dwelling"; the bare code where it has no name. */
export function landUseLabel(raw: string | number | null | undefined): string {
  const c = landUseCode(raw);
  const name = landUseName(raw);
  return name ? `${c}, ${name}` : c;
}
