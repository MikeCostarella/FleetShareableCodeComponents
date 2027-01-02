# This app is built on health-access-core

Most of this repo is **rendered** from
`C:\projects\FleetShareableCodeComponents\health-access-core` by
`Statehouse\scripts\sync-shared-code.py --lib health-access-core`. The next sweep
overwrites any edit made here to a library file, so change shared code in the
library, bump its `VERSION`, and sweep.

`react-app/health-access-core.json` records the library version swept in. A
library file this county must keep its own version of is listed there under
`"exclude"`; the sweep then leaves it alone.

## What belongs to this county (the sweep never writes these)

| File | What it holds |
|---|---|
| `react-app/src/config/county.ts` | where the map opens, the opening zoom, the county's box for "Locate me" |
| `react-app/src/data/jurisdictions.ts` | the county's cities, villages and townships |
| `react-app/src/data/povertyData.ts` | ACS poverty by place and township (typed in from data.census.gov) |
| `react-app/src/data/lifeExpectancyData.ts` | CDC/NCHS life expectancy by tract (its `LE_DATA` line is filled by `scripts/convert-life-expectancy.mjs`) and the county code in the tract query |
| `react-app/scripts/county-providers.mjs` | the county name in the state file, the coordinate box, known bad coordinates, the three HRSA health center lists |
| `react-app/public/data/*` | providers, boundaries, CDC PLACES and food-access snapshots |
| `react-app/public/og-image.png` | the link-preview picture |
| `Data/` | the statewide provider export and the county's USDA extract |
| `README.md`, `CLAUDE.md`, `react-app/README.md`, `react-app/CHANGES.md`, `Documents/PLAYBOOK-data-sources.md` | this county's own notes |
| `react-app/src/vendor/basemaps/` | swept separately by `--lib basemaps` |

Everything else under `react-app/src` and `react-app/scripts`, plus
`index.html`, `vite.config.ts`, `package.json`, the deploy workflow,
`scripts/convert-places.mjs`, `scripts/convert-life-expectancy.mjs` and
`Documents/USER-MANUAL.md`, is the library's.

## Rebuilding the county's data

PowerShell on lvp-01 (the first two need the CDC servers, which the session
shell cannot reach):

```powershell
cd C:\projects\{{REPO}}; node scripts\convert-places.mjs
cd C:\projects\{{REPO}}; node scripts\convert-life-expectancy.mjs
cd C:\projects\{{REPO}}\react-app; node scripts\convert-food-access.mjs
cd C:\projects\{{REPO}}\react-app; node scripts\convert-providers.mjs; node scripts\assign-jurisdictions.mjs
```
