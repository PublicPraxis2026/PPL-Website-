# Public Praxis Lab

Static Astro + TypeScript website for Public Praxis Lab. It contains the homepage, About, Services, training (all seven course pages published), Insights, Get Involved, Contact, Privacy and Accessibility pages, plus a 404 page, metadata and production header configuration. Some content and assets are still pending: for example, Privacy is a holding page, the contact addresses are empty and there are no approved images. Cloudflare Workers static assets (configured in `wrangler.jsonc`) is the intended deployment target, and WCAG 2.2 AA is the accessibility target. 

## Prerequisites

- Node.js 24.x LTS (`.nvmrc`; verified with 24.21.0). Astro 7.3.5 supports Node 22.12.0 or newer; this project selects Node 24 for a consistent development version.
- npm 11 (verified with 11.19.0, bundled with the tested Node archive).

Install Node 24 using your preferred Node version manager or the official Node.js distribution, then from this directory:

```sh
npm ci
npm run dev
```

The development server prints its local URL. Other commands:

```sh
npm run check    # Astro and TypeScript diagnostics
npm run build    # Static output in dist/
npm run preview  # Preview the built site locally
node scripts/check-dist.mjs           # Checks on dist/ after a build
node scripts/check-dist.mjs --launch  # Also fails on placeholder text or an empty contactEmail
```

Astro's CLI may create a local telemetry preference. In a restricted environment, prefix a command with `ASTRO_TELEMETRY_DISABLED=1` to avoid that write. This does not change the built website.

## Current structure

```text
astro.config.mjs          Static output and optional SITE_URL configuration
src/layouts/             Shared HTML shell, metadata and skip link
src/components/          Header, footer, editorial page template and page-section components
src/content/pages/       Editable Markdown pages built at /<path>/ (Speakers, Get Involved, Contact, Press, Privacy, Accessibility); `actions` add email and Airtable links from site.json
src/content/statistics.json  Shared statistics with source links
src/content/courses/     One file per course (seven); `pagePublished: false` entries are training-index cards only
src/content/landing/     Copy for bespoke pages (home.md for /, what-we-do.md for /about/, who-we-are.md for /about/who-we-are/, training.md for /services/training/, services.md for /services/, insights.md for /insights/)
src/content/people/      One file per person on Who We Are; only `published: true` entries are shown (S6)
src/content/services/    Corporate, Non-Corporate and the three service pages (/services/<slug>/)
src/content.config.ts    Collection schemas: statistics, courses, services, landing, people, pages
src/data/site.{json,ts}  Site settings (contact addresses, Airtable links) validated at build; contact and press addresses stay empty, and their links omitted, until approved (S4)
src/lib/routes.ts        Known routes and the content href check (also importable by scripts)
src/lib/stages.ts        The six Praxis stages
src/lib/written-dates.ts Keeps course session dates on the day as written
src/data/navigation.ts   Navigation links (single source for header and footer)
src/pages/               Homepage, collection routes, 404, style guide, robots and sitemap
src/styles/              Global tokens and reusable visual primitives
public/                  Local favicon, fonts/licence and Cloudflare _headers
docs/                    Implementation plan and content map (including wording changes for sign-off)
content_brief/           Client content document (Word and PDF)
```

The build produces 28 HTML files:

- the homepage, `/about/`, `/about/who-we-are/` and `/insights/`;
- `/services/`, five `/services/<slug>/` pages, `/services/training/` and seven course pages;
- eight pages built by `src/pages/[...slug].astro` from `src/content/pages/`: `/accessibility/`, `/contact/`, `/contact/press/`, `/get-involved/editorial-guidelines/`, `/get-involved/work-with-us/`, `/get-involved/write-for-us/`, `/insights/speakers/` and `/privacy/`;
- `404.html` (served for unknown URLs via `not_found_handling` in `wrangler.jsonc`) and the temporary, non-indexable `/style-guide`.

The sitemap is generated from the content collections and excludes the 404 page and style guide. Header and footer links live in `src/data/navigation.ts`. Keep missing content visibly identified until approved replacements are supplied.

The training index lists every file in `src/content/courses/`. A course's page is built, linked from its card and the Upcoming row, and listed in the sitemap only once its entry has `pagePublished: true`, which makes every course-page field required; with `false` the entry holds card fields only and its card has no link. Unresolved course facts are marked `# TODO(S2)` in the course files.

The header is sticky at 62rem and wider, with `scroll-padding-top` keeping focused content clear of it. Native navigation disclosures have one small inline JavaScript module for mobile-menu behaviour, Escape handling and focus return. Navigation remains available without JavaScript. Fonts and other assets are self-hosted; the site has no forms, analytics, tracking or backend.

Set the build environment variable `SITE_URL` to the confirmed public HTTPS origin to generate absolute canonical URLs, sitemap locations and the robots sitemap directive. Without it, the build intentionally omits host-specific values. Cloudflare security headers (Workers static assets `_headers`) are configured in `public/_headers`; their deployed enforcement still requires verification.

# PPL-Website-
