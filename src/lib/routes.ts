// Known first-release routes (docs/implementation-plan.md §1). Developer-owned, not CMS content.
//
// Used by the content schemas (src/content.config.ts) to reject `href` values that point at
// routes the site does not build, and importable from scripts/check-dist.mjs: this file has no
// imports and uses only erasable TypeScript, so Node 24 can load it directly
// (`import { isKnownRoute } from '../src/lib/routes.ts'`).

/** Course slugs (§2). Each must match a file in src/content/courses/<slug>.md. */
export const courseSlugs = [
  'reactive-to-proactive-decision-making',
  'people-management-in-complex-times',
  'change-management-that-takes-people-with-you',
  'civil-society-change-management',
  'responding-with-confidence-in-times-of-crisis',
  'escaping-the-ivory-tower',
  'accessing-the-ivory-tower',
] as const;

export type CourseSlug = (typeof courseSlugs)[number];

/** Every public, indexable route, with the trailing slash the site uses (`trailingSlash: 'always'`). */
export const knownRoutes: readonly string[] = [
  '/',
  '/about/',
  '/about/who-we-are/',
  '/services/',
  '/services/corporate/',
  '/services/non-corporate/',
  '/services/research-reviews/',
  '/services/cost-of-business-as-usual/',
  '/services/strategic-support/',
  '/services/training/',
  ...courseSlugs.map((slug) => `/services/training/${slug}/`),
  '/insights/',
  '/insights/speakers/',
  '/get-involved/work-with-us/',
  '/get-involved/write-for-us/',
  '/get-involved/editorial-guidelines/',
  '/contact/',
  '/contact/press/',
  '/privacy/',
  '/accessibility/',
];

const knownRouteSet = new Set(knownRoutes);

/** Path part of an internal href, without `?query` or `#fragment`. */
export function routePath(href: string): string {
  return href.split(/[?#]/, 1)[0] ?? '';
}

/** True for an internal path (optionally with query or fragment) whose page is in `knownRoutes`. */
export function isKnownRoute(href: string): boolean {
  return href.startsWith('/') && !href.startsWith('//') && knownRouteSet.has(routePath(href));
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** True for `mailto:` followed by one plausible address (query such as `?subject=` allowed). */
export function isMailto(href: string): boolean {
  if (!href.startsWith('mailto:')) return false;
  return emailPattern.test(decodeURIComponent(href.slice('mailto:'.length).split('?', 1)[0] ?? ''));
}

/** True for an absolute `https:` URL. Plain `http:` is rejected. */
export function isExternalHttps(href: string): boolean {
  try {
    return new URL(href).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Validates an `href` entered in content: a known internal route, a `mailto:` link or an
 * `https:` URL. Rejects `#`, empty strings, relative paths and routes outside §1.
 */
export function isValidContentHref(href: string): boolean {
  return isKnownRoute(href) || isMailto(href) || isExternalHttps(href);
}

/** Human-readable reason, for schema error messages. */
export function describeInvalidHref(href: string): string {
  if (href.trim() === '' || href.startsWith('#')) return `"${href}" is not a real link; use a page route, mailto: or https: URL`;
  if (href.startsWith('/')) {
    const path = routePath(href);
    if (!path.endsWith('/')) return `"${href}" must end with a slash (e.g. "${path}/")`;
    return `"${href}" is not a route this site builds; see knownRoutes in src/lib/routes.ts`;
  }
  if (href.startsWith('http:')) return `"${href}" must use https:`;
  if (href.startsWith('mailto:')) return `"${href}" is not a valid email link`;
  return `"${href}" must be a page route starting with "/", a mailto: link or an https: URL`;
}
