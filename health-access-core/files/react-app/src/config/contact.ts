/**
 * Configurable destination for provider-information update suggestions
 * submitted from the resource detail dialog.
 *
 * This is a static GitHub Pages app with no backend, so submissions are sent
 * via the user's own email client (a `mailto:` link). Change this constant to
 * route update suggestions to a different inbox. If a backend/forwarding
 * service is added later, this is the single value to point at it.
 */
export const UPDATE_RECIPIENT_EMAIL = "costarellainnovationsllc@gmail.com";

/** Subject-line prefix for update emails, so they're easy to filter. */
export const UPDATE_EMAIL_SUBJECT_PREFIX = "[{{COUNTY}} Access to Care: Provider Update]";
