/**
 * county-providers.mjs
 *
 * This county's own inputs to scripts/convert-providers.mjs. health-access-core
 * never writes this file. It holds what has to be checked by hand for the
 * county: the coordinate box, known bad coordinates, and the three lists that
 * reconcile the state file with HRSA's health center sites.
 */

/** LOCATIONCOUNTY value in the ODH OneSource export. */
export const COUNTY = "{{COUNTY_UPPER}}";

// A generous box around the county. Source rows outside it are dropped as
// corrupt coordinates (e.g. lng accidentally = lat).
export const COORD_BOX = {{BOX}};

// Known bad source coordinates in the ODH OneSource export, corrected by hand.
// Keyed by BUSINESSNAME (as it appears in the CSV). None found yet.
export const COORD_CORRECTIONS = {};

// Federally qualified health centers, per HRSA's own list of health center
// sites (the "Health Center Service Delivery and Look-Alike Sites" file at
// https://data.hrsa.gov/data/download, the list behind
// https://findahealthcenter.hrsa.gov/). NOT YET CHECKED for this county: until
// it is, the FQHC type is whatever the state file's category says.
// Keys are BUSINESSNAME + "|" + LOCATIONADDRESSLINE1, upper case.

// State records that are HRSA sites: typed FQHC. A Set of keys, or a Map of
// key -> { flagsAs, keepSpecialty } for a record that needs it.
export const HRSA_FQHC = new Set([]);

// Filed by the state as an FQHC at an address HRSA does not list:
// key -> the type to show instead.
export const HRSA_NOT_LISTED = new Map([]);

// HRSA sites the state file has no record for:
// { name, addr, city, zip, lat, lng, phone, flagsAs }.
export const HRSA_ADDITIONS = [];
