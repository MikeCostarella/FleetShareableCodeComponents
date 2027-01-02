/**
 * This county's own settings. health-access-core never writes this file:
 * everything the shared app needs to know about the county that is not data
 * lives here. (The county's data is in public/data/ and in the three files
 * src/data/jurisdictions.ts, povertyData.ts and lifeExpectancyData.ts.)
 */

/** Where the map opens: the middle of the county's box. Move it if the
 *  providers cluster somewhere else. */
export const MAP_CENTER: [number, number] = {{CENTER}};

/** Opening zoom. 11 shows the whole county on a desktop window. */
export const MAP_ZOOM = 11;

/** The county's extent (WGS84). "Locate me" zooms in close inside this box and
 *  frames the whole county together with the user outside it. */
export const COUNTY_BOUNDS = {{BOUNDS}};
