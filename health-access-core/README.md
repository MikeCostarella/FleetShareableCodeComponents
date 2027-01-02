# health-access-core

The shared code of the `<County>CountyHealthAccess` apps ("Access to Care":
a map, list and reports of a county's health care providers over poverty,
life-expectancy, CDC PLACES and food-access layers).

Like voters-core, and unlike parcels-core, health-access-core **is the app**:
`files/` mirrors a Health Access repo's root, and the sweep renders each file
into each repo with the county's names filled in. What a county keeps for
itself is listed in `files/react-app/HEALTH-ACCESS-CORE.md` (which ships
inside every app) and in `COUNTY_OWNED_PREFIXES` in
`Statehouse/scripts/health_access_core.py`.

Built 1 January 2027 from ColumbianaCountyHealthAccess as it stood that day.

## Who is on it

A repo is a sweep target only if the Statehouse manifest gives it
`"appKind": "Healthcare"` **and** it holds `react-app/health-access-core.json`.
That file is the opt-in. Without it the sweep names the repo as "not on the
core" and never writes to it.

| Repo | On the core |
|---|---|
| ColumbianaCountyHealthAccess | yes (the first, 1.0.0) |
| MahoningCountyHealthAccess | yes (1.1.0; keeps its own root .gitignore) |
| AshtabulaCountyHealthAccess | yes (1.1.0; keeps its own root .gitignore) |
| LucasCountyHealthAccess | yes (1.2.0; the first county scaffolded from the core) |
| TrumbullHealthAccessMap | **no, and not planned**: it is the Trumbull County Combined Health District's own app. Do not opt it in without Mike saying so. |

To opt a repo in: bring its county-owned files to the shape the library
expects (`src/config/county.ts`, `scripts/county-providers.mjs`), create
`react-app/health-access-core.json` holding `{ "exclude": [] }`, run the sweep
in report mode and read every file it would change before `--apply`. Then
rebuild the county's provider file and confirm it is byte-identical.

## A new county

```powershell
cd C:\projects\Statehouse; python scripts\new-county-health-access.py Lucas --dry-run
cd C:\projects\Statehouse; python scripts\new-county-health-access.py Lucas
```

The scaffold renders `files/`, fills the county's own files from `templates/`
(map centre and box, jurisdictions and boundaries from OhioJurisdictions, empty
poverty and life-expectancy data, blank HRSA lists), copies the statewide
provider export, cuts the USDA extract, builds the provider file, draws a
stand-in link preview, runs `git init` and registers the repo in the Statehouse
manifest, MyWebSite and OhioCounties. It prints what is still to do by hand:
CDC PLACES, life expectancy, poverty, the HRSA check.

`templates/` is used once, by the scaffold. The sweep never reads it.

## Placeholders

Text files may use these, replaced exactly (so JSX `style={{ }}` and Actions
`${{ }}` are untouched):

| Token | Columbiana | Van Wert |
|---|---|---|
| `{{COUNTY}}` | Columbiana | Van Wert |
| `{{COUNTY_UPPER}}` | COLUMBIANA | VAN WERT |
| `{{county}}` | columbiana | vanwert |
| `{{SLUG}}` | columbiana | van-wert |
| `{{REPO}}` | ColumbianaCountyHealthAccess | VanWertCountyHealthAccess |
| `{{FIPS}}` | 39029 | 39161 |

`{{county}}` names the data files (`public/data/{{county}}.json`,
`{{county}}-boundaries.json`); `{{SLUG}}` is the OhioCounties hub's county
slug; `{{FIPS}}` comes from the manifest's `countyFips`. `.png` files are
copied as they are.

**County names in comments.** A comment that records where something was
observed keeps the real county's name: it is provenance, true in every copy.
Use a placeholder only where the comment is about *this* app's county.

**No agency names.** The header reads "{{COUNTY}} County, Ohio". The library
never names a health department or district; none of these apps is an agency's
publication unless that agency has taken it on.

## Making a change

1. Edit under `health-access-core/files/`.
2. Bump `VERSION` (patch for a fix, minor for new behaviour).
3. Commit and push this repo.
4. Sweep from Statehouse, report first:
   ```powershell
   cd C:\projects\Statehouse; python scripts\sync-shared-code.py --lib health-access-core
   cd C:\projects\Statehouse; python scripts\sync-shared-code.py --lib health-access-core --apply
   ```
5. Type-check and build one swept app, then commit the changed repos through
   Statehouse UI. Do not use "[skip ci]": the change reaches users only on a
   redeploy.

## Versions

- **1.3.1** - repeat license rows also merge on name, type and street address (suite included), for rows the state geocoded to different spots.

- **1.3.0** (1 Jan 2027): the Layers panel stays on the map and collapses with a chevron;
  `scripts/build-tract-crosswalk.mjs` and the carry-over of life expectancy and food access
  from 2010 tracts onto 2020 tracts; nameless state records get a label; near-repeat license
  rows merge into one pin (ids of the remaining records do not move); the tract hover writes
  tract numbers as the reports do.
- **1.2.0** (1 Jan 2027): `scripts/convert-life-expectancy.mjs` fills a county's life
  expectancy from data.cdc.gov; `templates/` and Statehouse's
  `new-county-health-access.py` scaffold a new county. LucasCountyHealthAccess created.
- **1.1.0** (1 Jan 2027): `HRSA_FQHC` in a county's `county-providers.mjs` may be a Map of
  key -> `{ flagsAs, keepSpecialty }` as well as a plain Set, so Mahoning and Ashtabula
  rebuild their provider files byte for byte. Mahoning and Ashtabula opted in.
- **1.0.0** (1 Jan 2027): first release, from ColumbianaCountyHealthAccess.

There is no test suite here yet. The check is each app's own
`npx tsc --noEmit` and `npm run build`.
