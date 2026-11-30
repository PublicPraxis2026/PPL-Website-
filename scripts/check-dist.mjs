// Post-build assertions on dist/. Run after `npm run build`.
// `--launch` also rejects leftover placeholder text (docs/implementation-plan.md, Phase 6) and an
// empty contactEmail in src/data/site.json.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const args = process.argv.slice(2);
const unknown = args.filter((arg) => arg !== '--launch');
if (unknown.length > 0) {
  console.error(`unknown argument(s): ${unknown.join(' ')}`);
  process.exit(1);
}
const launch = args.includes('--launch');

const errors = [];
const fail = (message) => errors.push(message);

function htmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '_astro' ? [] : htmlFiles(path);
    return entry.name.endsWith('.html') ? [path] : [];
  });
}

const count = (html, pattern) => (html.match(pattern) ?? []).length;

const decode = (value) =>
  value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&hellip;/g, '…')
    .replace(/&amp;/g, '&');

const tagPattern = /<([a-z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
const attributePattern = /([^\s"'=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

// Start tags with their attributes. A valueless attribute has the value ''.
function startTags(markup) {
  return [...markup.matchAll(tagPattern)].map(([, name, rest]) => ({
    name: name.toLowerCase(),
    attributes: new Map(
      [...rest.matchAll(attributePattern)].map(([, key, double, single, bare]) => [
        key.toLowerCase(),
        decode(double ?? single ?? bare ?? ''),
      ]),
    ),
  }));
}

const origin = 'https://dist.invalid';

// The dist file a same-site href should resolve to and its #fragment (decoded, '' if none), or
// null for external and non-HTTP links.
function internalTarget(href, pageUrl) {
  const url = new URL(href, new URL(pageUrl, origin));
  if (url.origin !== origin) return null;
  const path = decodeURIComponent(url.pathname);
  return {
    file: join('dist', path.endsWith('/') ? `${path}index.html` : path),
    fragment: decodeURIComponent(url.hash.slice(1)),
  };
}

// Markup with comments and inline script/style bodies dropped, so their contents are not read as tags.
const stripNonMarkup = (html) => html.replace(/<!--[\s\S]*?-->|(<(script|style)\b[^>]*>)[\s\S]*?(<\/\2>)/gi, '$1$3');

// ids per HTML file, for #fragment checks.
const idCache = new Map();
function idsIn(file) {
  if (!idCache.has(file)) {
    const ids = new Set(
      startTags(stripNonMarkup(readFileSync(file, 'utf8')))
        .map(({ attributes }) => attributes.get('id'))
        .filter((id) => id !== undefined && id !== ''),
    );
    idCache.set(file, ids);
  }
  return idCache.get(file);
}

function checkLinksAndImages(page, tags) {
  const pageUrl = `/${relative('dist', page).split(sep).join('/')}`.replace(/index\.html$/, '');
  for (const { name, attributes } of tags) {
    if (name === 'img' && !attributes.has('alt')) {
      fail(`${page}: <img> without alt (src="${attributes.get('src') ?? ''}")`);
    }
    if (!['a', 'area', 'link'].includes(name) || !attributes.has('href')) continue;
    const href = attributes.get('href').trim();
    const rel = (attributes.get('rel') ?? '').toLowerCase().split(/\s+/);
    if (attributes.get('target')?.toLowerCase() === '_blank' && !rel.includes('noopener')) {
      fail(`${page}: target="_blank" without rel="noopener" (href="${href}")`);
    }
    if (href === '' || href === '#') {
      fail(`${page}: <${name}> with empty or "#" href`);
      continue;
    }
    // Browsers ignore ASCII tab/newline in URLs and the scheme is case-insensitive.
    if (/^javascript:/i.test(href.replace(/[\t\n\r]/g, ''))) {
      fail(`${page}: <${name}> with javascript: href`);
      continue;
    }
    if (/^mailto:(?:\?|$)/i.test(href)) {
      fail(`${page}: <${name}> with a mailto: href that has no address`);
      continue;
    }
    let target;
    try {
      target = internalTarget(href, pageUrl);
    } catch {
      fail(`${page}: malformed href "${href}"`);
      continue;
    }
    if (!target) continue;
    if (!(existsSync(target.file) && statSync(target.file).isFile())) {
      fail(`${page}: internal href "${href}" has no matching file (${target.file})`);
      continue;
    }
    if (target.fragment && target.file.endsWith('.html') && !idsIn(target.file).has(target.fragment)) {
      fail(`${page}: href "${href}" points to #${target.fragment}, but ${target.file} has no element with that id`);
    }
  }
}

// Checks visible text and the attributes that are read out or shown to people or search engines.
function checkPlaceholders(page, markup, tags) {
  const attributeText = tags.flatMap(({ name, attributes }) =>
    ['alt', 'title', 'aria-label', 'placeholder', ...(name === 'meta' ? ['content'] : [])].map(
      (key) => attributes.get(key) ?? '',
    ),
  );
  const text = [decode(markup.replace(tagPattern, ' ').replace(/<\/[^>]*>/g, ' ')), ...attributeText].join('\n');
  // PIC and BIO are matched case-sensitively so that ordinary words such as "bio" pass.
  for (const pattern of [/placeholder/i, /\bPIC\b/, /\bBIO\b/, /\[(?:\.\.\.|…)\]/]) {
    const match = text.match(pattern);
    if (match) fail(`${page}: launch check found "${match[0]}"`);
  }
}

const pages = htmlFiles('dist');
if (pages.length === 0) fail('no HTML pages found in dist/');

for (const page of pages) {
  const html = readFileSync(page, 'utf8');
  const expectOne = (label, pattern) => {
    const n = count(html, pattern);
    if (n !== 1) fail(`${page}: expected exactly one ${label}, found ${n}`);
  };
  expectOne('<h1>', /<h1[\s>]/g);
  expectOne('<main>', /<main[\s>]/g);
  expectOne('<title>', /<title>[^<]+<\/title>/g);
  expectOne('meta description', /<meta name="description" content="[^"]+"/g);
  // D015: pre-launch noindex. Fails when the launch flip happens, so the flip is deliberate.
  expectOne('noindex robots meta', /<meta name="robots" content="noindex, nofollow"/g);

  // Drop comments and inline script/style bodies so that their contents are not read as markup.
  const markup = stripNonMarkup(html);
  const tags = startTags(markup);
  checkLinksAndImages(page, tags);
  if (launch && page !== join('dist', 'style-guide', 'index.html')) checkPlaceholders(page, markup, tags);
}

for (const file of ['robots.txt', 'sitemap.xml']) {
  if (!existsSync(join('dist', file))) fail(`dist/${file} is missing`);
}

if (!existsSync('dist/_headers')) {
  fail('dist/_headers is missing');
} else if (readFileSync('dist/_headers', 'utf8') !== readFileSync('public/_headers', 'utf8')) {
  fail('dist/_headers differs from public/_headers');
}

if (launch) {
  const { contactEmail } = JSON.parse(readFileSync('src/data/site.json', 'utf8'));
  if (!contactEmail?.trim()) fail('src/data/site.json: launch check found an empty contactEmail');
}

if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`dist checks passed (${pages.length} pages)`);
