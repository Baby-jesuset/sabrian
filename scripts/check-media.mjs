import fs from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const publicDir = path.join(root, 'public');
const pages = [
  'index.html',
  'about/index.html',
  'contact/index.html',
  'services/index.html',
  'work/index.html',
];
const errors = [];
const pageSizes = [];

function attr(tag, name) {
  return tag.match(new RegExp(`\\b${name}="([^"]*)"`, 'i'))?.[1] ?? null;
}

async function checkLocalUrl(url, page) {
  if (!url?.startsWith('/') || url.startsWith('//')) return;
  const filePath = path.join(publicDir, decodeURIComponent(url).replace(/^\//, '').split('?')[0]);
  try {
    await fs.access(filePath);
  } catch {
    errors.push(`${page}: missing ${url}`);
  }
}

for (const relativePage of pages) {
  const pagePath = path.join(publicDir, relativePage);
  const html = await fs.readFile(pagePath, 'utf8');
  pageSizes.push({ page: relativePage, bytes: Buffer.byteLength(html) });

  for (const tag of html.match(/<img\b[^>]*>/g) ?? []) {
    const src = attr(tag, 'src');
    if (!attr(tag, 'width') || !attr(tag, 'height')) errors.push(`${relativePage}: image missing width/height: ${src}`);
    if (attr(tag, 'decoding') !== 'async') errors.push(`${relativePage}: image missing decoding=async: ${src}`);
    if (!attr(tag, 'loading')) errors.push(`${relativePage}: image missing loading mode: ${src}`);
    if (src?.startsWith('/_astro/optimized/')) {
      if (attr(tag, 'data-responsive-image') !== 'true') errors.push(`${relativePage}: generated image lacks responsive marker: ${src}`);
      const start = html.lastIndexOf('<picture', html.indexOf(tag));
      const end = html.indexOf('</picture>', html.indexOf(tag));
      const picture = start >= 0 && end >= 0 ? html.slice(start, end + 10) : '';
      for (const type of ['image/avif', 'image/webp']) {
        if (!picture.includes(`type="${type}"`) || !picture.includes('sizes=')) errors.push(`${relativePage}: missing ${type} srcset or sizes for ${src}`);
      }
    }
    await checkLocalUrl(src, relativePage);
    for (const source of attr(tag, 'srcset')?.split(',') ?? []) {
      const url = source.trim().split(/\s+/)[0];
      await checkLocalUrl(url, relativePage);
    }
  }

  for (const tag of html.match(/<source\b[^>]*>/g) ?? []) {
    for (const source of attr(tag, 'srcset')?.split(',') ?? []) {
      const url = source.trim().split(/\s+/)[0];
      await checkLocalUrl(url, relativePage);
    }
  }

  for (const attrName of ['data-front', 'data-back']) {
    for (const value of [...html.matchAll(new RegExp(`${attrName}="([^"]+)"`, 'g'))].map((match) => match[1])) {
      await checkLocalUrl(value, relativePage);
    }
  }
}

const about = await fs.readFile(path.join(publicDir, 'about/index.html'), 'utf8');
if (about.includes('/_astro/about-location.jpg')) errors.push('About page still references the old separate location image.');
if (!about.includes('data-source-image="project-bwindi.jpg"')) errors.push('About page is not using the shared Bwindi project image.');
if (!about.includes('fetchpriority="high"')) errors.push('About page lanyard LCP image is missing fetchpriority=high.');

if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Media checks passed for ${pages.length} pages.`);
  for (const page of pageSizes) console.log(`${page.page}: ${page.bytes.toLocaleString()} HTML bytes`);
}
