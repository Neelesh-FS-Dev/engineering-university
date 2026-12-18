// Renders public/icons/icon.svg to the PNG sizes the manifest and iOS use. Run with: node scripts/make-icons.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const svg = readFileSync(join(process.cwd(), 'public/icons/icon.svg'), 'utf8');
const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
const sizes = [
  [192, 'icon-192.png'],
  [512, 'icon-512.png'],
  [180, 'apple-touch-icon.png'],
];

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const [size, name] of sizes) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<html><body style="margin:0;background:transparent"><img src="${dataUrl}" width="${size}" height="${size}" style="display:block"></body></html>`);
    await page.screenshot({ path: join(process.cwd(), 'public/icons', name), omitBackground: true, type: 'png' });
    await page.close();
    console.log(`wrote public/icons/${name} (${size}x${size})`);
  }
} finally {
  await browser.close();
}
