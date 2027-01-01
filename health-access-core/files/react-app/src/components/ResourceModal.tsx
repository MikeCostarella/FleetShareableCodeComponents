import { useEffect, useState } from "react";
import type { Resource } from "../types/resource";
import { metaFor } from "../data/facilityTypes";
import { SERVICE_FILTERS } from "../data/filters";
import { OUTSIDE_COUNTY } from "../data/jurisdictions";
import {
  fieldsFromResource,
  buildGmailComposeUrl,
  buildCopyableText,
  type ProviderUpdateFields,
} from "../utils/providerUpdateEmail";
import { copyText } from "../lib/shareLink";
import { AreaHealthSection } from "./AreaHealthSection";
import styles from "./ResourceModal.module.css";

interface ResourceModalProps {
  resource: Resource | null;
  onClose: () => void;
  /** When provided (list view), shows a "Go To on Map" button that closes the
   *  modal, switches to map view, and flies to this resource. */
  onGoToMap?: (resource: Resource) => void;
  /** Link that opens this provider's dialog; shows the "Copy link" button. */
  shareUrl?: string;
}

/** Normalize a possibly-schemeless website into a safe absolute URL. */
function normalizeWeb(web: string): string {
  return /^https?:\/\//.test(web) ? web : `https://${web}`;
}

export function ResourceModal({
  resource,
  onClose,
  onGoToMap,
  shareUrl,
}: ResourceModalProps) {
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState<"yes" | "no" | null>(null);

  // "Suggest an update" form state.
  const [showUpdate, setShowUpdate] = useState(false);
  const [fields, setFields] = useState<ProviderUpdateFields | null>(null);
  const [notes, setNotes] = useState("");
  const [submitterName, setSubmitterName] = useState("");
  const [submitterEmail, setSubmitterEmail] = useState("");
  const [updateCopied, setUpdateCopied] = useState(false);

  // Close on Escape while the modal is open.
  useEffect(() => {
    if (!resource) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resource, onClose]);

  // Reset the "Copied" affordance and the update form whenever a different
  // resource is shown, seeding the form fields from that resource.
  useEffect(() => {
    setCopied(false);
    setLinkCopied(null);
    setShowUpdate(false);
    setNotes("");
    setSubmitterName("");
    setSubmitterEmail("");
    setUpdateCopied(false);
    setFields(resource ? fieldsFromResource(resource) : null);
  }, [resource]);

  if (!resource) return null;

  const r = resource;
  const meta = metaFor(r.type);

  const fullAddr = [r.addr, r.city, `${r.state || "OH"} ${r.zip || ""}`.trim()]
    .filter(Boolean)
    .join(", ");
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddr)}`;
  const dirUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(fullAddr)}`;

  const offered = SERVICE_FILTERS.filter(({ key }) => r.services[key]);

  // Display/copy coordinates at 6 decimals (~0.1 m precision), "lat, lng".
  const hasCoords = Number.isFinite(r.lat) && Number.isFinite(r.lng);
  const coordStr = hasCoords
    ? `${r.lat.toFixed(6)}, ${r.lng.toFixed(6)}`
    : "";

  const copyCoords = async () => {
    try {
      await navigator.clipboard.writeText(coordStr);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API unavailable (e.g. non-secure context); leave UI as-is.
    }
  };

  const copyShareLink = async () => {
    if (!shareUrl) return;
    const ok = await copyText(shareUrl);
    setLinkCopied(ok ? "yes" : "no");
    window.setTimeout(() => setLinkCopied(null), ok ? 1800 : 6000);
  };

  const setField = (key: keyof ProviderUpdateFields, value: string) => {
    setFields((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  // Open a pre-filled Gmail compose tab — works without an OS mail handler.
  const openInGmail = () => {
    if (!fields) return;
    const url = buildGmailComposeUrl(r, {
      fields,
      notes,
      submitterName,
      submitterEmail,
    });
    window.open(url, "_blank", "noopener,noreferrer");
  };

  // Copy the full message (recipient + subject + body) for pasting anywhere.
  const copyUpdate = async () => {
    if (!fields) return;
    const text = buildCopyableText(r, {
      fields,
      notes,
      submitterName,
      submitterEmail,
    });
    try {
      await navigator.clipboard.writeText(text);
      setUpdateCopied(true);
      window.setTimeout(() => setUpdateCopied(false), 1800);
    } catch {
      // Clipboard unavailable (non-secure context); leave UI as-is.
    }
  };

  // Field definitions drive both the form inputs and their labels/types.
  const updateFieldDefs: {
    key: keyof ProviderUpdateFields;
    label: string;
    type?: string;
  }[] = [
    { key: "name", label: "Name" },
    { key: "addr", label: "Address" },
    { key: "city", label: "City" },
    { key: "zip", label: "ZIP" },
    { key: "phone", label: "Phone", type: "tel" },
    { key: "web", label: "Website", type: "url" },
    { key: "specialty", label: "Specialty" },
  ];

  return (
    <div
      className={styles.backdrop}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${r.name} details`}
    >
      {/* Stop propagation so clicks inside the card don't close it. */}
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.head}>
          <span
            className={styles.pin}
            style={{ background: meta.color }}
            dangerouslySetInnerHTML={{ __html: meta.icon }}
          />
          <div className={styles.titles}>
            <div className={styles.type}>{r.type}</div>
            <h3 className={styles.name}>{r.name}</h3>
          </div>
          <button
            className={styles.close}
            onClick={onClose}
            aria-label="Close"
          >
            &times;
          </button>
        </div>

        <div className={styles.body}>
          {fullAddr && (
            <div className={styles.section}>
              <div className={styles.label}>Address</div>
              <div className={styles.address}>{fullAddr}</div>
              <div className={styles.actions}>
                {onGoToMap && (
                  <button
                    type="button"
                    onClick={() => onGoToMap(r)}
                    className={styles.aGoto}
                  >
                    Go To on Map
                  </button>
                )}
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.aMap}
                >
                  View on Google Maps
                </a>
                <a
                  href={dirUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.aDir}
                >
                  Get Directions
                </a>
              </div>
            </div>
          )}

          {r.jurisdiction && r.jurisdiction !== OUTSIDE_COUNTY && (
            <div className={styles.section}>
              <div className={styles.label}>Jurisdiction</div>
              <div className={styles.kv}>{r.jurisdiction}</div>
            </div>
          )}

          <AreaHealthSection
            resource={r}
            sectionClass={styles.section}
            labelClass={styles.label}
          />

          {hasCoords && (
            <div className={styles.section}>
              <div className={styles.label}>Coordinates</div>
              <div className={styles.coordsRow}>
                <div className={styles.coords}>
                  <div className={styles.kv}>
                    <span className={styles.coordLabel}>Lat</span> {r.lat.toFixed(6)}
                  </div>
                  <div className={styles.kv}>
                    <span className={styles.coordLabel}>Lng</span> {r.lng.toFixed(6)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={copyCoords}
                  className={styles.copyBtn}
                  aria-label="Copy latitude and longitude"
                >
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          )}

          {r.specialty && (
            <div className={styles.section}>
              <div className={styles.label}>Specialty</div>
              <div className={styles.kv}>{r.specialty}</div>
            </div>
          )}

          {offered.length > 0 && (
            <div className={styles.section}>
              <div className={styles.label}>Services Offered</div>
              <div className={styles.tags}>
                {offered.map(({ key, label }) => (
                  <span key={key} className={`${styles.tag} ${styles.gold}`}>
                    {label}
                  </span>
                ))}
              </div>
            </div>
          )}

          {r.phone && (
            <div className={styles.section}>
              <div className={styles.label}>Phone</div>
              <div className={styles.kv}>
                <a href={`tel:${r.phone}`}>{r.phone}</a>
              </div>
            </div>
          )}

          {r.web && (
            <div className={styles.section}>
              <div className={styles.label}>Website</div>
              <div className={styles.kv}>
                <a
                  href={normalizeWeb(r.web)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {r.web}
                </a>
              </div>
            </div>
          )}

          {shareUrl && (
            <div className={styles.section}>
              <div className={styles.label}>Share</div>
              <div className={styles.kv}>
                <button
                  type="button"
                  onClick={copyShareLink}
                  className={styles.copyBtn}
                  title="Copy a link that opens this provider's details, to send to someone"
                >
                  {linkCopied === "yes" ? "Link copied" : "Copy link"}
                </button>
                {linkCopied === "no" && (
                  <div className={styles.shareFallback}>
                    Copy it from here: <span>{shareUrl}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className={styles.section}>
            {!showUpdate ? (
              <button
                type="button"
                className={styles.updateToggle}
                onClick={() => setShowUpdate(true)}
              >
                Suggest an update
              </button>
            ) : (
              <div className={styles.updateForm}>
                <div className={styles.label}>Suggest an update</div>
                <p className={styles.updateHint}>
                  Edit any field that's wrong or out of date, add a note, then
                  send. This opens your email app with the details pre-filled.
                </p>

                {fields &&
                  updateFieldDefs.map(({ key, label, type }) => (
                    <label key={key} className={styles.updateField}>
                      <span className={styles.updateFieldLabel}>{label}</span>
                      <input
                        type={type ?? "text"}
                        className={styles.updateInput}
                        value={fields[key]}
                        onChange={(e) => setField(key, e.target.value)}
                      />
                    </label>
                  ))}

                <label className={styles.updateField}>
                  <span className={styles.updateFieldLabel}>
                    Notes (what's changing & why)
                  </span>
                  <textarea
                    className={styles.updateTextarea}
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. This location closed in 2025; phone number is new."
                  />
                </label>

                <div className={styles.updateRow}>
                  <label className={styles.updateField}>
                    <span className={styles.updateFieldLabel}>
                      Your name (optional)
                    </span>
                    <input
                      type="text"
                      className={styles.updateInput}
                      value={submitterName}
                      onChange={(e) => setSubmitterName(e.target.value)}
                    />
                  </label>
                  <label className={styles.updateField}>
                    <span className={styles.updateFieldLabel}>
                      Your email (optional)
                    </span>
                    <input
                      type="email"
                      className={styles.updateInput}
                      value={submitterEmail}
                      onChange={(e) => setSubmitterEmail(e.target.value)}
                    />
                  </label>
                </div>

                <p className={styles.updateSendHint}>
                  Use "Open in Gmail", or copy the text and paste it into your
                  own email app.
                </p>

                <div className={styles.updateActions}>
                  <button
                    type="button"
                    className={styles.updateCancel}
                    onClick={() => setShowUpdate(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className={styles.updateAlt}
                    onClick={copyUpdate}
                  >
                    {updateCopied ? "Copied" : "Copy email text"}
                  </button>
                  <button
                    type="button"
                    className={styles.updateAlt}
                    onClick={openInGmail}
                  >
                    Open in Gmail
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
