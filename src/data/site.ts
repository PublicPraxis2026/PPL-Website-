// Site-wide settings. Values live in site.json so a git-based CMS can edit them;
// this module validates them at build time and exports a typed object.
import { z } from 'astro/zod';
import raw from './site.json';

const email = z.email({ error: 'must be an email address, e.g. "hello@example.org"' });
/** An address, or '' / null / missing while it awaits sign-off (S4). Blank values become undefined. */
const optionalEmail = z.preprocess(
  (value) => (value === null || (typeof value === 'string' && value.trim() === '') ? undefined : value),
  email.optional(),
);
const httpsUrl = z.url({ protocol: /^https$/, error: 'must be an https:// URL' });

export const siteSchema = z.strictObject({
  /** Public contact address used for mailto: links (Contact, footer, Write for Us). Leave empty until approved (S4); links are omitted. */
  contactEmail: optionalEmail,
  /** Address for media enquiries (Press and Media). Leave empty until approved (S4); links are omitted. */
  pressEmail: optionalEmail,
  /** Airtable consultant directory form (Work with Us, Contact). */
  consultantDirectoryUrl: httpsUrl,
  /** Airtable press mailing list form (Press and Media). */
  pressListUrl: httpsUrl,
  /** Footer legal-entity line, e.g. company name and number. Omitted from the footer until set. */
  legalEntity: z.string().trim().min(1).optional(),
  /** Completes "We aim to respond within …", e.g. "5 business days". */
  responseTime: z.string().trim().min(1),
  /**
   * Values that are entered but not yet approved by the client, or missing.
   * Keep in step with docs/implementation-plan.md §6. Should be empty at launch.
   */
  pendingSignOff: z
    .array(
      z.object({
        field: z.string().min(1),
        signOff: z.string().regex(/^[SD]\d+$/, 'must be a sign-off ID such as "S4"'),
        note: z.string().min(1),
      }),
    )
    .default([]),
});

export type SiteSettings = z.infer<typeof siteSchema>;

const parsed = siteSchema.safeParse(raw);

if (!parsed.success) {
  throw new Error(`Invalid src/data/site.json:\n${z.prettifyError(parsed.error)}`);
}

export const site: SiteSettings = parsed.data;

/**
 * `mailto:` href for an address from the settings, or undefined while the address is unset (S4).
 * Render the link only when this returns a value, so no empty `mailto:` is ever published.
 */
export function mailto(address: string | undefined, subject?: string): string | undefined {
  if (!address) return undefined;
  return `mailto:${address}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`;
}
