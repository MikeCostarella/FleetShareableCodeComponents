import { useEffect, useReducer, useRef, useState } from "react";
import type { Map as LeafletMap } from "leaflet";
import type { Resource } from "../types/resource";
import { useResources } from "../hooks/useResources";
import { useFilteredResources } from "../hooks/useFilteredResources";
import {
  filterReducer,
  initFilterStateFromLink,
  activeFilterCount,
  type Narrow,
} from "../state/filterReducer";
import { FACILITY_TYPES_IN_ORDER, metaFor } from "../data/facilityTypes";
import { SERVICE_FILTERS } from "../data/filters";
import { ResourceMap } from "./ResourceMap";
import { ResourceList } from "./ResourceList";
import {
  ReportsView,
  isReportId,
  type ReportId,
  type ReportSort,
  type TractShow,
} from "./ReportsView";
import { tractLabel } from "../data/tractHealth";
import { MainMenu, type ViewMode } from "./MainMenu";
import { useUserLocation } from "../hooks/useUserLocation";
import { downloadResourcesCsv } from "../utils/exportCsv";
import { Legend } from "./Legend";
import { Toolbar } from "./Toolbar";
import { FilterPanel } from "./FilterPanel";
import { LayersPanel } from "./LayersPanel";
import { useBaseMap } from "../vendor/basemaps/useBaseMap";
import { HelpPanel } from "./HelpPanel";
import { ResourceModal } from "./ResourceModal";
import { PovertyControls } from "./PovertyControls";
import { LifeExpectancyControls } from "./LifeExpectancyControls";
import { PlacesControls } from "./PlacesControls";
import { FoodAccessControls } from "./FoodAccessControls";
import legendStackStyles from "./LegendStack.module.css";
import {
  DEFAULT_MEASURE,
  PLACES_MEASURES,
  type PlacesMeasureId,
} from "../data/placesData";
import styles from "./App.module.css";
import {
  copyText,
  linkBase,
  parseLink,
  replaceSearch,
  resourceLink,
  writeLink,
  type LayerId,
} from "../lib/shareLink";
import { useViewLink } from "../hooks/useViewLink";

// Format the compile-time build timestamp (injected by Vite) into the
// original app's style: "May 21, 2026 at 1:44 PM EDT". Uses the viewer's
// local timezone so the zone abbreviation is correct for whoever's looking.
function formatBuildTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const date = new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(d);
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZoneName: "short",
  }).format(d);
  return `${date} at ${time}`;
}

const BUILD_TIME_LABEL = formatBuildTime(__BUILD_TIME__);

const VIEW_MODES: readonly ViewMode[] = ["map", "list", "reports"];

// View tabs, Map first (fleet order). The same three are in the main menu.
const TABS: { id: ViewMode; label: string; tip: string }[] = [
  { id: "map", label: "Map", tip: "The providers on a map, with the optional map layers" },
  { id: "list", label: "List", tip: "The same providers as a list, nearest first when your location is on" },
  { id: "reports", label: "Reports", tip: "Counts by facility type, service, place and specialty for the providers on screen, and health and food-access reports by census tract" },
];

export default function App() {
  const { resources, loading, error } = useResources("{{county}}");
  // What the address asked for when the app opened (see lib/shareLink.ts).
  const [openedWith] = useState(() => parseLink(window.location.search));
  const [filters, dispatch] = useReducer(
    filterReducer,
    FACILITY_TYPES_IN_ORDER,
    initFilterStateFromLink,
  );
  const { filtered, countsByType, cities, cityCounts, specialties } =
    useFilteredResources(resources, filters);

  const [selected, setSelected] = useState<Resource | null>(null);
  const [legendOpen, setLegendOpen] = useState(false); // mobile drawer
  const [legendCollapsed, setLegendCollapsed] = useState(false); // desktop rail
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [baseMap, setBaseMap] = useBaseMap();
  const [helpOpen, setHelpOpen] = useState(false);
  const [povertyVisible, setPovertyVisible] = useState(
    openedWith.layers.includes("poverty"),
  );
  const [leVisible, setLeVisible] = useState(openedWith.layers.includes("le"));
  const [placesVisible, setPlacesVisible] = useState(
    openedWith.layers.includes("places"),
  );
  const [placesMeasure, setPlacesMeasure] = useState<PlacesMeasureId>(
    PLACES_MEASURES.find((m) => m.id === openedWith.measure)?.id ??
      DEFAULT_MEASURE,
  );
  const [foodVisible, setFoodVisible] = useState(
    openedWith.layers.includes("food"),
  );
  // Census tract outlined on the map: set by a row click in the tract reports
  // or by a link, taken off with the chip over the map.
  const [tract, setTract] = useState<string | null>(openedWith.tract);
  // ?view=list opens straight into the Provider List, and the address bar
  // always links to the current view.
  const [view, setView] = useViewLink<ViewMode>(VIEW_MODES, "map");
  // Provider to highlight with a pulsing ring after "Go To on Map".
  const [highlighted, setHighlighted] = useState<Resource | null>(null);

  // One geolocation request, shared by the map's "You are here" marker and
  // the list view's distance column.
  const geo = useUserLocation();
  const userCoords = geo.coords;
  // Nothing is asked of the browser until Locate me is pressed; pressing it
  // again (once located) turns it off.
  const located = geo.coords !== null;
  const toggleLocate = () => (located ? geo.clear() : geo.locate());
  const geoMsg =
    geo.status === "locating"
      ? "Finding your location\u2026"
      : geo.status === "denied"
        ? "Location permission was denied. Allow it for this site in your browser, then press Locate me again."
        : geo.status === "unavailable"
          ? "Your location isn\u2019t available on this device."
          : null;

  // Handle on the Leaflet map so "Go To on Map" can fly to a resource.
  const mapRef = useRef<LeafletMap | null>(null);

  // Close the detail modal, switch to map view, and fly to the resource.
  // Used from the list view (where the map is hidden) — so we wait a beat for
  // the map container to become visible, re-measure it, then fly. We fly to
  // the map's max zoom so it lands as tight as the tiles allow (currently 16)
  // without silently clamping a hardcoded value.
  const goToOnMap = (r: Resource) => {
    setSelected(null);
    setView("map");
    setLayersOpen(false);
    setHighlighted(r);
    window.setTimeout(() => {
      const map = mapRef.current;
      if (!map) return;
      map.invalidateSize({ animate: false });
      map.flyTo([r.lat, r.lng], map.getMaxZoom(), { duration: 1.0 });
    }, 180);
  };

  const total = resources.length;
  const shown = filtered.length;
  const ready = !loading && !error;
  const mapView = view === "map";

  // ---- Links (fleet standards filters-in-link, copy-link-query) ----------
  // The address bar always says what is on screen: view, search, filters,
  // map layers and the open provider. Copy link hands that address out.

  // A link to one provider: open its details once the data is in, and on
  // the map put the amber ring on it and centre it behind the dialog.
  const pendingResource = useRef(openedWith.resource);
  useEffect(() => {
    if (!ready) return;
    const id = pendingResource.current;
    pendingResource.current = null;
    const r = id ? resources.find((x) => x.id === id) : undefined;
    if (!r) return;
    setSelected(r);
    if (!mapView || !Number.isFinite(r.lat) || !Number.isFinite(r.lng)) return;
    setHighlighted(r);
    window.setTimeout(() => {
      const map = mapRef.current;
      if (!map) return;
      map.invalidateSize({ animate: false });
      map.setView([r.lat, r.lng], map.getMaxZoom(), { animate: false });
    }, 180);
    // Runs once, when the data arrives; the view at that moment is the one that counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, resources]);

  // A specialty named by an old link that the data no longer has would
  // filter everything out with no box to untick: drop it.
  useEffect(() => {
    if (ready) dispatch({ type: "keepSpecialties", known: specialties });
  }, [ready, specialties]);

  // Reports tab: which report is open, and the sort a heading click set.
  // Both are part of the link (fleet rules report-in-link, sort-in-link).
  const [report, setReport] = useState<ReportId>(
    isReportId(openedWith.report) ? openedWith.report : "types",
  );
  const [reportSort, setReportSort] = useState<ReportSort | null>(
    openedWith.report && openedWith.sortedby
      ? {
          by: openedWith.sortedby,
          // No direction in the link: a number column highest first, names A to Z.
          dir: openedWith.dir ?? (openedWith.sortedby === "name" ? "up" : "down"),
        }
      : null,
  );
  const onReports = view === "reports";

  const layersOn: LayerId[] = [];
  if (povertyVisible) layersOn.push("poverty");
  if (leVisible) layersOn.push("le");
  if (placesVisible) layersOn.push("places");
  if (foodVisible) layersOn.push("food");
  // Our part of the address, as text: it changes exactly when the link should.
  const ownQuery = writeLink("", {
    resource: selected?.id ?? null,
    search: filters.search,
    types: FACILITY_TYPES_IN_ORDER.filter((t) => filters.enabledTypes.has(t)),
    services: [...filters.services],
    cities: [...filters.cities],
    specialties: [...filters.specialties],
    layers: layersOn,
    measure: placesMeasure === DEFAULT_MEASURE ? null : placesMeasure,
    report: onReports ? report : null,
    sortedby: onReports && reportSort ? reportSort.by : null,
    dir: onReports && reportSort ? reportSort.dir : null,
    tract,
  });
  /** The address for what is on screen now, keeping ?view= and anything not ours. */
  const currentSearch = () =>
    writeLink(window.location.search, parseLink(ownQuery));

  // Not before the data is in, so a link keeps its ?resource= while loading.
  useEffect(() => {
    if (ready) replaceSearch(currentSearch());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, ownQuery, view]);

  const [linkCopied, setLinkCopied] = useState<"yes" | "no" | null>(null);
  const copyLink = async () => {
    const ok = await copyText(`${linkBase()}${currentSearch()}`);
    setLinkCopied(ok ? "yes" : "no");
    window.setTimeout(() => setLinkCopied(null), ok ? 1800 : 4000);
  };

  // Switching to the list closes the map-only Layers drawer (overlays don't
  // apply to the list, and the menu hides the item there too).
  const changeView = (v: ViewMode) => {
    setView(v);
    if (v !== "map") setLayersOpen(false);
  };

  // Every filter that is on, each with its own off switch. Shown under the
  // search bar on every tab (the fleet's "Filters on:" strip), so a Reports
  // count or an empty map is never a mystery.
  const typeName = (t: (typeof FACILITY_TYPES_IN_ORDER)[number]) =>
    metaFor(t).short ?? t;
  const showAllTypes = () =>
    dispatch({ type: "showAllTypes", all: FACILITY_TYPES_IN_ORDER });
  const typesOn = FACILITY_TYPES_IN_ORDER.filter((t) =>
    filters.enabledTypes.has(t),
  );
  const typesOff = FACILITY_TYPES_IN_ORDER.filter(
    (t) => !filters.enabledTypes.has(t),
  );
  // The Facility Key is a picker: nothing picked shows every type, picking
  // types shows only those. So each chip names a type that is being shown.
  const typeChips: { label: string; clear: () => void }[] =
    typesOff.length === 0
      ? []
      : typesOn.length === 0
        ? [{ label: "All facility types hidden", clear: showAllTypes }]
        : typesOn.length <= 6
          ? typesOn.map((t) => ({
              label: `Type: ${typeName(t)}`,
              clear: () =>
                dispatch({ type: "toggleFacilityType", facilityType: t }),
            }))
          : [
              {
                label: `${typesOn.length} facility types`,
                clear: showAllTypes,
              },
            ];
  const activeFilters: { label: string; clear: () => void }[] = [
    ...(filters.search.trim()
      ? [
          {
            label: `Search: \u201C${filters.search.trim()}\u201D`,
            clear: () => dispatch({ type: "setSearch", value: "" }),
          },
        ]
      : []),
    ...typeChips,
    ...SERVICE_FILTERS.filter(({ key }) => filters.services.has(key)).map(
      ({ key, label }) => ({
        label,
        clear: () => dispatch({ type: "toggleService", service: key }),
      }),
    ),
    ...[...filters.cities].sort().map((city) => ({
      label: city,
      clear: () => dispatch({ type: "toggleCity", city }),
    })),
    ...[...filters.specialties].sort().map((specialty) => ({
      label: specialty,
      clear: () => dispatch({ type: "toggleSpecialty", specialty }),
    })),
  ];
  // Phone only: the strip starts as one line ("Filters on: 3") and opens on a
  // tap, so the chips do not take the map's room. Wider screens always show it.
  const [stripOpen, setStripOpen] = useState(false);
  const clearEverything = () => {
    dispatch({ type: "setSearch", value: "" });
    dispatch({ type: "clearFilters" });
    showAllTypes();
  };

  // A Reports row: narrow the filters to it and show those providers in the List.
  const narrowTo = (narrow: Narrow) => {
    dispatch({ type: "narrowTo", narrow });
    changeView("list");
  };

  // A tract report row: outline the tract on the Map with the overlay that
  // goes with the sorted column on, and the other tract overlays off so the
  // colours on screen are the ones the report was sorted by.
  const openTract = (geoid: string, show: TractShow) => {
    setTract(geoid);
    setLeVisible(show.layer === "le");
    setPlacesVisible(show.layer === "places");
    setFoodVisible(show.layer === "food");
    if (show.layer === "poverty") setPovertyVisible(true);
    const measure = PLACES_MEASURES.find((m) => m.id === show.measure)?.id;
    if (measure) setPlacesMeasure(measure);
    setSelected(null);
    setHighlighted(null);
    changeView("map");
  };

  // Filters, Layers, and Help are mutually exclusive drawers; opening one
  // closes the others so they never stack.
  const openFilters = () => {
    setFiltersOpen(true);
    setLayersOpen(false);
    setHelpOpen(false);
  };
  const openLayers = () => {
    setLayersOpen(true);
    setFiltersOpen(false);
    setHelpOpen(false);
  };
  const openHelp = () => {
    setHelpOpen(true);
    setFiltersOpen(false);
    setLayersOpen(false);
  };

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <div className={styles.headLeft}>
          <MainMenu
            view={view}
            onViewChange={changeView}
            onOpenFilters={openFilters}
            onOpenLayers={openLayers}
            onOpenHelp={openHelp}
            activeFilterCount={activeFilterCount(filters)}
            onExportCsv={() => downloadResourcesCsv(filtered)}
            onToggleLocate={toggleLocate}
            located={located}
            exportCount={shown}
          />
          <div>
            {/* The county, not an agency: this app is not published by the
                county health department. Put their name here only once they
                have adopted it. */}
            <p className={styles.subtitle}>
              {{COUNTY}} County, Ohio
            </p>
            <h1 className={styles.title}>Access to Care</h1>
          </div>
        </div>
        <div className={styles.meta}>
          {ready && (
            <span className={styles.count}>
              Showing <strong>{shown}</strong> of <strong>{total}</strong>{" "}
              resources
            </span>
          )}
        </div>
        <button
          className={styles.helpBtn}
          onClick={openHelp}
          aria-label="Help"
          title="Help"
        >
          ?
        </button>
      </header>

      <nav className={styles.tabs} role="tablist" aria-label="Views">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={view === t.id}
            className={view === t.id ? styles.tabActive : ""}
            onClick={() => changeView(t.id)}
            title={t.tip}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <div
        className={styles.main}
        data-legend-collapsed={legendCollapsed ? "true" : undefined}
      >
        <Legend
          enabledTypes={filters.enabledTypes}
          countsByType={countsByType}
          onToggleType={(facilityType) =>
            dispatch({ type: "toggleFacilityType", facilityType })
          }
          onShowAll={() =>
            dispatch({ type: "showAllTypes", all: FACILITY_TYPES_IN_ORDER })
          }
          open={legendOpen}
          onClose={() => setLegendOpen(false)}
          collapsed={legendCollapsed}
          onToggleCollapsed={() => setLegendCollapsed((v) => !v)}
        />

        {/* Backdrop behind the mobile legend drawer */}
        {legendOpen && (
          <div
            className={styles.backdrop}
            onClick={() => setLegendOpen(false)}
            aria-hidden="true"
          />
        )}

        <div className={styles.mapArea}>
          <div className={styles.toolbarWrap}>
            <Toolbar
              search={filters.search}
              onSearch={(value) => dispatch({ type: "setSearch", value })}
              onToggleLegend={() => setLegendOpen((v) => !v)}
              onToggleFilters={() =>
                filtersOpen ? setFiltersOpen(false) : openFilters()
              }
              filtersOpen={filtersOpen}
              filterCount={activeFilterCount(filters)}
              onCopyLink={copyLink}
              linkCopied={linkCopied}
            />
            {geoMsg && (
              <p className={styles.geoMsg} role="status">
                {geoMsg}
              </p>
            )}
            {activeFilters.length > 0 && (
              <div
                className={styles.activeFilters}
                role="region"
                aria-label="Active filters"
                data-open={stripOpen ? "true" : undefined}
              >
                <button
                  type="button"
                  className={styles.afToggle}
                  aria-expanded={stripOpen}
                  onClick={() => setStripOpen((v) => !v)}
                  title={stripOpen ? "Hide the list of filters" : "Show which filters are on"}
                >
                  <span className={styles.afLabel}>Filters on:</span>{" "}
                  <span className={styles.afCount}>{activeFilters.length}</span>
                  <span className={styles.afChevron} aria-hidden="true">
                    {"\u25BE"}
                  </span>
                </button>
                <span className={`${styles.afLabel} ${styles.afWide}`}>
                  Filters on:
                </span>
                {activeFilters.map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    className={styles.afChip}
                    onClick={f.clear}
                    title={`Remove this filter: ${f.label}`}
                  >
                    {f.label} <span aria-hidden="true">{"\u2715"}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className={styles.afClear}
                  onClick={clearEverything}
                  title="Turn every filter off: the search, the Facility Key and the Filters"
                >
                  Clear all
                </button>
              </div>
            )}
          </div>

          {/* Never let this box scroll (see .mapCanvas): put it straight back,
              for browsers too old for overflow: clip. */}
          <div
            className={styles.mapCanvas}
            onScroll={(e) => {
              const box = e.currentTarget;
              if (e.target !== box) return;
              if (box.scrollLeft !== 0) box.scrollLeft = 0;
              if (box.scrollTop !== 0) box.scrollTop = 0;
            }}
          >
            {error && (
              <div className={styles.overlayMsg}>
                Could not load data: {error.message}
              </div>
            )}
            {loading && (
              <div className={styles.overlayMsg}>Loading resources&hellip;</div>
            )}

            {/* The map stays mounted across view switches so its pan/zoom,
                the choropleth layers, and the "You are here" marker survive a
                trip to the list and back. Hidden via CSS rather than
                unmounted; ResourceMap re-invalidates size on return. */}
            {ready && (
              <div
                className={`${styles.viewPane} ${
                  mapView ? "" : styles.hiddenPane
                }`}
                aria-hidden={!mapView}
              >
                <ResourceMap
                  resources={filtered}
                  onSelect={setSelected}
                  povertyVisible={povertyVisible}
                  baseMap={baseMap}
                  leVisible={leVisible}
                  placesVisible={placesVisible}
                  placesMeasure={placesMeasure}
                  foodVisible={foodVisible}
                  tract={tract}
                  userCoords={userCoords}
                  visible={mapView}
                  mapRef={mapRef}
                  highlighted={highlighted}
                  onClearHighlight={() => setHighlighted(null)}
                />
                {/* Locate me: under the zoom buttons. Location is only asked
                    for here (or Menu > Locate me), never on opening. */}
                <button
                  type="button"
                  className={styles.locateBtn}
                  onClick={toggleLocate}
                  aria-pressed={located}
                  data-busy={geo.status === "locating" ? "true" : undefined}
                  aria-label={located ? "Hide my location" : "Locate me"}
                  title={
                    located
                      ? "Your location is showing. Click to hide it and stop sorting the List by distance"
                      : "Locate me: show where you are on the map and sort the List nearest first. Your location stays in your browser"
                  }
                >
                  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                    <circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
                    <circle cx="12" cy="12" r="2.2" fill="currentColor" />
                    <path
                      d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
                {/* The outlined census tract, with its off switch. */}
                {tract && (
                  <button
                    type="button"
                    className={styles.tractChip}
                    onClick={() => setTract(null)}
                    title="This census tract is outlined on the map, opened from a Reports row or a link. Click to remove the outline"
                  >
                    Tract {tractLabel(tract)} outlined{" "}
                    <span aria-hidden="true">{"\u2715"}</span>
                  </button>
                )}
                {/* Overlay scale legends (shown only while an overlay is on). */}
                {/* Poverty is jurisdiction-based and sits bottom-left on its
                    own. The three tract-overlay legends share the bottom-right
                    corner and stack vertically so they never overlap. */}
                <PovertyControls visible={povertyVisible} />
                <div className={legendStackStyles.legendStack}>
                  <LifeExpectancyControls visible={leVisible} />
                  <PlacesControls
                    visible={placesVisible}
                    measure={placesMeasure}
                    onMeasureChange={setPlacesMeasure}
                  />
                  <FoodAccessControls visible={foodVisible} />
                </div>
                {/* Map Layers panel: always on the map, collapsed until its
                    chevron (or the menu's Map Layers item) opens it. */}
                <LayersPanel
                  open={layersOpen}
                  baseMap={baseMap}
                  onBaseMapChange={setBaseMap}
                  onToggle={() => setLayersOpen((v) => !v)}
                  leVisible={leVisible}
                  povertyVisible={povertyVisible}
                  onToggleLe={() => setLeVisible((v) => !v)}
                  onTogglePoverty={() => setPovertyVisible((v) => !v)}
                  placesVisible={placesVisible}
                  onTogglePlaces={() => setPlacesVisible((v) => !v)}
                  foodVisible={foodVisible}
                  onToggleFood={() => setFoodVisible((v) => !v)}
                />
              </div>
            )}

            {ready && view === "list" && (
              <ResourceList
                resources={filtered}
                onSelect={setSelected}
                userCoords={userCoords}
              />
            )}

            {ready && onReports && (
              <ReportsView
                resources={resources}
                filtered={filtered}
                report={report}
                onReport={(id) => {
                  // A new report drops the sort (fleet rule sort-in-link).
                  setReport(id);
                  setReportSort(null);
                }}
                sort={reportSort}
                onSort={setReportSort}
                onNarrow={narrowTo}
                onTract={openTract}
              />
            )}

            {ready && shown === 0 && !onReports && (
              <div className={styles.noResults}>
                <strong>No matches</strong>
                <p>Try clearing search or filters.</p>
              </div>
            )}

            {/* Filters drawer — non-modal, so the map stays interactive
                (zoom, pan, markers, overlay legends) while filtering.
                Available in both Map and List views. */}
            <FilterPanel
              open={filtersOpen}
              onClose={() => setFiltersOpen(false)}
              filters={filters}
              cities={cities}
              cityCounts={cityCounts}
              specialties={specialties}
              onToggleService={(service) =>
                dispatch({ type: "toggleService", service })
              }
              onToggleCity={(city) => dispatch({ type: "toggleCity", city })}
              onToggleSpecialty={(specialty) =>
                dispatch({ type: "toggleSpecialty", specialty })
              }
              onClear={() => dispatch({ type: "clearFilters" })}
            />

            {/* Help drawer — available in both Map and List views. */}
            <HelpPanel open={helpOpen} onClose={() => setHelpOpen(false)} />
          </div>
        </div>
      </div>

      <footer className={styles.footer}>
        <span>
          &copy; {new Date().getFullYear()} Costarella Innovations, LLC. All rights reserved.
        </span>
        {BUILD_TIME_LABEL && (
          <span className={styles.footerUpdated}>
            Updated {BUILD_TIME_LABEL}
          </span>
        )}
      </footer>

      <ResourceModal
        resource={selected}
        onClose={() => setSelected(null)}
        onGoToMap={mapView ? undefined : goToOnMap}
        shareUrl={selected ? resourceLink(linkBase(), selected.id) : undefined}
      />
    </div>
  );
}
