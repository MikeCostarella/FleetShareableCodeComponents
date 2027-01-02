# {{REPO}}: agent instructions

Read this before changing anything in this repo. It applies to every coding agent and every
machine (lvp-01, lvp-02).

## What this is

{{COUNTY}} County Access to Care: a map, list and reports of health care providers in {{COUNTY}} County, Ohio, for residents and the county's health agencies. Providers come from the Ohio Department of Health statewide provider export, checked against HRSA's health center list; the overlays are CDC PLACES, USDA food access, CDC/NCHS life expectancy and ACS poverty.

- Live: https://mikecostarella.github.io/{{REPO}}/
- Category (Statehouse manifest): county-special
- Detailed working notes: `Documents/PLAYBOOK-data-sources.md` (every dataset, its source and how to refresh it). Read it next.

## Fleet standards

This app is held to `C:\projects\FleetStandards\STANDARDS.md`. Before handing work back, run:

```powershell
cd C:\projects\FleetStandards; python tools\fleet_check.py {{REPO}}
cd C:\projects\{{REPO}}\react-app; npx tsc --noEmit
cd C:\projects\{{REPO}}\react-app; npm run build
```

All three run in **PowerShell**. A required check that fails is a blocker, not a note.

## How Mike works (do these by default)

- Every command gets its `cd` and says whether it runs in **PowerShell** or **cmd**. He uses
  Windows PowerShell 5, so chain commands with `;`, never `&&`.
- Put changes straight into `C:\projects\{{REPO}}`. No zip deliveries.
- Hand back commit instructions **per repo**: which repo to select in Statehouse UI, the files changed
  and why, then a summary and a description, each in its own fenced code block.
- Leave Statehouse UI clean: 0 dirty, 0 flagged. Resolve stray changes and drop a Discard's stash.
- A new repo also needs: `git init -b main`, the Pages deploy workflow, link-preview tags, Pages
  switched on, and registration in the Statehouse manifest and MyWebSite.

## Fleet rules learned the hard way

From `C:\projects\Statehouse\design\how-this-fleet-goes-wrong.md`:

- **Values copied from another repo** (county name, base path, og:url, map center) compile and deploy
  green while describing the wrong place. After scaffolding from another app, grep for the source
  app's name.
- **Report before apply.** Sweeps print what they would change and only write with `--apply`.
- **Suspect the counter before believing the count.** Add the columns up and spot-check one repo per bucket.
- Scripts are pure ASCII. Write files UTF-8 without a BOM.
- Use `git --no-optional-locks status` from the device bridge.
- The bridge shell cannot delete. Move files to `_to_delete/` and say so.
- **After `device_commit_files` on a file that already existed, verify the device copy** (grep for a
  string only the new version has). A stale copy can be delivered and reported as written.
- **Desktop or taskbar icon:** use `C:\projects\FleetStandards\templates\desktop-launcher` and its
  three-step setup. Never improvise a launcher or tell him to pin the Desktop shortcut.
- **When a step he ran "did nothing", get facts with one reporting command** before giving another
  step. You cannot test PowerShell from the session; say so, and never call a script fixed until
  his output shows it.

## This repo's specifics

- **Built on health-access-core.** Most of `react-app/src`, `react-app/scripts`, `index.html`,
  `vite.config.ts` and the deploy workflow are rendered from
  `C:\projects\FleetShareableCodeComponents\health-access-core` and overwritten by the next sweep.
  Read `react-app/HEALTH-ACCESS-CORE.md` for the list of files that are this county's own. Change
  shared code in the library, not here.
- **Not the county's app.** Scaffolded {{TODAY}} without any {{COUNTY}} County health agency's
  involvement. The header names the county, never an agency. Do not add an agency name or logo
  unless Mike says an agency has taken it on.
- **Sister apps, separate repos.** TrumbullHealthAccessMap is the Trumbull County Combined Health
  District's own app and is not on the core. A change here never goes into Trumbull's repo without
  Mike asking for it.
- **`scripts/convert-places.mjs` runs on lvp-01**, not in the session shell (it cannot reach the
  CDC server): `cd C:\projects\{{REPO}}; node scripts\convert-places.mjs` in
  PowerShell. Then `cd react-app; node scripts\convert-food-access.mjs`, which takes its tract
  shapes from the PLACES file.
- **Provider order of work:** `node scripts/convert-providers.mjs`, then
  `node scripts/assign-jurisdictions.mjs` (both from `react-app`). The three HRSA lists at the top
  of convert-providers.mjs are hand-kept: re-check them against HRSA when the state file changes.
- `src/data/povertyData.ts` and `src/data/lifeExpectancyData.ts` are hand-kept (values typed in
  from data.census.gov and data.cdc.gov). No script regenerates them.
- The search-and-replace trap: `Data/fullStateofOhiofiles/Ohio_Active_Providers.csv` is the
  statewide file. Never run a county-name replace across `Data/`.
