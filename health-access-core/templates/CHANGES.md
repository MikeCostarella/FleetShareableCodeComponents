# CHANGES - New app: {{COUNTY}} County Access to Care

Scaffolded {{TODAY}} from `FleetShareableCodeComponents/health-access-core`
{{VERSION}} by `Statehouse/scripts/new-county-health-access.py`. It has the Map,
List and Reports tabs, shareable links, the Facility Key with plain-language
hover text and all six reports from the start.

## What the scaffold filled in

- **Boundaries:** the Census outlines from the fleet's OhioJurisdictions county
  file: {{N_CITIES}} cities, {{N_VILLAGES}} villages, {{N_TOWNSHIPS}} townships.
- **Providers:** cut from the Ohio Department of Health statewide provider
  export (`Data/fullStateofOhiofiles/Ohio_Active_Providers.csv`, county =
  {{COUNTY_UPPER}}) by `scripts/convert-providers.mjs`.
- **Food access:** the county's rows of the USDA 2019 atlas
  (`Data/{{COUNTY_SQUASHED}}FoodAccess2019.csv`), when the atlas workbook was
  on disk.

## What still has to be done by hand

See `react-app/HEALTH-ACCESS-CORE.md` and `Documents/PLAYBOOK-data-sources.md`:
CDC PLACES (`scripts/convert-places.mjs`, on a PC that reaches the CDC server),
then `convert-food-access.mjs`; life expectancy and poverty (typed in); and the
health center lists checked against HRSA.

## Not the county's app

The header reads "{{COUNTY}} County, Ohio". No health agency is named, because
none has been involved.
