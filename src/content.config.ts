// Content collections (docs/implementation-plan.md §2).
//
// Every field is plain front matter (string, date, URL, list of objects) so a git-based CMS can
// edit it. Schemas are strict where a typo would silently drop content, and every `href` is checked
// against the routes in src/lib/routes.ts. Unresolved client facts are entered as given and marked
// with a `# TODO(S<n>)` YAML comment, never guessed.
import { defineCollection, reference } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { preserveWrittenSessionDays } from './lib/written-dates';
import { courseSlugs, describeInvalidHref, isValidContentHref } from './lib/routes';
import { praxisStages } from './lib/stages';
import statisticsData from './content/statistics.json';

// ---------------------------------------------------------------------------------------------
// Shared field types
// ---------------------------------------------------------------------------------------------

const text = z.string().trim().min(1, 'must not be empty');

/** Paragraphs of plain text, one list item per paragraph. */
const paragraphs = z.array(text).min(1, 'needs at least one paragraph');

const stage = z.enum(praxisStages, { error: `must be one of ${praxisStages.join(', ')}` });

/** Internal route (must exist), `mailto:` or `https:` URL. Never `#` or empty. */
const href = z
  .string()
  .trim()
  .refine(isValidContentHref, { error: (issue) => describeInvalidHref(String(issue.input)) });

const httpsUrl = z.url({ protocol: /^https$/, error: 'must be an https:// URL' });

const eventbriteUrl = z.url({
  protocol: /^https$/,
  hostname: /(^|\.)eventbrite(\.[a-z]{2,3}){1,2}$/,
  error: 'must be an https:// Eventbrite URL',
});

/**
 * A CMS writes a cleared field as '' or null. Treat both as absent so `optional()` fields are omitted
 * and `withDefault()` fields fall back to their default.
 */
const blankToUndefined = (value: unknown) =>
  value === null || (typeof value === 'string' && value.trim() === '') ? undefined : value;

const optional = <Schema extends z.ZodType>(schema: Schema) => z.preprocess(blankToUndefined, schema.optional());

const withDefault = <Schema extends z.ZodType>(schema: Schema, value: z.util.NoUndefined<z.core.output<Schema>>) =>
  z.preprocess(blankToUndefined, schema.default(value));

/**
 * Calendar date. Accepts a YAML date (2027-01-12) or a quoted string, and keeps the day as written
 * even when a CMS adds a time and offset (2027-01-12T00:30:00+01:00 is 12 January). Unquoted
 * timestamps are restored to their written day by preserveWrittenSessionDays() in the loader.
 * Stored as UTC midnight of that day.
 */
const writtenDatePattern =
  /^(\d{4}-\d{2}-\d{2})(?:[Tt ]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?\s*(?:Z|[+-]\d{1,2}(?::?\d{2})?)?)?$/;
const date = z.preprocess(
  (value) => {
    if (typeof value !== 'string') return value;
    const day = writtenDatePattern.exec(value.trim())?.[1];
    if (!day) return value;
    const parsed = new Date(`${day}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(day) ? parsed : value;
  },
  z
    .date({ error: 'must be a date in the form YYYY-MM-DD' })
    .refine((value) => value.getTime() % 86_400_000 === 0, {
      error: 'could not tell which day this timestamp was written for; write the date as YYYY-MM-DD',
    }),
);

const cta = z.strictObject({
  /** Small upper-case line above the heading, e.g. "Your Next Chapter Starts With a Conversation". */
  eyebrow: optional(text),
  heading: text,
  text: optional(text),
  label: text,
  href,
});

const titledText = z.strictObject({ title: text, text });

/** Praxis stages a service covers, in source order, e.g. [PROBE, PROGRESS] ("PROBE - PROGRESS"). */
const stages = withDefault(z.array(stage), []);

/** A link with its own text, e.g. "Corporate Services" → /services/corporate/. */
const link = z.strictObject({ label: text, href });

const card = z.strictObject({
  stage: optional(stage),
  /** Several stages (service cards, p.26-36). Shown after `stage` if both are set. */
  stages,
  title: text,
  tagline: optional(text),
  text,
  href,
});

const order = z.number().int().nonnegative();

/** A known id from statistics.json. Checked here so an unknown id fails the build, not just logs. */
const statisticIds = statisticsData.map((stat) => stat.id);
const statisticId = z
  .string()
  .refine((id) => statisticIds.includes(id), {
    error: (issue) => `"${String(issue.input)}" is not an id in src/content/statistics.json (${statisticIds.join(', ')})`,
  });

// ---------------------------------------------------------------------------------------------
// statistics: src/content/statistics.json
// ---------------------------------------------------------------------------------------------

const statistics = defineCollection({
  loader: file('src/content/statistics.json'),
  schema: z
    .strictObject({
      id: z.string().regex(/^[a-z0-9-]+$/, 'must be lower-case words joined by hyphens'),
      /** The highlighted figure. Must appear verbatim in `text`. */
      figure: text,
      /** The full sentence as published. */
      text,
      /** Publisher name used as the link text for the source. */
      sourceLabel: text,
      sourceUrl: httpsUrl,
    })
    .refine((stat) => stat.text.includes(stat.figure), {
      error: 'text must contain the figure exactly as written',
      path: ['figure'],
    }),
});

// ---------------------------------------------------------------------------------------------
// courses: src/content/courses/<slug>.md
// Body: long description and "What Makes This Course Different?" (Markdown). Empty until
// `pagePublished: true`.
//
// All seven courses are listed on /services/training/ from the start, but a course page is built
// only once its full copy is entered. `pagePublished` switches the entry between two shapes:
//   false: card fields only (p.37-40). No course page, no sitemap entry, cards show no link.
//   true:  card fields plus every page field below. The page is built at
//          /services/training/<slug>/ and cards and the Upcoming row link to it.
// ---------------------------------------------------------------------------------------------

const session = z.strictObject({
  date,
  /** Omit until supplied (S3): the page then shows "Booking opens soon" linking to /contact/. */
  eventbriteUrl: optional(eventbriteUrl),
  /** Optional short note shown with the date, e.g. "Online". */
  note: optional(text),
});

/** Fields every course has, whether or not its page is built: the training-index card (p.37-40). */
const courseCardFields = {
  title: text,
  /** Shorter title for cards and the Upcoming row. Falls back to `title`. */
  shortTitle: optional(text),
  stage,
  /** Card text on /services/training/; also the course page's meta description. */
  summary: text,
  /** e.g. "4 Hours" or "16.5 contact hours and 6 non-contact hours". Single source for cards and page. */
  timeCommitment: text,
  focus: text,
  /** Open-course dates. Past dates are filtered out at build (§5). */
  sessions: withDefault(z.array(session), []).refine(
    (list) => new Set(list.map((s) => s.date.toISOString())).size === list.length,
    'two sessions have the same date',
  ),
  /** Shown only when set (S3). */
  price: optional(text),
  /** Position on the training index and in ties on the Upcoming row. */
  order,
};

/** Fields required once the course page is built (`pagePublished: true`). */
const coursePageFields = {
  /** Three-part strapline, e.g. "Anticipate Challenges. Navigate Complexity. Act With Confidence." */
  tagline: text,
  /** Hero lead paragraphs on the course page. */
  intro: paragraphs,
  /** Paragraphs shown before "Did You Know?" when the source puts them first (pilot, p.44). Omit otherwise. */
  context: withDefault(z.array(text), []),
  /** Programme length shown above the breakdown, e.g. "6 weeks". */
  duration: optional(text),
  /** Contact time breakdown, e.g. "5 x 2.5-hour weekly guided sessions." */
  breakdown: withDefault(z.array(text), []),
  format: optional(text),
  delivery: z.strictObject({
    open: text,
    commissioned: text,
  }),
  /** e.g. "Speak to us about commissioning private training for your organisation." Links to /contact/. */
  commissionText: text,
  /**
   * Closing heading above the Contact link. Defaults to "Or Speak To Us About Commissioning Private
   * Training For Your Organisation."; the two Ivory Tower courses end differently in the source.
   */
  commissionHeading: optional(text),
  audience: z.strictObject({
    intro: text,
    items: z.array(text).min(1),
    /** Paragraphs after the list, e.g. "It is particularly relevant…". */
    notes: withDefault(z.array(text), []),
  }),
  modules: z.array(titledText).min(1, 'needs at least one module'),
  takeaways: z.strictObject({
    intro: text,
    items: z.array(text).min(1),
    /** Paragraphs after the list, e.g. "You will leave with…". */
    notes: withDefault(z.array(text), []),
  }),
  /** Ids from src/content/statistics.json, in display order. */
  statistics: withDefault(z.array(statisticId.pipe(reference('statistics'))), []),
};

const courses = defineCollection({
  loader: preserveWrittenSessionDays(glob({
    pattern: '*.md',
    base: './src/content/courses',
    generateId: ({ entry }) => {
      const slug = entry.replace(/\.md$/, '');
      if (!(courseSlugs as readonly string[]).includes(slug)) {
        throw new Error(
          `src/content/courses/${entry}: "${slug}" is not a known course slug. Add it to courseSlugs in src/lib/routes.ts or rename the file.`,
        );
      }
      return slug;
    },
  })),
  schema: z.discriminatedUnion(
    'pagePublished',
    [
      z.strictObject({ pagePublished: z.literal(false), ...courseCardFields }),
      z.strictObject({ pagePublished: z.literal(true), ...courseCardFields, ...coursePageFields }),
    ],
    { error: 'pagePublished must be true (course page built) or false (training-index card only)' },
  ),
});

// ---------------------------------------------------------------------------------------------
// services: src/content/services/{corporate,non-corporate,research-reviews,
//           cost-of-business-as-usual,strategic-support}.md. Front matter only (body unused):
//   audience (corporate, non-corporate, p.31-36): hero, "What We Offer" text, service cards.
//   service (the three service pages, p.86-92): hero, offerings, ✓ benefits, areas.
// Pages: src/pages/services/[slug].astro.
// ---------------------------------------------------------------------------------------------

const serviceBase = {
  title: text,
  /** Meta description. */
  description: text,
  /** Upper-case line above the title (audience pages). */
  eyebrow: optional(text),
  stages,
  tagline: optional(text),
  /** Hero lead paragraphs. */
  intro: paragraphs,
  cta,
};

const services = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/services' }),
  schema: z.discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('audience'),
      ...serviceBase,
      /** "What We Offer" paragraph, followed by a link to the Praxis Progression on /services/. */
      offerIntro: text,
      /** Sentence and link before the service rows (p.31, 34). */
      offerCta: optional(z.strictObject({ text, label: text, href })),
      cards: z.array(card).min(1),
    }),
    z.strictObject({
      kind: z.literal('service'),
      ...serviceBase,
      offerings: z.array(titledText).min(1),
      benefits: withDefault(z.array(text), []),
      /** e.g. "Our Areas of Expertise" or "Where This Can Help". Required when `areas` is set. */
      areasHeading: optional(text),
      areas: withDefault(z.array(titledText), []),
    }).refine((entry) => entry.areas.length === 0 || entry.areasHeading !== undefined, {
      error: 'areasHeading is required when areas are listed',
      path: ['areasHeading'],
    }),
  ]),
});

// ---------------------------------------------------------------------------------------------
// landing: src/content/landing/{home,what-we-do,who-we-are,services,training,insights}.md
// One singleton per bespoke page, discriminated by `page`. Each variant starts from the same
// generic sections; page-specific fields are added to that page's variant in Phase 2.
// Templates look sections up by `id`, so ids are part of the page's contract with its template.
// ---------------------------------------------------------------------------------------------

/** Titled block inside a section: a principle, a Praxis stage, a model area or an Insights item. */
const entry = z.strictObject({
  title: text,
  eyebrow: optional(text),
  subheading: optional(text),
  text: withDefault(z.array(text), []),
  links: withDefault(z.array(link), []),
});

/** Paragraph that may be set in bold (long-form text such as Our Story). */
const block = z.strictObject({ text, emphasis: withDefault(z.boolean(), false) });

/** A statistic from statistics.json. `text` replaces its sentence where a page words it differently. */
const sectionStatistic = z
  .strictObject({ id: statisticId, text: optional(text) })
  .refine((stat) => !stat.text || stat.text.includes(statisticsData.find((s) => s.id === stat.id)?.figure ?? ''), {
    error: 'text must contain the statistic figure exactly as written in statistics.json',
    path: ['text'],
  });

const section = z.strictObject({
  /** Stable anchor and template key, e.g. "our-approach". */
  id: z.string().regex(/^[a-z0-9-]+$/, 'must be lower-case words joined by hyphens'),
  heading: text,
  eyebrow: optional(text),
  subheading: optional(text),
  text: withDefault(z.array(text), []),
  items: withDefault(z.array(text), []),
  cards: withDefault(z.array(card), []),
  entries: withDefault(z.array(entry), []),
  blocks: withDefault(z.array(block), []),
  statistics: withDefault(z.array(sectionStatistic), []),
  links: withDefault(z.array(link), []),
  cta: optional(cta),
});

const landingBase = {
  title: text,
  /** Meta description. */
  description: text,
  eyebrow: optional(text),
  tagline: optional(text),
  intro: withDefault(z.array(text), []),
  sections: withDefault(z.array(section), []).refine(
    (list) => new Set(list.map((s) => s.id)).size === list.length,
    'section ids must be unique',
  ),
  cta: optional(cta),
};

const landingVariant = <Page extends string>(page: Page) =>
  z.strictObject({ page: z.literal(page), ...landingBase });

const landing = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/landing' }),
  schema: z.discriminatedUnion('page', [
    landingVariant('home'),
    landingVariant('what-we-do'),
    landingVariant('who-we-are'),
    // /services/ (p.25-30): "Who We Serve" audiences and extra links beside the closing CTA.
    z.strictObject({
      page: z.literal('services'),
      ...landingBase,
      /** Link under the hero lead (p.26). */
      introLink: optional(link),
      audiences: z.array(z.strictObject({ title: text, text: paragraphs, links: z.array(link).min(1) })).min(1),
      /** Shown with the closing CTA, before its main link (p.30). */
      ctaLinks: withDefault(z.array(link), []),
    }),
    landingVariant('training'),
    landingVariant('insights'),
  ]),
});

// ---------------------------------------------------------------------------------------------
// people: src/content/people/<slug>.md. Body: bio (Markdown, may be empty).
// ---------------------------------------------------------------------------------------------

const people = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/people' }),
  schema: ({ image }) =>
    z
      .strictObject({
        name: text,
        credentials: optional(text),
        role: text,
        affiliation: optional(text),
        group: z.enum(['founder', 'advisory'], { error: 'must be "founder" or "advisory"' }),
        order,
        /** Approved portrait in src/assets/ (S7). Omitted, the card has no image slot. */
        photo: optional(image()),
        /** '' marks a decorative photo, so only null counts as absent here. */
        photoAlt: z.preprocess((value) => (value === null ? undefined : value), z.string().trim().optional()),
        /** Only published people are rendered (S6 consent). */
        published: withDefault(z.boolean(), false),
      })
      .refine((person) => !person.photo || person.photoAlt !== undefined, {
        error: 'photoAlt is required when photo is set',
        path: ['photoAlt'],
      }),
});

// ---------------------------------------------------------------------------------------------
// pages: src/content/pages/**. Body: Markdown.
// ---------------------------------------------------------------------------------------------

/**
 * A section whose link target is a site setting (src/data/site.json), not a literal URL, so an
 * address or Airtable link is entered once. Email links fall back to a note while the address is
 * unset (S4). `pressEmail` falls back to `contactEmail`.
 */
const pageAction = z.strictObject({
  /** Anchor, e.g. "pitch" for /get-involved/editorial-guidelines/#pitch. */
  id: z.string().regex(/^[a-z0-9-]+$/, 'must be lower-case words joined by hyphens'),
  heading: text,
  text: withDefault(z.array(text), []),
  subheading: optional(text),
  subtext: withDefault(z.array(text), []),
  /** "What to include" list, e.g. the fields of an on-hold form. */
  includeIntro: optional(text),
  include: withDefault(z.array(text), []),
  link: z.strictObject({
    label: text,
    to: z.enum(['contactEmail', 'pressEmail', 'consultantDirectoryUrl', 'pressListUrl']),
    /** mailto: subject line. */
    subject: optional(text),
  }),
  /** Adds "We aim to respond to queries within <responseTime>." from the settings. */
  responseTime: withDefault(z.boolean(), false),
  /** Small print after the link. */
  note: optional(text),
});

const pages = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/pages' }),
  schema: z.strictObject({
    title: text,
    eyebrow: optional(text),
    tagline: optional(text),
    /** Meta description and hero lead. */
    introduction: text,
    cta: optional(z.strictObject({ heading: text, text: optional(text), label: text, href })),
    /** Sections whose link comes from site settings (email, Airtable), rendered by components/page/SettingsAction.astro. */
    actions: withDefault(z.array(pageAction), []),
    /** Whether `actions` are shown before or after the Markdown body. */
    actionsPlacement: withDefault(z.enum(['before', 'after']), 'after'),
  }),
});

export const collections = { statistics, courses, services, landing, people, pages };
