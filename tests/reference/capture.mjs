// Records what the original chart shows for data.json. Run only to renew the reference: npm run reference
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { openLegacy, readLegacy, toggleLegacy } from './legacy.mjs';

const out = new URL('./', import.meta.url).pathname;
mkdirSync(out + 'screenshots', { recursive: true });
const browser = await chromium.launch();
const sizes = { portrait: { width: 820, height: 1180 }, landscape: { width: 1180, height: 820 } };

await Promise.all(Object.entries(sizes).map(async ([name, viewport]) => {
  const page = await browser.newPage({ viewport });
  await openLegacy(page);
  const results = [];
  for (const scale of ['recorded', '1', '2']) {
    if (scale !== 'recorded') await toggleLegacy(page);
    results.push(await page.evaluate(readLegacy));
    await page.screenshot({ path: `${out}screenshots/${name}-${scale}.png`, fullPage: true });
  }
  if (name === 'landscape') writeFileSync(out + 'reference.json', JSON.stringify(results, null, 1) + '\n');
}));
await browser.close();
