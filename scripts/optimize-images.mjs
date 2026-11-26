import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';

const root = process.cwd();
const sourceDir = path.join(root, 'assets', 'source-images');
const publicDir = path.join(root, 'public');
const outputDir = path.join(publicDir, '_astro', 'optimized');
const publicOutputPath = '/_astro/optimized';

const images = [
  ...[
    'project-photographer.jpg',
    'project-junior-ai.jpg',
    'project-mrkt-edge.jpg',
    'project-mrkt-edge-terminal.jpg',
    'project-bwindi.jpg',
    'project-pearl-bridge.jpg',
    'project-fb-hardware.jpg',
    'project-portfolio.jpg',
  ].map((file) => ({ file, widths: [480, 800, 1200, 1600], sizes: '(max-width: 767px) 88vw, (max-width: 1279px) 42vw, 640px' })),
  { file: 'problem-dashboard.jpg', widths: [480, 800, 1200, 1500], sizes: '(max-width: 767px) 90vw, 45vw' },
  { file: 'portrait-brian.jpg', widths: [360, 720, 1200], sizes: '(max-width: 767px) 90vw, 40vw' },
  { file: 'lanyard-front.jpg', widths: [360, 600, 900], sizes: '(max-width: 767px) 85vw, 500px' },
  { file: 'lanyard-back.jpg', widths: [360, 600, 900], sizes: '(max-width: 767px) 85vw, 500px' },
];

const formats = [
  { ext: 'avif', mime: 'image/avif', options: { quality: 75, effort: 5, chromaSubsampling: '4:2:0' } },
  { ext: 'webp', mime: 'image/webp', options: { quality: 76, effort: 5 } },
  { ext: 'jpg', mime: 'image/jpeg', options: { quality: 78, mozjpeg: true, progressive: true } },
];

function attribute(tag, name) {
  return tag.match(new RegExp(`\\b${name}="([^"]*)"`, 'i'))?.[1] ?? null;
}

function setAttribute(tag, name, value) {
  const escaped = value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  const pattern = new RegExp(`\\b${name}="[^"]*"`, 'i');
  return pattern.test(tag)
    ? tag.replace(pattern, `${name}="${escaped}"`)
    : tag.replace(/\s*\/?\s*>$/, ` ${name}="${escaped}">`);
}

function removeAttribute(tag, name) {
  return tag.replace(new RegExp(`\\s+${name}="[^"]*"`, 'ig'), '');
}

function nearestWidth(widths, target) {
  return widths.find((width) => width >= target) ?? widths.at(-1);
}

const outputManifest = new Map();

await fs.rm(outputDir, { recursive: true, force: true });
await fs.mkdir(outputDir, { recursive: true });

for (const image of images) {
  const sourcePath = path.join(sourceDir, image.file);
  const metadata = await sharp(sourcePath).metadata();
  const swapDimensions = [5, 6, 7, 8].includes(metadata.orientation);
  const sourceWidth = swapDimensions ? metadata.height : metadata.width;
  const sourceHeight = swapDimensions ? metadata.width : metadata.height;
  if (!sourceWidth || !sourceHeight) throw new Error(`Could not read dimensions for ${image.file}`);

  const widths = [...new Set(image.widths.filter((width) => width <= sourceWidth))];
  if (!widths.includes(sourceWidth)) widths.push(sourceWidth);
  widths.sort((a, b) => a - b);
  const base = path.parse(image.file).name;
  const manifest = { ...image, base, width: sourceWidth, height: sourceHeight, widths, variants: {} };

  for (const width of widths) {
    for (const format of formats) {
      const output = await sharp(sourcePath)
        .rotate()
        .resize({ width, fit: 'inside', withoutEnlargement: true })
        .toFormat(format.ext === 'jpg' ? 'jpeg' : format.ext, format.options)
        .toBuffer();
      const hash = createHash('sha256').update(output).digest('hex').slice(0, 8);
      const outputName = `${base}-${width}-${hash}.${format.ext}`;
      await fs.writeFile(path.join(outputDir, outputName), output);
      manifest.variants[format.ext] ??= [];
      manifest.variants[format.ext].push({ width, url: `${publicOutputPath}/${outputName}` });
    }
  }

  outputManifest.set(image.file, manifest);
  console.log(`${image.file}: ${sourceWidth}×${sourceHeight}, ${widths.length} responsive sizes × 3 formats`);
}

function srcset(variants) {
  return variants.map(({ width, url }) => `${url} ${width}w`).join(', ');
}

function optimizedPicture(tag, manifest, pagePath) {
  const eagerLcp = pagePath.endsWith(`${path.sep}about${path.sep}index.html`) && manifest.base === 'lanyard-front';
  const fallbackWidth = nearestWidth(manifest.widths, 800);
  const fallbackUrl = manifest.variants.jpg.find((variant) => variant.width === fallbackWidth).url;
  let img = setAttribute(tag, 'src', fallbackUrl);
  img = setAttribute(img, 'srcset', srcset(manifest.variants.jpg));
  img = setAttribute(img, 'sizes', manifest.sizes);
  img = setAttribute(img, 'width', String(manifest.width));
  img = setAttribute(img, 'height', String(manifest.height));
  img = setAttribute(img, 'decoding', 'async');
  img = setAttribute(img, 'loading', eagerLcp ? 'eager' : 'lazy');
  img = setAttribute(img, 'data-responsive-image', 'true');
  img = setAttribute(img, 'data-source-image', `${manifest.base}.jpg`);
  if (eagerLcp) img = setAttribute(img, 'fetchpriority', 'high');
  else img = removeAttribute(img, 'fetchpriority');

  const sources = ['avif', 'webp'].map((ext) => {
    const format = formats.find((item) => item.ext === ext);
    return `<source type="${format.mime}" srcset="${srcset(manifest.variants[ext])}" sizes="${manifest.sizes}">`;
  }).join('');
  return `<picture style="display:contents" data-source-image="${manifest.base}.jpg">${sources}${img}</picture>`;
}

const pages = [
  'index.html',
  'about/index.html',
  'contact/index.html',
  'services/index.html',
  'work/index.html',
];

for (const relativePage of pages) {
  const pagePath = path.join(publicDir, relativePage);
  let html = await fs.readFile(pagePath, 'utf8');
  if (relativePage === 'about/index.html') {
    html = html.replaceAll('/_astro/about-location.jpg', '/_astro/project-bwindi.jpg');
    html = html.replaceAll('alt="Bwindi, Kanungu District"', 'alt="Bwindi Community Hospital website project"');
    html = html.replace('width="2000"', 'width="1600"').replace('height="1334"', 'height="900"');
  }
  html = html.replace(/<picture\b[^>]*>[\s\S]*?<\/picture>/g, (picture) => {
    const tag = picture.match(/<img\b[^>]*>/)?.[0];
    if (!tag) return picture;
    const sourceImage = attribute(tag, 'data-source-image');
    const manifest = sourceImage ? outputManifest.get(sourceImage) : null;
    return manifest ? optimizedPicture(tag, manifest, pagePath) : picture;
  });
  html = html.replace(/<img\b[^>]*>/g, (tag) => {
    const source = attribute(tag, 'data-source-image') ?? attribute(tag, 'src');
    if (!source) return tag;
    const filename = path.posix.basename(source).replace(/-\d+(?:-[a-f0-9]{8})?\.(?:avif|webp|jpe?g)$/i, '.jpg');
    const manifest = outputManifest.get(filename);
    return manifest ? optimizedPicture(tag, manifest, pagePath) : tag;
  });

  if (relativePage === 'about/index.html') {
    const front = outputManifest.get('lanyard-front.jpg').variants.avif.at(-1).url;
    const back = outputManifest.get('lanyard-back.jpg').variants.avif.at(-1).url;
    html = html.replace(/data-front="[^"]+"/, `data-front="${front}"`);
    html = html.replace(/data-back="[^"]+"/, `data-back="${back}"`);
  }
  for (const manifest of outputManifest.values()) {
    const socialImage = manifest.variants.jpg.find((variant) => variant.width === nearestWidth(manifest.widths, 1200));
    html = html.replaceAll(`/_astro/${manifest.base}.jpg`, socialImage.url);
  }
  await fs.writeFile(pagePath, html, 'utf8');
}

console.log(`Optimized ${images.length} source images into ${[...outputManifest.values()].reduce((total, image) => total + image.widths.length * formats.length, 0)} AVIF, WebP, and JPEG variants.`);
