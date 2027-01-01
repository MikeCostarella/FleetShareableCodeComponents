import { MapContainer } from "react-leaflet";
import type { Map as LeafletMap } from "leaflet";
import type { Resource } from "../types/resource";
import type { PlacesMeasureId } from "../data/placesData";
import { ResourceMarkers } from "./ResourceMarkers";
import { PovertyLayer } from "./PovertyLayer";
import { LifeExpectancyLayer } from "./LifeExpectancyLayer";
import PlacesLayer from "./PlacesLayer";
import FoodAccessLayer from "./FoodAccessLayer";
import TractHoverLayer from "./TractHoverLayer";
import { UserLocationLayer } from "./UserLocationLayer";
import { SelectedHighlight } from "./SelectedHighlight";
import { TractOutline } from "./TractOutline";
import type { UserCoords } from "../hooks/useUserLocation";
import { useInvalidateSize } from "../hooks/useInvalidateSize";
import styles from "./ResourceMap.module.css";
import { MAP_CENTER, MAP_ZOOM } from "../config/county";
import BaseMapLayers from "../vendor/basemaps/BaseMapLayers";
import type { BaseMapId, TileSpec } from "../vendor/basemaps/basemaps";

// Where the map opens is the county's own setting (src/config/county.ts).
const CENTER = MAP_CENTER;
const ZOOM = MAP_ZOOM;
const MIN_ZOOM = 9; // keep place labels legible
const MAX_ZOOM = 16; // Esri tiles render cleanly through 16

// Esri World Street Map (legacy ArcGIS Online tile service). Chosen over the
// muted gray canvas because street/place labels stay legible at the
// neighborhood zoom levels users actually browse at.
// Attribution to Esri is required by their terms of use.
// The aerial choices (Ohio OSIP imagery) come from vendor/basemaps.
const ESRI_STREETS: TileSpec = {
  url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
  attribution: "Tiles &copy; Esri \u2014 Esri, DeLorme, NAVTEQ",
  maxNativeZoom: MAX_ZOOM,
};

interface ResourceMapProps {
  resources: Resource[];
  /** Base map choice (streets / aerial / hybrid) from useBaseMap(). */
  baseMap?: BaseMapId;
  onSelect: (resource: Resource) => void;
  povertyVisible: boolean;
  leVisible: boolean;
  placesVisible: boolean;
  placesMeasure: PlacesMeasureId;
  foodVisible: boolean;
  /** Census tract to outline and bring into view (GEOID), or null. */
  tract: string | null;
  userCoords: UserCoords | null;
  /** False while the list view is showing (map stays mounted but hidden). */
  visible: boolean;
  /** Receives the Leaflet map instance so App can fly to a resource. */
  mapRef: React.MutableRefObject<LeafletMap | null>;
  /** Provider to highlight with a pulsing ring after "Go To on Map". */
  highlighted: Resource | null;
  /** Clears the highlight (user panned/zoomed away). */
  onClearHighlight: () => void;
}

/** Runs side-effect hooks that need the Leaflet map instance from context. */
function MapEffects({ visible }: { visible: boolean }) {
  useInvalidateSize(visible);
  return null;
}

export function ResourceMap({
  resources,
  baseMap = "streets",
  onSelect,
  povertyVisible,
  leVisible,
  placesVisible,
  placesMeasure,
  foodVisible,
  tract,
  userCoords,
  visible,
  mapRef,
  highlighted,
  onClearHighlight,
}: ResourceMapProps) {
  return (
    <MapContainer
      ref={mapRef}
      className={styles.map}
      center={CENTER}
      zoom={ZOOM}
      minZoom={MIN_ZOOM}
      maxZoom={MAX_ZOOM}
      zoomControl
    >
      {/* Esri streets (to MAX_ZOOM), or OSIP aerial (+ CARTO labels for hybrid,
          which zooms to 21); see vendor/basemaps. Moves maxZoom with the choice. */}
      <BaseMapLayers
        baseMap={baseMap}
        streets={ESRI_STREETS}
        streetsLabels={null}
        streetsMaxZoom={MAX_ZOOM}
      />
      <PovertyLayer visible={povertyVisible} />
      <LifeExpectancyLayer visible={leVisible} />
      <PlacesLayer visible={placesVisible} measure={placesMeasure} />
      <FoodAccessLayer visible={foodVisible} />
      <TractHoverLayer
        placesVisible={placesVisible}
        placesMeasure={placesMeasure}
        leVisible={leVisible}
        foodVisible={foodVisible}
        anyActive={placesVisible || leVisible || foodVisible}
      />
      <TractOutline geoid={tract} visible={visible} />
      <ResourceMarkers resources={resources} onSelect={onSelect} />
      <UserLocationLayer coords={userCoords} />
      <SelectedHighlight
        resource={highlighted}
        onClear={onClearHighlight}
      />
      <MapEffects visible={visible} />
    </MapContainer>
  );
}
