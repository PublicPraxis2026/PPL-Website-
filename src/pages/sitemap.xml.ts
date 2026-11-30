import { getCollection } from 'astro:content';

export const prerender = true;

const escapeXml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

// Routes for the `landing` singletons, keyed by their `page` field.
const landingPaths = {
  home: '/',
  'what-we-do': '/about/',
  'who-we-are': '/about/who-we-are/',
  services: '/services/',
  training: '/services/training/',
  insights: '/insights/',
} as const;

// The 404 page and style guide are not collection entries, so they are never listed.
export async function GET() {
  const site = import.meta.env.SITE;
  const pages = await getCollection('pages');
  const landing = await getCollection('landing');
  const services = await getCollection('services');
  const courses = await getCollection('courses');
  // A Set, because '/' is listed both literally and by the home landing entry.
  const paths = [...new Set([
    '/',
    ...landing.map((entry) => landingPaths[entry.data.page]),
    ...services.map((service) => `/services/${service.id}/`),
    ...courses.filter((course) => course.data.pagePublished).map((course) => `/services/training/${course.id}/`),
    ...pages.map((page) => `/${page.id}/`),
  ])];
  const urls = site
    ? paths.map((path) => `  <url><loc>${escapeXml(new URL(path, site).toString())}</loc></url>`).join('\n')
    : '';
  const notice = site ? '' : '\n  <!-- Set SITE_URL to the public origin before production deployment. -->';

  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${notice}${urls ? `\n${urls}\n` : '\n'}</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
