# parcel-tidy

The parts every county's `react-app/scripts/tidy-parcels.mjs` has in common: the repairs a
county's parcel list (`public/data/parcels.json`) needs after it comes out of a county or
statewide GIS layer. Plain ESM, no dependencies. A build-script library, like `address-match`.

Three faults turn up again and again, and one function answers each:

| Fault | Function |
|---|---|
| A parcel listed once per piece of land, often with the whole parcel's acreage on every row | `onePerParcel(rows, options)` |
| A jurisdiction that is another county's, a code, nothing, or in the Census spelling ("Lima city") | `loadCounty(path, options)`: `isOurs`, `spell`, `jurisdictionAt`, `nearest`; `tallyDistrict` and `namedByDistrict` |
| A position in another county | `takeOffMap(row, county, metres)` |

`tidyFile` and `runIfMain` are the "run it on the existing file" half of a county script.

```js
import { onePerParcel, loadCounty, isLocated, takeOffMap, tidyFile, runIfMain } from "./vendor/parcel-tidy/parcelTidy.mjs";

const county = loadCounty(BOUNDARIES_PATH, { countyFips: "39117" });
const { parcels, dropped } = onePerParcel(rows, { ignore: ["g", "fd", "j"], positionKeys: ["c", "g", "fd"] });
for (const p of parcels) {
  const found = isLocated(p) ? county.jurisdictionAt(p.y, p.x) : null;
  if (found) p.j = found;
  takeOffMap(p, county, 1000);
}
```

## What stays in the county's script

The library decides nothing about a county. Each county's `tidy-parcels.mjs` says:

- **Which keys follow from the position** (`ignore`), and so must be left out when two rows are
  compared: a census tract, a fire district, a jurisdiction read off the position, the locality
  on the end of an address (`normalise`).
- **Whether rows with no owner, acreage or value are repeats** (`collapseBare`). Usually they are
  outlines whose "numbers" are labels ("RR ROW", "Vacated") and are kept. In Lake they are
  condominium common land listed once per piece, and are collapsed.
- **How a misfiled parcel is named.** Four ways are in use: the taxing district's own words
  (Stark, Holmes), what a district code's parcels agree on (Morrow, Knox: `namedByDistrict`), the
  position (Lake, Morrow, Jefferson: `jurisdictionAt`), and the jurisdiction it touches
  (Jefferson: `nearest`).
- **Whether a jurisdiction already in the file is believed.** Stark, Holmes, Lake and Knox never
  change one that is the county's own. Morrow and Jefferson re-file every located parcel by
  position. Before doing that in a county with a city, compare the two: in Knox they disagree on
  about 130 parcels around Mount Vernon, and nothing says which is right.

`Data/jurisdiction-boundaries.json` in each app is a copy of the OhioJurisdictions app's file for
the county (`public/data/counties/<county>.json`). It can leave out a municipality that only
reaches into the county (Utica in Knox, Galion in Morrow): pass those as `alsoOurs`.

1.1.0 (25 Dec 2026) adds `spell(j)`: the fleet's spelling of a jurisdiction whatever its case, for
the counties built from the statewide GeoPackage, whose jurisdictions arrive as "Lima city" and
"Bath township". First used by Allen.

## Consumers

Stark, Holmes, Lake, Morrow, Knox, Jefferson and Allen `*CountyParcels` (25 Dec 2026). Moving them onto
the library was checked by running each county's old script and its new one on the same data:
identical output and identical report in all six.

Source of truth: `FleetShareableCodeComponents/parcel-tidy/src`. Vendored into
`react-app/scripts/vendor/parcel-tidy` with
`python scripts\sync-shared-code.py --lib parcel-tidy --apply`. A county opts in by having that
folder.
