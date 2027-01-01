# User Manual — {{COUNTY}} County Access to Care Map

A guide to finding health care providers in {{COUNTY}} County, Ohio, and reading
the community-health overlays on the map. No technical background needed — if
you can use a web map, you can use this.

**Live app:** <https://mikecostarella.github.io/{{REPO}}/>

---

## What this app is

The Access to Care map shows health care facilities across {{COUNTY}} County —
hospitals, clinics, pharmacies, dental and mental-health providers, and more —
plotted on a map you can search and filter. On top of the provider locations,
you can switch on shaded overlays that show community-health patterns by
neighborhood (poverty, life expectancy, health measures, and food access), so
you can see where the need for care is highest relative to where care is
available.

It works on a computer, tablet, or phone, and can be installed as an app (see
[Installing the app](#installing-the-app-optional)).

---

## The screen at a glance

- **Top bar** — the app title, who created it, when the data was last updated,
  and a live count of how many facilities are currently shown.
- **Menu button (☰, top-left)** — opens the main menu: switch between Map and
  List views, open Filters, open Map Layers, and export data.
- **Facility Key (left side)** — the legend of facility types. Click any type
  to show or hide it on the map.
- **Search box (top of the map)** — find a facility by name, city, or specialty.
- **The map** — provider markers, colored by facility type, over a street map.
- **Legends (corners)** — when you turn on an overlay, its color key appears in
  a corner so you can read the shading.

---

## Finding a provider

### Search

Type in the search box at the top of the map — a name ("Mercy Health"), a city
("Niles"), or a specialty ("pediatric"). The map and the facility count update
as you type.

### Browse by facility type

The **Facility Key** on the left lists every facility type with a count:

- Hospital
- FQHC (Federally Qualified Health Center)
- Urgent Care
- Primary Care Clinic
- Pharmacy
- Dental Practice
- Behavioral / Mental Health
- Vision / Optometry
- Specialty Practice
- Health Department
- Planned Parenthood
- Other

Click any type to toggle it off or on. Use **Show all** / **Hide all** at the
bottom of the key to reset. On a phone, tap the key icon near the search box to
open the key.

### See a provider's details

Click (or tap) any marker to open its detail card, which shows the name,
address, phone (tap to call), website, specialty, and the services it offers.

---

## Map view vs. List view

Open the menu (☰) and choose under **View**:

- **Map** — the interactive map with markers and overlays.
- **List** — the same filtered facilities as a scrollable list. If you've shared
  your location (see below), the list can show how far each one is from you.

From the **List** view, opening a provider's details gives you a **Go To on Map**
button — tap it to jump back to the map and zoom straight to that provider, which
is briefly highlighted so it's easy to spot.

Your search, filters, and map position are kept when you switch views.

---

## Filtering

Open the menu (☰) → **Filters…**. A panel slides in where you can narrow the
facilities by:

- **Services offered** — Primary care, Dental, Mental / behavioral health,
  Substance use / MAT, Prenatal / OB-GYN, Pediatric, Vision, Pharmacy.
- **City / jurisdiction** — limit to one or more {{COUNTY}} County
  cities, villages, or townships.
- **Specialty** — narrow specialty practices.

Filters combine, and the facility count at the top reflects them in real time.
Use **Clear** to remove all filters. The menu shows a small badge with the
number of active filters so you always know some are applied.

---

## The map overlays (community-health data)

Open the menu (☰) → **Map Layers…** (available in Map view). Each overlay
shades the map by neighborhood. You can turn them on and off independently; when
one is on, its color legend appears in a corner.

> **A note on reading the overlays:** these are area estimates meant to show
> broad patterns across neighborhoods — not exact counts for any one address.
> They're best used to compare areas and spot where needs concentrate.

### Poverty rate

Shows the poverty rate by city, village, or township (from U.S. Census ACS
estimates). Darker areas have higher poverty. Townships are shown as the
"remainder" of the township after any city or village inside them is counted
separately. Its legend appears in the lower-left corner.

### Life expectancy

Shows estimated life expectancy by census tract (a small neighborhood-sized
area), from a CDC/NCHS dataset. The color ramp runs from lower to higher years.

### Health measures

Shows CDC community-health estimates by census tract, with a **dropdown to pick
which measure** to display:

- **Access:** percent uninsured, no routine checkup, no dental visit
- **Chronic conditions:** diabetes, obesity, high blood pressure

Darker shading means the measure is more common in that neighborhood. Use the
dropdown in the legend (lower-right) to switch measures.

### Food access

Highlights **food deserts** — neighborhoods that are both lower-income and far
from a grocery store (the USDA's standard definition). Food-desert tracts are
shaded orange; other tracts stay faint. Its legend (lower-right) notes the
source.

### Reading several overlays at once

You can turn on more than one overlay. When you hover over (or tap) a
neighborhood with any of the tract-based overlays on — life expectancy, health
measures, or food access — a single tooltip appears showing that
neighborhood's value for **each overlay you currently have on**, plus the tract
number and population. The corner legends stack so they don't overlap.

(The poverty overlay is shaped by city/township rather than by tract, so it has
its own legend and isn't included in that combined tooltip.)

---

## "You are here" and distances

If you allow the app to use your location when your browser asks, a **You are
here** marker appears on the map, and the List view can show the distance from
you to each facility. Your location is used only in your own browser to place
the marker and measure distances — it isn't sent anywhere or stored.

On iPhone/iPad, if the marker doesn't appear, check that Location Services is
enabled for your browser in the device's Settings.

---

## Exporting the data

Open the menu (☰) → **Export CSV**. This downloads the facilities **currently
shown** (after your search and filters) as a spreadsheet file you can open in
Excel, Google Sheets, or similar. To export everything, clear your filters
first.

---

## Installing the app (optional)

The map is a Progressive Web App, so you can install it for quick access and
offline-friendly loading:

- **On a phone/tablet:** open the live link in your browser, then use the
  browser's "Add to Home Screen" option.
- **On a computer (Chrome/Edge):** look for an install icon in the address bar,
  or use the browser menu's "Install" option.

Installing puts an icon on your device that opens the map like a regular app.

---

## Tips and troubleshooting

- **Nothing on the map / "No matches".** A search term or filter is probably
  hiding everything. Clear the search box and use **Clear** in the Filters
  panel, or **Show all** in the Facility Key.
- **The map looks empty after a while or seems out of date.** Refresh the page.
  Because the app caches itself to load quickly, a hard refresh
  (Ctrl+Shift+R on Windows, Cmd+Shift+R on Mac) ensures you have the newest
  version.
- **An overlay legend covers part of the map.** Legends in the lower-right can
  be collapsed — click the legend's title bar to fold it up.
- **A neighborhood shows "no data" for an overlay.** Some estimates aren't
  available for every tract, and a few older food-access neighborhoods don't
  line up with current boundaries; those won't be shaded. This is expected.
- **Counts don't match what I expect.** The count at the top always reflects the
  current search and filters, not the full dataset.

---

## Where the information comes from

The facility list is built from public Ohio Department of Health provider
records. The overlays use public data: U.S. Census ACS (poverty), CDC/NCHS
(life expectancy), CDC PLACES (health measures), and the USDA Food Access
Research Atlas (food deserts). For full sourcing details, see the data-sources
playbook in this repository's `Documents/` folder.

Created by **Costarella Innovations, LLC**. It is not an official publication
of any {{COUNTY}} County agency.

*Last updated: January 2027.*
