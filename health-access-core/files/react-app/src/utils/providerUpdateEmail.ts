import type { Resource } from "../types/resource";
import {
  UPDATE_RECIPIENT_EMAIL,
  UPDATE_EMAIL_SUBJECT_PREFIX,
} from "../config/contact";

/** The editable fields a user can suggest corrections to. */
export interface ProviderUpdateFields {
  name: string;
  addr: string;
  city: string;
  zip: string;
  phone: string;
  web: string;
  specialty: string;
}

export interface ProviderUpdateSubmission {
  fields: ProviderUpdateFields;
  notes: string;
  /** Optional contact info for the submitter, so Mike can follow up. */
  submitterName: string;
  submitterEmail: string;
}

/** Pull the editable fields out of a Resource as the form's starting values. */
export function fieldsFromResource(r: Resource): ProviderUpdateFields {
  return {
    name: r.name ?? "",
    addr: r.addr ?? "",
    city: r.city ?? "",
    zip: r.zip ?? "",
    phone: r.phone ?? "",
    web: r.web ?? "",
    specialty: r.specialty ?? "",
  };
}

const FIELD_LABELS: Record<keyof ProviderUpdateFields, string> = {
  name: "Name",
  addr: "Address",
  city: "City",
  zip: "ZIP",
  phone: "Phone",
  web: "Website",
  specialty: "Specialty",
};

/**
 * Build the formatted plain-text email body for a provider-update suggestion.
 * Shows the provider's id, then a per-field "Current → Suggested" diff for any
 * field the user changed, then unchanged fields for context, then notes and
 * submitter contact. Kept as plain text so it renders cleanly in any client.
 */
export function buildEmailBody(
  original: Resource,
  submission: ProviderUpdateSubmission,
): string {
  const orig = fieldsFromResource(original);
  const { fields, notes, submitterName, submitterEmail } = submission;

  const keys = Object.keys(FIELD_LABELS) as (keyof ProviderUpdateFields)[];
  const changed = keys.filter((k) => fields[k].trim() !== orig[k].trim());
  const unchanged = keys.filter((k) => fields[k].trim() === orig[k].trim());

  const lines: string[] = [];
  lines.push("Provider information update suggestion");
  lines.push("======================================");
  lines.push("");
  lines.push(`Provider: ${original.name}`);
  lines.push(`Record ID: ${original.id}`);
  lines.push(`Type: ${original.type}`);
  lines.push("");

  if (changed.length > 0) {
    lines.push("SUGGESTED CHANGES");
    lines.push("-----------------");
    for (const k of changed) {
      lines.push(`${FIELD_LABELS[k]}:`);
      lines.push(`  Current:   ${orig[k] || "(blank)"}`);
      lines.push(`  Suggested: ${fields[k] || "(blank)"}`);
    }
    lines.push("");
  } else {
    lines.push("(No field values were changed.)");
    lines.push("");
  }

  if (unchanged.length > 0) {
    lines.push("UNCHANGED FIELDS (for reference)");
    lines.push("--------------------------------");
    for (const k of unchanged) {
      lines.push(`${FIELD_LABELS[k]}: ${orig[k] || "(blank)"}`);
    }
    lines.push("");
  }

  if (notes.trim()) {
    lines.push("NOTES");
    lines.push("-----");
    lines.push(notes.trim());
    lines.push("");
  }

  lines.push("SUBMITTED BY");
  lines.push("------------");
  lines.push(`Name:  ${submitterName.trim() || "(not provided)"}`);
  lines.push(`Email: ${submitterEmail.trim() || "(not provided)"}`);

  return lines.join("\n");
}

/** Build the `mailto:` URL (recipient + subject + body) for a submission. */
export function buildMailtoUrl(
  original: Resource,
  submission: ProviderUpdateSubmission,
): string {
  const subject = `${UPDATE_EMAIL_SUBJECT_PREFIX} ${original.name} (${original.id})`;
  const body = buildEmailBody(original, submission);
  const params = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return `mailto:${encodeURIComponent(UPDATE_RECIPIENT_EMAIL)}?${params}`;
}

/**
 * Build a Gmail "compose" URL that opens a pre-filled message in a browser
 * tab, independent of any OS default mail handler. Useful when `mailto:` does
 * nothing because no desktop mail client is registered.
 */
export function buildGmailComposeUrl(
  original: Resource,
  submission: ProviderUpdateSubmission,
): string {
  const subject = `${UPDATE_EMAIL_SUBJECT_PREFIX} ${original.name} (${original.id})`;
  const body = buildEmailBody(original, submission);
  const params = new URLSearchParams({
    view: "cm",
    fs: "1",
    to: UPDATE_RECIPIENT_EMAIL,
    su: subject,
    body,
  });
  return `https://mail.google.com/mail/?${params.toString()}`;
}

/**
 * Build a single copyable block (recipient + subject + body) for users whose
 * setup opens neither a mail client nor Gmail — they can paste this into
 * whatever email tool they use.
 */
export function buildCopyableText(
  original: Resource,
  submission: ProviderUpdateSubmission,
): string {
  const subject = `${UPDATE_EMAIL_SUBJECT_PREFIX} ${original.name} (${original.id})`;
  const body = buildEmailBody(original, submission);
  return [
    `To: ${UPDATE_RECIPIENT_EMAIL}`,
    `Subject: ${subject}`,
    "",
    body,
  ].join("\n");
}
