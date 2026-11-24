import fs from 'node:fs';
import path from 'node:path';

const DIST_DIR = path.resolve(import.meta.dirname, '../dist');
const BASE_HTML_PATH = path.join(DIST_DIR, 'index.html');
const SITE_ORIGIN = 'https://map.betteralcala.org';

const ROUTE_META = [
  {
    route: '/facilities',
    title: 'Public Facilities Directory | BetterAlcala Map',
    description:
      'Verified OpenStreetMap directory of schools, barangay halls, health stations, police, fire stations, and markets in Alcala, Pangasinan.',
  },
  {
    route: '/projects',
    title: 'Project Street View Verification | BetterAlcala Map',
    description:
      'Verify GAA and DPWH infrastructure projects across Alcala, Pangasinan with interactive map pins, Satellite imagery, and Google Street View.',
  },
  {
    route: '/barangays',
    title: '21 Barangays Directory | BetterAlcala Map',
    description:
      'Explore all 21 PSGC barangays in Alcala, Pangasinan with mapped public facilities, population stats, and funded infrastructure projects.',
  },
];

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function injectMeta(html, { route, title, description }) {
  const canonicalUrl = `${SITE_ORIGIN}${route}`;
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description);

  return html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/>/,
      `<meta name="description" content="${safeDesc}" />`
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[\s\S]*?"\s*\/>/,
      `<link rel="canonical" href="${canonicalUrl}" />`
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[\s\S]*?"\s*\/>/,
      `<meta property="og:url" content="${canonicalUrl}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[\s\S]*?"\s*\/>/,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/>/,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[\s\S]*?"\s*\/>/,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s*\/>/,
      `<meta name="twitter:description" content="${safeDesc}" />`
    );
}

function main() {
  if (!fs.existsSync(BASE_HTML_PATH)) {
    throw new Error(`Missing ${BASE_HTML_PATH}. Run vite build first.`);
  }

  const baseHtml = fs.readFileSync(BASE_HTML_PATH, 'utf8');

  for (const item of ROUTE_META) {
    const outDir = path.join(DIST_DIR, item.route.replace(/^\//, ''));
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, 'index.html');
    fs.writeFileSync(outPath, injectMeta(baseHtml, item), 'utf8');
  }

  console.log(`Prerendered SEO meta tags for ${ROUTE_META.length} routes in dist/.`);
}

main();
