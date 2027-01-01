import { FACILITY_TYPES_IN_ORDER, metaFor } from "../data/facilityTypes";
import styles from "./HelpPanel.module.css";

interface HelpPanelProps {
  open: boolean;
  onClose: () => void;
}

// Link to the full manual in the repo. Adjust if the docs move or get published
// to a friendlier URL.
const MANUAL_URL =
  "https://github.com/MikeCostarella/{{REPO}}/blob/main/Documents/USER-MANUAL.md";

/**
 * Help drawer, opened from the main menu's "Help" item and the top-bar "?"
 * button. A condensed, task-organized version of the user manual that stays in
 * the app (works offline as part of the PWA). Mirrors the Filters / Map Layers
 * drawers' slide-in presentation; App keeps it mutually exclusive with them.
 */
export function HelpPanel({ open, onClose }: HelpPanelProps) {
  return (
    <div
      className={`${styles.drawer} ${open ? styles.open : ""}`}
      role="dialog"
      aria-label="Help"
      aria-hidden={!open}
    >
      <div className={styles.head}>
        <h3 className={styles.title}>Help</h3>
        <button
          className={styles.close}
          onClick={onClose}
          aria-label="Close help"
        >
          &times;
        </button>
      </div>

      <div className={styles.body}>
        <p>
          This map shows health care facilities across {{COUNTY}} County, with
          optional overlays showing community-health patterns by neighborhood.
        </p>

        <div className={styles.section}>Finding a provider</div>
        <ul>
          <li>
            <strong>Search</strong> by name, city, or specialty in the box at
            the top of the map.
          </li>
          <li>
            <strong>Facility Key</strong> (left): everything shows until you
            pick. Click a facility type to show only that type; click more
            to add them; click one again to drop it. Show all types goes
            back to everything.
          </li>
          <li>
            <strong>Click a marker</strong> to see a provider&rsquo;s address,
            phone, website, and services.
          </li>
        </ul>

        <div className={styles.section}>Map &amp; List views</div>
        <p>
          Use the menu (☰) to switch between the <strong>Map</strong> and a{" "}
          <strong>List</strong> of the same facilities. From the list, a
          provider&rsquo;s <strong>Go To on Map</strong> button jumps to that
          location on the map.
        </p>

        <div className={styles.section}>Filtering</div>
        <p>
          Menu (☰) → <strong>Filters</strong> to narrow by services offered,
          city/jurisdiction, or specialty. The count at the top updates as you
          filter; use Clear to reset.
        </p>

        <div className={styles.section}>Map overlays</div>
        <p>
          Menu (☰) → <strong>Map Layers</strong> to shade the map by
          neighborhood:
        </p>
        <ul>
          <li>
            <strong>Poverty rate</strong> — by city/township.
          </li>
          <li>
            <strong>Life expectancy</strong> — by census tract.
          </li>
          <li>
            <strong>Health measures</strong> — CDC estimates (uninsured,
            checkups, diabetes, obesity, and more); pick a measure in the
            legend.
          </li>
          <li>
            <strong>Food access</strong> — highlights USDA-designated food
            deserts.
          </li>
        </ul>
        <p>
          With more than one overlay on, hovering a neighborhood shows a single
          tooltip with each active overlay&rsquo;s value.
        </p>

        <div className={styles.note}>
          The overlays are area estimates meant to show broad patterns — they
          compare neighborhoods, not exact figures for any one address.
        </div>

        <div className={styles.section}>What the facility types mean</div>
        <ul>
          {FACILITY_TYPES_IN_ORDER.map((t) => (
            <li key={t}>
              <strong>{metaFor(t).short ?? t}:</strong> {metaFor(t).about}
            </li>
          ))}
        </ul>

        <div className={styles.section}>Other features</div>
        <ul>
          <li>
            <strong>Locate me:</strong> the button under the map&rsquo;s zoom
            buttons (or menu (☰) → Locate me) places &ldquo;You are
            here&rdquo; on the map and sorts the list nearest first. Press
            it again to turn it off. Nothing is located until you ask, and
            your location stays in your browser.
          </li>
          <li>
            <strong>Export CSV:</strong> menu (☰) → Export CSV downloads the
            facilities currently shown.
          </li>
          <li>
            <strong>Copy link:</strong> the button beside the search box
            copies a link to exactly what you see (map or list, search,
            filters and map layers). A provider&rsquo;s details have their
            own Copy link, which opens that provider.
          </li>
          <li>
            <strong>Tabs:</strong> Map, List and Reports are across the top.
            Reports counts the providers on screen by facility type,
            service, place and specialty; click a heading to sort, or a row
            to see those providers in the List. More reports read the map
            layers: Health by tract lists every census tract with its
            health measures and the care located in it, and where tracts
            are marked as food deserts, Food deserts shows how far each is
            from a pharmacy, health center and primary care. A click on a
            tract outlines it on the Map.
          </li>
          <li>
            <strong>Filters button:</strong> beside the search box, it opens
            the same Filters as the menu and shows how many are on.
          </li>
          <li>
            <strong>Install:</strong> use your browser&rsquo;s &ldquo;Add to
            Home Screen&rdquo; / &ldquo;Install&rdquo; option for quick access.
          </li>
        </ul>

        <div className={styles.note}>
          If the map looks empty, clear your search and filters. If it seems out
          of date, refresh the page.
        </div>

        <div className={styles.footerLink}>
          <a href={MANUAL_URL} target="_blank" rel="noopener noreferrer">
            Read the full user manual →
          </a>
        </div>
      </div>
    </div>
  );
}
