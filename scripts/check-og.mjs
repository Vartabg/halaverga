// Run after `next build`: verifies public/og-image.png is a real 1200x630 PNG and .next/server/app/index.html emits canonical OG/Twitter meta tags.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const OG_URL = 'https://halaverga.com/og-image.png';
const failures = [];

const png = await readFile(root + 'public/og-image.png').catch(() => null);
if (!png) {
  failures.push('missing public/og-image.png');
} else if (png.length < 24 || !png.subarray(0, 8).equals(PNG_SIG)) {
  failures.push('public/og-image.png is not a valid PNG file');
} else {
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (width !== 1200 || height !== 630) {
    failures.push(`public/og-image.png dimensions are ${width}x${height}, expected 1200x630`);
  }
}

const html = await readFile(root + '.next/server/app/index.html', 'utf8').catch(() => null);
if (!html) {
  failures.push('missing .next/server/app/index.html: run `next build` first');
} else {
  const metas = [...html.matchAll(/<meta\s+[^>]*>/gi)].map(m => m[0]);
  const hasMeta = (attr, key, val) =>
    metas.some(tag => new RegExp(`${attr}="${key}"`, 'i').test(tag) && new RegExp(`content="${val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'i').test(tag));

  const required = [
    ['property', 'og:image', OG_URL],
    ['property', 'og:image:width', '1200'],
    ['property', 'og:image:height', '630'],
    ['name', 'twitter:card', 'summary_large_image'],
    ['name', 'twitter:image', OG_URL],
  ];
  for (const [attr, key, val] of required) {
    if (!hasMeta(attr, key, val)) failures.push(`missing or mismatched <meta ${attr}="${key}" content="${val}"> in index.html`);
  }
}

if (failures.length) {
  console.error('OG check failed:\n  ' + failures.join('\n  '));
  process.exit(1);
}
console.log('OG check: public/og-image.png (1200x630 PNG) and meta tags verified.');
