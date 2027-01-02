# Data Sourcing Playbook — {{COUNTY}} Health Access Map

How every dataset in this app is sourced, extracted, converted, and refreshed.
Use this when adding a new overlay, refreshing an existing one, or handing the
project to someone else.

## Guiding principles

A few conventions hold across every dataset here. Understanding them up front
makes the per-dataset sections below shorter.

**Build-time snapshots over runtime fetches.** Wherever a data source is large,
slow, or unreliable, we fetch and reshape it *once* with a Node script, commit
the resulting JSON to `react-app/public/data/`, and have the app read that
static file at runtime. This keeps the deployed app fast and resilient — it
keeps working even when the upstream GIS server is down for maintenance. The CDC
PLACES and USDA food-access overlays both work this way. The one deliberate
exception is life expectancy, which fetches tract polygons from the Census
TIGERweb service at runtime (its data values are bundled in the source code).

**Census tract is the common join key.** The health-related overlays (life
expectancy, CDC PLACES, food access) are all keyed on the 11-digit census-tract
GEOID (e.g. `{{FIPS}}000100`: state `39` = Ohio, county `{{FIPS3}}` = {{COUNTY}}, tract
`000100`). This is what lets the unified hover tooltip line them up. The poverty
overlay is the exception — it is keyed by *jurisdiction* (city/village/township),
not tract, because that is how the underlying ACS table was assembled.

**Tract vintage matters.** Census tract boundaries were redrawn between the 2010
and 2020 censuses. CDC PLACES (2024 release) uses 2020 tracts; the USDA 2019
Atlas and the CDC/NCHS USALEEP life-expectancy file use 2010 tracts. When two
datasets of different vintage are joined, a handful of edge tracts will not line
up. This is expected, not a bug — document it in the relevant legend rather than
trying to force a match.

**Filter {{COUNTY}} by FIPS prefix, not by name.** Source files spell the county
inconsistently ("{{COUNTY}}" vs "{{COUNTY}} County"). The reliable filter is the
GEOID/tract FIPS prefix `{{FIPS}}`. Use `CensusTract LIKE '{{FIPS}}%'` or
`startswith('{{FIPS}}')` — never an exact name match on a State/County text column.

**ArcGIS returns errors as HTTP 200.** Esri/ArcGIS REST services return query
errors inside a `200 OK` body as `{"error": {...}}`. Every fetch against an
ArcGIS endpoint must check the parsed payload (look for `.features` or an
`.error` key), never rely on `response.ok` alone. A "silent 400" is almost
always a bad field name in `outFields` or the `where` clause.

**Inspect the schema before querying.** ArcGIS layer order and field names drift
between releases. Before pulling data, hit the service root (`?f=json`) to find
the right layer by name, and the layer metadata (`/{id}?f=json`) to confirm the
exact field names. Scripts here do this automatically and fail loudly with the
available field list if something is missing.

## Repository layout for data

```
{{REPO}}/
├── Data/                      # Raw + extracted source files (build inputs)
│   ├── {{COUNTY}}FoodAccess2019.csv         # committed: small extract
│   ├── FoodAccessResearchAtlasData2019.xlsx   # NOT committed (83 MB)
│   └── ...
├── Documents/                 # This playbook and other docs
└── react-app/
    ├── public/data/           # Committed snapshots the app reads at runtime
    │   ├── {{county}}.json       # provider/facility records
    │   ├── placesData.json     # CDC PLACES tract snapshot
    │   └── foodAccessData.json # USDA food-desert snapshot
    ├── scripts/               # Node conversion/snapshot scripts
    │   ├── convert-places.mjs
    │   ├── convert-food-access.mjs
    │   └── assign-jurisdictions.mjs
    └── src/data/              # Bundled data + per-dataset lookups/colors
```

**`.gitignore` note:** large raw source downloads (e.g. the 83 MB national USDA
workbook) stay out of git via `Data/*.xlsx`. Commit the *small extracts* you
derive from them — those are the reproducible build inputs.

**Where scripts run from:** all conversion scripts live in `react-app/scripts/`
and are run from the `react-app/` directory. Scripts that read repo-root sources
reach up one level (`../Data/...`). Scripts that read or write app data use
`public/data/...`.

---

## Dataset 1 — Provider / facility records

The core dataset: the care facilities plotted as markers.

- **Source:** Ohio Department of Health OneSource provider data
  (`Facility_Lookup.csv`-style export), narrowed to {{COUNTY}} County and
  organized by facility type and the services each location offers.
- **App file:** `react-app/public/data/{{county}}.json`
- **Loaded by:** `src/data/loadResources.ts` — the single seam between the app
  and its data. To move to a live API later, only this function changes.

### Health centers (FQHC) checked against HRSA

The state file's category alone does not say reliably which sites are federally
qualified health centers, so `scripts/convert-providers.mjs` carries three short
lists checked against HRSA's own site list: the "Health Center Service Delivery
and Look-Alike Sites" file at https://data.hrsa.gov/data/download (the list
behind https://findahealthcenter.hrsa.gov/). `HRSA_FQHC` retypes state records that are HRSA sites, `HRSA_NOT_LISTED`
retypes records the state calls an FQHC at an address HRSA does not list, and
`HRSA_ADDITIONS` adds HRSA sites the state file has no record for. Re-check the
three lists whenever the provider file is refreshed.

### Jurisdiction assignment (post-processing step)

Each provider is tagged with the {{COUNTY}} County jurisdiction (city / village /
township) it falls in, by point-in-polygon against the committed boundary
file. This drives the City filter.

- **Script:** `scripts/assign-jurisdictions.mjs`
- **Reads/writes:** `public/data/{{county}}.json` in place (idempotent — safe to
  re-run; it re-assigns every record).
- **Boundary source:** `public/data/{{county}}-boundaries.json`, the Census
  TIGER/Line outlines (places for cities and villages, county subdivisions for
  townships) taken from the fleet's OhioJurisdictions county file
  (`OhioJurisdictions/react-app/public/data/counties/{{county}}.json`) and
  reshaped to `{ NAME, type }`. No county GIS server is involved.
- **Run:**
  ```bash
  cd react-app
  npm run assign-jurisdictions
  ```
- **Canonical jurisdiction list:** `src/data/jurisdictions.ts` (the fixed
  universe of {{N_TOTAL}} jurisdictions: {{N_CITIES}} cities, {{N_VILLAGES}} villages, {{N_TOWNSHIPS}} townships; drives the filter options even when a
  jurisdiction has zero providers).

---

## Dataset 2 — Poverty rate (choropleth overlay)

- **Source:** American Community Survey (ACS) 5-year estimates, poverty rate by
  jurisdiction.
- **Keyed by:** jurisdiction name (UPPERCASE), **not** census tract. Township
  figures are "remainder of township" where a city/village/CDP is carved out.
- **App file:** `src/data/povertyData.ts` — the rates, tiers, labels, and notes
  are hand-curated in this source file (small, stable dataset).
- **Geometry:** reuses the committed boundary file described under the
  jurisdiction assignment above, drawn by
  `src/components/PovertyLayer.tsx`.
- **Refresh procedure:** when new ACS estimates are released, update the `rate`
  / `tier` / `note` fields in `povertyData.ts`. Pull figures from
  [data.census.gov](https://data.census.gov) — table **S1701** (Poverty Status)
  for the relevant places and county subdivisions in {{COUNTY}} County (Ohio,
  county FIPS {{FIPS}}). No script needed; it is a direct source-file edit.

Because poverty is jurisdiction-shaped while the other overlays are tract-shaped,
it sits in its own bottom-left legend and is **not** part of the unified tract
hover tooltip.

---

## Dataset 3 — Life expectancy (choropleth overlay)

- **Source:** CDC/NCHS **USALEEP** (U.S. Small-area Life Expectancy Estimates
  Project), 2010–2015, by census tract.
- **Vintage:** 2010 census tracts.
- **App file:** `src/data/lifeExpectancyData.ts` — the per-tract values
  (`le`, confidence interval, standard error) are bundled directly in the source
  as a `Record<GEOID, …>`. This is small and static, so it lives in code.
- **Geometry (runtime fetch — the one exception to the snapshot rule):** tract
  polygons are fetched at runtime from the Census **TIGERweb** ArcGIS service:
  - Generalized: `https://tigerweb.geo.census.gov/arcgis/rest/services/Generalized_ACS2024/Tracts_Blocks/MapServer/1/query`
  - Precise: `https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Tracts_Blocks/MapServer/0/query`
  - Filtered to STATE `39`, COUNTY `155`; `outFields=GEOID,TRACT`, `outSR=4326`,
    `f=geojson`.
  - Values join to polygons by 11-digit GEOID. A tract with no matching current
    TIGERweb polygon simply won't render.
- **Refresh procedure:** USALEEP is a one-time historical release and is not
  regularly updated. To swap in a newer life-expectancy source, replace the
  `LE_DATA` record in `lifeExpectancyData.ts`, keyed by GEOID.

> **Future improvement:** consider converting this to the build-time snapshot
> pattern (like PLACES) so the tract geometry is committed rather than fetched
> live from TIGERweb on every load.

---

## Dataset 4 — CDC PLACES health measures (choropleth overlay)

Six toggleable measures: uninsured, no routine checkup, no dental visit (access)
and diabetes, obesity, high blood pressure (chronic conditions).

- **Source:** CDC **PLACES** "Local Data for Better Health" — model-based
  estimates for 40 measures at county / place / tract / ZCTA levels.
- **Vintage:** 2020 census tracts (2024 release).
- **Service (ArcGIS FeatureServer, public, no auth):**
  `https://services3.arcgis.com/ZvidGQkLaDJxRSJ2/arcgis/rest/services/PLACES_LocalData_for_BetterHealth/FeatureServer`
- **Script:** `scripts/convert-places.mjs`
- **Output:** `public/data/placesData.json` (one feature per {{COUNTY}} tract; this JSON is
  also the **shared tract-polygon source** reused by the food-access layer and
  the unified hover).

### Important schema note (wide-format)

The PLACES tract layer is **wide-format**: one row per tract, with each measure
as its own column suffixed `_CrudePrev` (e.g. `ACCESS2_CrudePrev`,
`DIABETES_CrudePrev`). There is **no** `MeasureId` / `Data_Value` long-format
pair on this layer. We use **crude prevalence** (`_CrudePrev`), not
age-adjusted — the right choice for a local access map where you want each
tract's actual observed rate.

The six source columns: `ACCESS2_CrudePrev`, `CHECKUP_CrudePrev`,
`DENTAL_CrudePrev`, `DIABETES_CrudePrev`, `OBESITY_CrudePrev`, `BPHIGH_CrudePrev`.

### Procedure

The script auto-discovers the census-tract layer by name, confirms the expected
columns exist (failing loudly with the field list if not), filters with
`TractFIPS LIKE '{{FIPS}}%'`, pages through the 2000-record cap, and writes one
feature per tract with the six measures as clean-keyed properties.

```bash
cd react-app
node scripts/convert-places.mjs
```

Expect the console to print `convert-places v2 (wide-format) starting...`, the
confirmed columns, one fetch of ~54 rows, and `Wrote …/placesData.json`. Commit
the regenerated JSON.

- **App files:** `src/data/placesData.ts` (measures, color ramp, lookup,
  legend), `src/components/PlacesLayer.tsx` (fill),
  `src/components/PlacesControls.tsx` (legend + measure picker).

---

## Dataset 5 — USDA food deserts (categorical overlay)

A single binary "food desert" classification per tract.

- **Source:** USDA ERS **Food Access Research Atlas**, 2019.
  - Download page: <https://www.ers.usda.gov/data-products/food-access-research-atlas/download-the-data>
  - **Do not use the live ERS REST service** — it is unreliable (frequent ArcGIS
    maintenance outages). Use the static spreadsheet download.
- **Vintage:** 2010 census tracts.
- **Flag we surface:** `LILATracts_1And10` — low-income **and** low-access at
  1 mile (urban) / 10 miles (rural), the standard "food desert" definition.
  Value `1` (food desert) or `0` (not).

### Procedure — Step A: extract the {{COUNTY}} subset

The national workbook is ~83 MB and 72,531 rows; we do **not** commit it. Extract
just {{COUNTY}}'s tracts to a small CSV (committed as the reproducible build input).

1. Download `FoodAccessResearchAtlasData2019.xlsx` to `Data/` (stays gitignored).
2. The data lives on the sheet **"Food Access Research Atlas"**.
3. Filter rows where `CensusTract` starts with `{{FIPS}}`.
4. Keep the identity + flag columns (at minimum `CensusTract`, `State`, `County`,
   `Urban`, `Pop2010`, `LowIncomeTracts`, `LILATracts_1And10`, and the related
   distance/vehicle flags + low-access population counts for context).
5. Save as `Data/{{COUNTY}}FoodAccess2019.csv` (~7 KB) and **commit it**.

This extract can be produced with a few lines of pandas (`read_excel` →
`startswith('{{FIPS}}')` filter → `to_csv`) or any spreadsheet tool. The committed
CSV is what the conversion script reads.

### Procedure — Step B: build the snapshot

```bash
cd react-app
node scripts/convert-food-access.mjs
```

- **Script:** `scripts/convert-food-access.mjs`
- **Reads:** `../Data/{{COUNTY}}FoodAccess2019.csv` (the extract) **and**
  `public/data/placesData.json` (reused for tract geometry — no second geometry
  source, no USDA REST dependency).
- **Writes:** `public/data/foodAccessData.json`.
- The script joins the food-desert flag onto the PLACES tract polygons by GEOID.

### Expected vintage mismatch

USDA's 2019 Atlas is 2010-tract vintage; the PLACES polygons are 2020-vintage.
The conversion script prints how many USDA tracts matched a polygon, which
USDA tracts have none, and how many PLACES tracts have no USDA row. Record the
county's figures here after running it. This is
the documented vintage difference — the food-access legend notes it for users.

- **App files:** `src/data/foodAccessData.ts` (categorical colors, lookup,
  legend), `src/components/FoodAccessLayer.tsx` (fill),
  `src/components/FoodAccessControls.tsx` (legend with vintage note).

---

## How the overlays combine at runtime

- The three tract overlays (life expectancy, PLACES, food access) share the
  2020-vintage tract polygons from `placesData.json` and join by GEOID.
- `src/components/TractHoverLayer.tsx` owns a single transparent interactive
  surface over those tracts and builds **one** hover tooltip with a row per
  *active* overlay. The individual fill layers paint color but bind no tooltip.
- The bottom-right overlay legends stack vertically
  (`src/components/LegendStack.module.css`) so they never overlap.
- Poverty (jurisdiction-shaped) stays separate: its own bottom-left legend, not
  in the tract hover.

---

## Adding a new overlay — checklist

1. **Identify the source and key.** Is it tract-keyed (joins to the shared
   polygons) or jurisdiction-keyed (like poverty)? Note the tract vintage.
2. **Prefer a build-time snapshot.** Write a `convert-<name>.mjs` in
   `react-app/scripts/` that fetches/reads the source, filters to {{COUNTY}}
   (`{{FIPS}}` prefix), reshapes, and writes `public/data/<name>Data.json`.
   - For ArcGIS sources: discover the layer by name, confirm fields via
     `?f=json`, guard on `.features`/`.error`, page the record cap.
   - For tract-keyed data: reuse `placesData.json` geometry by GEOID rather
     than fetching polygons again.
3. **Add a data module** `src/data/<name>Data.ts`: colors/ramp, lookup, legend,
   and a `<NAME>_DATA_URL` using `import.meta.env.BASE_URL`.
4. **Add the layer** `src/components/<Name>Layer.tsx`: own pane below markers
   (poverty 340 < placesFill 341 < le 342 < foodAccess 343 < hover 590 <
   markers 600), `interactive: false` (the unified hover handles tooltips).
5. **Add a legend** `src/components/<Name>Controls.tsx`; place it inside the
   bottom-right legend stack in `App.tsx`.
6. **Wire the four points:** `App.tsx` (state + render + props),
   `ResourceMap.tsx` (render the layer + feed the hover), `LayersPanel.tsx`
   (toggle row), `LayersPanel.module.css` (toggle dot color).
7. **If tract-keyed, add it to the unified hover** (`TractHoverLayer.tsx`).
8. **Verify:** `npm run typecheck` → `npm run build` → `npm run dev`. Toggle the
   layer, sanity-check a known tract's value against the tooltip, confirm
   markers still take clicks.
9. **Document the vintage/coverage caveats** in the legend and update this
   playbook.

---

## Quick reference — refresh commands

```bash
# All run from the react-app/ directory.

# Re-assign provider jurisdictions (after updating {{county}}.json)
npm run assign-jurisdictions

# Rebuild CDC PLACES snapshot
node scripts/convert-places.mjs

# Rebuild USDA food-desert snapshot (after re-extracting the CSV to ../Data/)
node scripts/convert-food-access.mjs

# Poverty + life expectancy: edit src/data/povertyData.ts /
# src/data/lifeExpectancyData.ts directly (no script).

# Always finish with:
npm run typecheck && npm run build
```

---

## Source directory

| Dataset | Source | Access | Vintage | App data |
|---|---|---|---|---|
| Providers | ODH OneSource | CSV export | current | `public/data/{{county}}.json` |
| Poverty | ACS 5-yr 2020–2024 (table B17001) | data.census.gov | current | `src/data/povertyData.ts` |
| Life expectancy | CDC/NCHS USALEEP 2010–2015 | bundled; TIGERweb geometry | 2010 tracts | `src/data/lifeExpectancyData.ts` |
| Health measures | CDC PLACES (2024) | ArcGIS FeatureServer | 2020 tracts | `public/data/placesData.json` |
| Food deserts | USDA FARA 2019 | xlsx download | 2010 tracts | `public/data/foodAccessData.json` |
| Boundaries | Census TIGER/Line via OhioJurisdictions | committed file | current | `public/data/{{county}}-boundaries.json` |

*Last updated: keep this date current when the playbook changes — January 2027.*
