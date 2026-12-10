// Renders The Daily Extra's icons (brand/icon.svg) and share banner (brand/banner-source.png) using Playwright.
// Run: node scripts/build-images.js   (requires the dev dependency @playwright/test)
// Writes brand/out/: favicon.ico (16, 32, 48), icon-180.png (apple-touch), icon-192.png, icon-512.png, icon-maskable-512.png,
// og-card.jpg (1200×630, from brand/banner-source.png). npm run build copies them into public/.
// brand/banner-navy-linkedin.png is Liz's navy banner, kept for LinkedIn posts; nothing builds from it.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'brand', 'out');
mkdirSync(OUT, { recursive: true });
const icon = readFileSync(join(ROOT, 'brand', 'icon.svg'), 'utf8');
const banner = readFileSync(join(ROOT, 'brand', 'banner-source.png')).toString('base64');
const browser = await chromium.launch();
const page = await browser.newPage();
const sized = (svg, w, h) => svg.replace('<svg ', `<svg width="${w}" height="${h}" `);
async function png(svg, size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}</style>${sized(svg, size, size)}`);
  return page.screenshot({ omitBackground: true });
}
for (const size of [180, 192, 512]) writeFileSync(join(OUT, `icon-${size}.png`), await png(icon, size));

// Maskable icon for Android home screens: the artwork inside the central safe zone, on the home page's navy,
// so any mask shape (circle, squircle, square) keeps the whole day page visible.
await page.setViewportSize({ width: 512, height: 512 });
await page.setContent(`<style>html,body{margin:0;background:#012c43;width:512px;height:512px;display:grid;place-items:center}</style>${sized(icon, 440, 440)}`);
writeFileSync(join(OUT, 'icon-maskable-512.png'), await page.screenshot());

// favicon.ico holding PNG images (supported by every current browser).
const sizes = [16, 32, 48];
const images = [];
for (const s of sizes) images.push(await png(icon, s));
const header = Buffer.alloc(6); header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const entries = sizes.map((s, i) => {
  const e = Buffer.alloc(16);
  e.writeUInt8(s, 0); e.writeUInt8(s, 1); e.writeUInt8(0, 2); e.writeUInt8(0, 3);
  e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(images[i].length, 8); e.writeUInt32LE(offset, 12);
  offset += images[i].length;
  return e;
});
writeFileSync(join(OUT, 'favicon.ico'), Buffer.concat([header, ...entries, ...images]));

// Share banner: Liz's masthead (brand/banner-source.png, about 3:1) centred on a 1200×630 canvas
// filled with its own background colour, so previews never crop it.
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<style>html,body{margin:0;width:1200px;height:630px;display:grid;place-items:center;overflow:hidden}img{width:1140px;height:auto;display:block}</style><img id="b" src="data:image/png;base64,${banner}">`);
await page.evaluate(async () => {
  const img = document.getElementById('b'); await img.decode();
  const c = document.createElement('canvas'); c.width = 4; c.height = 4;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0, 4, 4, 0, 0, 4, 4);
  const [r, g, b] = x.getImageData(1, 1, 1, 1).data;
  document.body.style.background = `rgb(${r},${g},${b})`;
});
await page.screenshot({ path: join(OUT, 'og-card.jpg'), type: 'jpeg', quality: 88 });
await browser.close();
console.log('wrote brand/out: favicon.ico, icon-180/192/512.png, og-card.jpg');
