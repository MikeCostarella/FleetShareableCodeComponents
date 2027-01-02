# parcels-core — vendored library

**Do not edit anything in this directory.** It is machine-managed: every file
here is a byte-identical copy shipped to all `*CountyParcels` repos, and a local
edit will be silently overwritten by the next sync — or, worse, survive as the
kind of hand-drift this library exists to end.

A fix belongs in the library, released as a new version, and swept to the fleet
through a Statehouse commit plan. See `Statehouse/design/parcels-core.md`.

## What is in here

Shared behaviour for the county parcel maps: boundary fetching and the county
mask, the parcel loader (plain array and chunk manifest), geometry, filtering,
formatting, CSV export, canvas rendering, and the shared hooks and types.

Also `scripts/vendor/parcels-core/` — the build-pipeline half.

Links into a parcels app (both read once, when the parcels load):

- `data/deepLink.ts` (1.11.0): `?q=<address or parcel #>&lat=&lon=` runs a search.
- `data/filterLink.ts` (1.12.0): `?class=agricultural&minacres=10` sets where the class, acreage and
  value filters start. The app calls `readFilterLink` and `startingClasses` in the effect that ticks
  the classes; a repo that vendors 1.12.0 without that App.tsx change simply ignores the link.

View tabs and reports (1.13.0), the first drawn components in the library:

- `data/viewLink.ts`: the tab and report address. `#/view/list`, `#/report/classes?sortedby=value&dir=down`,
  and the same with no `#` for Copy link (`?report=classes&sortedby=value&dir=down`). The app calls
  `adoptViewLink()` in `main.tsx` before it renders, and keeps its tab in the address with
  `parseViewHash` / `viewHash`. It leaves the two older links alone in the `?` part.
- `data/reports.ts`: what each report is and how its rows are worked out (by jurisdiction, class,
  land-use code, taxing district; highest value, largest, latest sales, not on the map). Built from
  the parcels the app's filters leave. No owner names.
- `data/filterWords.ts`: the filters in force, in words: one part per filter for the strip's chips,
  and one line for the note above a report.
- `components/ViewTabs.tsx`, `components/FilterStrip.tsx`, `components/ReportsView.tsx`,
  `components/views.css`: the tab bar, the fleet's filter strip (Filters button, search box, a chip
  per filter that is on, Copy link, Clear all; the button opens the app's slide-out Filters panel,
  because a county's jurisdictions do not fit inside a strip) and the Reports tab. They are here, not in each app, because they are the same in every county and
  88 hand copies would drift. They read only `COUNTY_NAME` and `HAS_VALUATION` from the app. The
  app passes in its parcels, its filters in words, the CSV switch, and what a row click does.
  A repo that vendors 1.13.0 without the App.tsx change is unaffected: nothing imports them.
- `components/FitCounty.tsx`: opens the map framed on the whole county for any window size (the
  fleet's FitOhio, for one county), in place of a fixed centre and zoom. Goes inside the app's
  MapContainer, which also takes `zoomSnap={0.25} zoomDelta={0.5}`.

1.13.1: `data/filterPoints.ts` keeps a parcel with a blank taxing district when "Unassigned" is
ticked. The Filters panel lists the blanks under that name, but the filter compared the raw blank,
so a county with some blank districts dropped those parcels with nothing filtered.

1.14.0: the Reports tab follows what the county's parcel file carries. `data/reports.ts`
(`dataHave`, `availableReports`) leaves out By class and By land-use code where no parcel has a
land-use code (each was a single row holding every parcel), as it already left out taxing districts,
values and sales, and its rankings drop the Class and Last sale columns where there is nothing to put
in them. `missingReports` says what is left out and why, and `components/ReportsView.tsx` shows that
as a note ("Not in X County's parcel data: land-use codes (By class, By land-use code); ...") with an
optional link to a county that has them (`missingExample`). Found on Columbiana, whose open GIS
publishes no Auditor figures. A county with every report shows no note and is unchanged.

1.14.1: a ranking row has no class-colour dot where the county has no land-use codes (every dot
was the same grey and meant nothing). Counties with codes are unchanged.

1.14.2: `data/boundaries.ts` no longer outlines a neighbouring city that only shares the county
line (Hudson, Stow and Reminderville on Portage; Irondale on Columbiana). Each outline vertex is
moved 30 m toward the place's Census internal point before it is tested against the county
(`straddlesCounty`), so vertices on the line fall outside; the 10% share is no longer applied, which
also brings back Salem on Mahoning. Checked against TIGERweb for the five upgraded counties.

1.14.3: `components/FilterStrip.tsx` takes `onHelp` and draws a round "?" that opens the app's
Help drawer, so help is one click away on every tab (right end of the row on a wide screen, first
row on a phone). The app drops its floating "?" from the map, and its floating search button, which
the strip's search box replaced. A repo that vendors 1.14.3 without passing `onHelp` is unchanged.

1.14.4: `data/loadPoints.ts` asks for parcels.json (and a chunked county's chunk files) as
`parcels.json?v=<the app's build stamp>`. The service worker answers that file from its saved copy
first, so after a data change a returning visitor saw the new app over the old list until the next
visit (Stark, 24 Dec 2026: build 9:15 PM, 202,600 parcels where the file had 202,595). A new build
now finds no saved copy under its address and fetches the list. Nothing to change in the app: it
already defines `__BUILD_TIME__` in vite.config.ts, and its `urlPattern` matches on the path. An
app that does not define `__BUILD_TIME__` asks for the plain address, as before.

1.14.5: a city that reaches into the county is outlined only where it is in the county. Fairfield
drew all of Columbus, Reynoldsburg and Canal Winchester, orange across half of Franklin County.
`data/boundaries.ts` gains `fetchBoundaryOutline`, the layer as the map draws it: a municipality
wholly in the county is unchanged, and one that crosses the line comes back as the pieces of its
outline inside the county (`outlineInCounty`; a MultiLineString, which is enough because the
outlines have no fill). `fetchBoundary` is unchanged and still returns whole polygons, for asking
which municipality a point is in. In the app: `components/BoundaryLayers.tsx` calls
`fetchBoundaryOutline` in place of `fetchBoundary`; an app that does not is unchanged. Checked on
Fairfield's saved TIGER shapes (Columbus's 18,168 vertices cut to 2 pieces in 7 ms); TIGERweb
itself is not reachable from the session, so the live result was checked on screen.

1.14.6: two things the live Henry app showed (26 Dec 2026). `data/liveLookupStatewide.ts`: the
dialog's Mailing line is an address, not a name. Some counties write the taxpayer's name into the
statewide `MailAddressAll` ahead of the address ("NAME | 875 MAIN ST ..."), and it went to the
Mailing line whole although the apps never show owner names; the part before the bar is dropped
(`mailingAddressOnly`). `data/reports.ts`: the sentence above By jurisdiction and By taxing
district says "with its parcels and acreage" where the county has no valuation, instead of
promising a market value the table does not show. Nothing to change in the app.

1.14.7: acreage follows the data, as market value already did (27 Dec 2026, the live Lucas app:
7 of 204,336 parcels carry an acreage). `data/format.ts`: `acres()` gives a dash for zero, which
is "no acreage on file", so the dialog, hover card and Parcels List stop printing "0 ac".
`data/reports.ts`: `DataHave.acres` is true when at least one parcel in a hundred has an acreage;
where it is false the Acres column leaves every report, Largest parcels is left out and named in
the "Not in this county's parcel data" note, and the sentence above By jurisdiction and By taxing
district no longer says "acreage". Counties with acreage are unchanged apart from the dash.

1.14.8: what a land-use code means (29 Dec 2026, the live Cuyahoga app's By land-use code report:
a column of bare numbers). `data/landUse.ts` holds the state's list in short words (Ohio
Administrative Code 5703-25-10) and the tract-size rule for the residential codes, and
`landUseName(code)` gives the name or "" for a code nobody has named (it reads a code with a
label printed after it, "510: Res-Single Family", as 35 counties' files have it). By land-use code gains a Use
column and each row says its code's meaning on hover (`ReportRow.tip`, which `ReportsView` shows
ahead of "what this row opens"). A county whose file carries its own names (Cuyahoga's four-digit
codes) calls `setCountyLandUseNames` in `main.tsx`; the report then says the words are the
Auditor's. The app's `PointDialog.tsx` puts the name beside the code. Also: the note for a
report the county lacks names what the file would need ("appear once the parcel file carries
taxing districts"), where it said "the County Auditor's figures" to counties that have them.

1.15.0: the fleet's visit counter (30 Dec 2026; none of the 88 parcels apps counted visits).
`data/count.ts` is the fleet's `lib/count.ts` (OhioPropertyTaxes and five others) with the name
worked out from `COUNTY_NAME`: a visit to Trumbull's app is counted as "/TrumbullCountyParcels" on
the one GoatCounter site, so the 88 counties can be told apart. Nothing from the address is sent
(a link into a parcels app carries an address and a position), no cookies, and only the published
site counts. The app calls `count()` once in `main.tsx`, after `adoptViewLink()`, and its Help says
so under "Your location". A repo that vendors 1.15.0 without that line counts nothing.

1.16.0: a parcel's state legislators (2 Jan 2027). `data/legislationLink.ts` builds the link into
the fleet's Ohio Legislation app for a parcel's point:
`legislationUrl(point, COUNTY_NAME)` -> `.../OhioLegislation/?at=<lat>,<lon>&for=Parcel <number>, <County> County`,
or null when the parcel has no coordinate. Each county's `components/PointDialog.tsx` shows a
"State Legislators" button after County Auditor when it returns a link (added to all 88 by
Statehouse `scripts/add-legislators-button.py`). A repo that vendors 1.16.0 without the button
simply does not offer the link.

1.17.0: a parcel's property taxes (2 Jan 2027). `data/propertyTaxLink.ts` builds the link into the
fleet's Ohio Property Taxes app for a parcel's point:
`propertyTaxUrl(point, COUNTY_NAME)` -> `.../OhioPropertyTaxes/#/at/<lat>,<lon>?home=<value>&owner=0&class=2&for=Parcel <number>, <County> County`,
or null when the parcel has no coordinate. `home` (with `owner=0`) is sent only where the county's
file has the Auditor's figures (45 of the 88) and the parcel is taxed in the ordinary way;
`propertyTaxValue(point)` is that value, or null. It is the market value, or the assessed value
divided by 0.35 where that is clearly lower (farmland in CAUV). `class=2` goes with mineral,
industrial, commercial and public utility parcels. The app finds the taxing district from the
point; the file's own taxing district is a local name or code and is not used. Each county's
`components/PointDialog.tsx` shows a "Property Taxes" button after State Legislators when it
returns a link, and its hover text says whether the estimate is run on the parcel's value. A repo
that vendors 1.17.0 without the button simply does not offer the link.

## What is NOT in here

Everything county-specific, which the app keeps:

- `src/config/county.ts` — name, FIPS, EPSG zone, valuation flag, statewide-key
  format. The library reads this and nothing else from the app, by relative
  path, and that is the entire seam.
- `src/config/contact.ts`, `src/data/mapsLink.ts` — county contact details and
  the Auditor deep-link.
- `src/data/parcelLookup.ts`, `src/data/parcelGeometry.ts` — the two live-source
  seams. The library ships the implementations (`liveLookupStatewide`,
  `liveLookupNone`, `liveGeometryStatewide`, `bakedGeometrySource`); these two
  files are where the county *picks* one, or writes its own against the
  contract in `data/liveLookup.ts` / `data/liveGeometry.ts`. Adams writes its
  own for both — its Auditor record shares three fields out of fifteen with the
  statewide one, and its polygons join on `PIN` rather than `LocalParcelID`,
  which is why both contracts are generic over the record and property shapes.
- `src/data/loadPoints.ts` — only when the county publishes columns the shared
  `Parcel` does not carry. The county wraps the library's loader with an
  `extend` callback and declares its own record type (Adams: `AdamsParcel`,
  adding census tract, food-desert flag and PIN). App code then imports that
  type — `import type { AdamsParcel as Parcel } from "../data/loadPoints"` —
  so the county's own fields are visible end to end. Counties with nothing
  extra import the library's loader and `Parcel` directly.

## Importing

Relative paths, both directions. App code reaches into the library:

```ts
import { loadPoints } from "./vendor/parcels-core/data/loadPoints";
import type { Parcel } from "./vendor/parcels-core/types/point";
```

and the library reaches back out for the four county constants:

```ts
import { AREA_BBOX, COUNTY_FIPS } from "../../../config/county";
```

**There are no path aliases, and there is no alias config to add.** An earlier
draft used `@core/*` and `@county/*` declared in `tsconfig.json` (`paths`) and
`vite.config.ts` (`resolve.alias`). That was abandoned: it pulled in
`@types/node` for `node:url` in the Vite config, and it meant two more files to
keep in step across 88 repos — two more chances for a sweep to half-land. If
you are migrating a county and looking for the alias configuration, stop; it
does not exist and adding it will only diverge that repo from the fleet.

## Tests

The suites ship with the code they cover and run from the app's own
`npm test`. They are what decides which behaviour is correct when versions
disagree — several encode bugs that cost real debugging time (the Greene
sliver, the 129-pins ring winding, the Delaware envelope).

## County names in comments

Comments throughout this library name specific counties — Greene's 243 sliver
parcels, Delaware's 129 misplaced pins, Franklin's 112 MB array that forced
chunking. Those are **provenance, not configuration**: they record where a
behaviour was discovered and what it cost, which is why the behaviour has
survived. Leave them.

What must never appear is a county name the code *acts* on. Those all come from
`config/county.ts`, and there are exactly five: `COUNTY_NAME`, `COUNTY_FIPS`,
`AREA_BBOX`, `HAS_VALUATION`, `STATE_PARCEL_KEY`.

`STATE_PARCEL_KEY` is the newest and the one most likely to be got wrong. It
says how this county's parcel number must be written in a statewide
`LocalParcelID='...'` WHERE clause — `"as-stored"`, `"stripped"`, or
`"not-applicable"` for the counties that never query that service. Every county
compiles `data/statewideLayer.ts` whether or not it calls it, which is why even
Adams declares the field. Settle it with one live query per format; a wrong
value does not throw, it returns nothing, which is indistinguishable from a
parcel with no statewide record. Four counties shipped that way before the
August 2026 sweep.
