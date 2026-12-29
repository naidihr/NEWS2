import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { devices, expect, test } from '@playwright/test';
import { compare } from './compare.mjs';
import { frameworks, openDemo } from './pages.mjs';
import { openLegacy } from '../reference/legacy.mjs';

const reference = JSON.parse(readFileSync(new URL('../reference/reference.json', import.meta.url)));
const scales = ['recorded', '1', '2'];
const sizes = { portrait: { width: 820, height: 1180 }, landscape: { width: 1180, height: 820 } };
const results = new URL('../../test-results/compare/', import.meta.url).pathname;
const totals = (page) => page.locator('[data-cell^="71-"] .news2-value').allTextContents();
// boxes around the plotted lines, dots and labels, which can be up to 3 pixels from the original's
const lineBoxes = (page) => page.evaluate(() => [...document.querySelectorAll('.news2-lines g')].flatMap((g) => {
  const box = (left, top, right, bottom) => [left - 8 + scrollX, top - 8 + scrollY, right + 8 + scrollX, bottom + 8 + scrollY];
  const marks = [...g.querySelectorAll('text, circle, line')].map((e) => e.getBoundingClientRect()).map((r) => box(r.left, r.top, r.right, r.bottom));
  const dots = [...g.querySelectorAll('circle')].map((e) => e.getBoundingClientRect()).map((r) => [r.x + r.width / 2, r.y + r.height / 2]);
  const steps = dots.slice(1).flatMap(([x, y], i) => Array.from({ length: 21 }, (_, n) => {
    const [px, py] = [dots[i][0] + ((x - dots[i][0]) * n) / 20, dots[i][1] + ((y - dots[i][1]) * n) / 20];
    return box(px, py, px, py);
  }));
  return [...marks, ...steps];
}));
// waits for the text, as Angular redraws just after a key press or click
const total = (page, column) => page.locator(`[data-cell="71-${column}"] .news2-value`);
const tooltip = (page) => page.locator('[role=tooltip]');

for (const framework of Object.keys(frameworks)) {
  test.describe(framework, () => {
    test.beforeEach(({ page }) => { page.on('pageerror', (error) => { throw error; }); });

    for (const [orientation, viewport] of Object.entries(sizes)) {
      test(`looks like the original in ${orientation}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await openDemo(page, framework);
        mkdirSync(results, { recursive: true });
        for (const [i, scale] of scales.entries()) {
          if (i) {
            await page.click('.news2-scale');
            await page.keyboard.press('Escape');
            await page.mouse.move(0, 0);
            await page.evaluate(() => document.activeElement.blur());
          }
          expect(await totals(page)).toEqual(reference[i].columns.map((c) => c.find((x) => x.row === 71).text));
          const labels = await page.locator('.news2-lines g').evaluateAll((gs) => gs.map((g) => [...g.querySelectorAll('text')].map((t) => t.textContent)));
          expect(labels).toEqual(reference[i].lines.map((l) => l.labels));
          const actual = await page.screenshot({ fullPage: true });
          const { share, outside, image } = compare(new URL(`../reference/screenshots/${orientation}-${scale}.png`, import.meta.url).pathname, actual, await lineBoxes(page));
          writeFileSync(`${results}${framework}-${orientation}-${scale}.png`, actual);
          writeFileSync(`${results}${framework}-${orientation}-${scale}-difference.png`, image);
          test.info().annotations.push({ type: 'difference', description: `${scale} ${(share * 100).toFixed(2)}%` });
          // away from the lines, nothing should differ
          expect(outside, `${orientation} ${scale}, away from the lines`).toBeLessThan(0.00001);
          expect(share, `${orientation} ${scale}`).toBeLessThan(0.015);
        }
      });
    }

    test('has the same score column as the original', async ({ page }) => {
      const read = (selector) => page.locator(selector).evaluateAll((all) => all.map((e) => [e.textContent, e.rowSpan, getComputedStyle(e).backgroundColor]));
      await openDemo(page, framework);
      const mine = await read('.news2-scorebox');
      await page.unrouteAll();
      await openLegacy(page);
      expect(mine).toHaveLength(40);
      expect(mine).toEqual(await read('.nscorebox'));
    });

    test('every dot is in the middle of its own band', async ({ page }) => {
      await openDemo(page, framework);
      const worst = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.news2-lines g')].flatMap((g) => {
        const cells = [...document.querySelectorAll(`[data-section="${g.dataset.lineFor}"] .news2-plotted`)].sort((a, b) => a.dataset.cell.split('-')[1] - b.dataset.cell.split('-')[1]);
        return [...g.querySelectorAll('circle')].map((dot, i) => {
          const [d, c] = [dot, cells[i]].map((e) => e.getBoundingClientRect());
          return Math.max(Math.abs(d.x + d.width / 2 - c.x - c.width / 2), Math.abs(d.y + d.height / 2 - c.y - c.height / 2));
        });
      })));
      expect(worst).toBeLessThanOrEqual(3);
    });

    test('shows tooltips on hover, and highlights the column from its date', async ({ page }) => {
      await openDemo(page, framework);
      await page.hover('[data-cell="71-14"]');
      await expect(tooltip(page)).toContainText('NEWS total: 9');
      await expect(tooltip(page)).toContainText('Emergency response threshold');
      await page.hover('[data-cell="1-3"]');
      await expect(tooltip(page)).toContainText('NEWS2 observations');
      await expect(page.locator('.news2-highlight').first()).toHaveAttribute('data-cell', '1-3');
      await page.mouse.move(1150, 700);
      await expect(tooltip(page)).toHaveCount(0);
      await expect(page.locator('.news2-highlight')).toHaveCount(0);
    });

    test('tooltips stay on the screen', async ({ page }) => {
      await page.setViewportSize({ width: 980, height: 500 });
      await openDemo(page, framework);
      for (const cell of ['71-20', '4-20', '75-1']) {
        await page.locator(`[data-cell="${cell}"]`).scrollIntoViewIfNeeded();
        await page.hover(`[data-cell="${cell}"]`);
        await expect(tooltip(page)).toBeInViewport({ ratio: 1 });
      }
    });

    test('works with the keyboard alone', async ({ page }) => {
      await openDemo(page, framework);
      const focused = () => page.evaluate(() => document.activeElement.dataset.cell ?? document.activeElement.textContent);
      await page.keyboard.press('Tab');
      await expect(tooltip(page)).toContainText('ONLY use Scale 2 under the direction of a qualified clinician');
      await page.keyboard.press('Enter');
      await expect(total(page, 10)).toHaveText('5*');
      await page.keyboard.press('Space');
      await page.keyboard.press('Space');
      await page.keyboard.press('Tab');
      expect(await focused()).toBe('1-1');
      await page.keyboard.press('ArrowDown');
      await expect(tooltip(page)).toContainText('Respiration 12 breaths/min');
      await page.keyboard.press('ArrowRight');
      await expect(tooltip(page)).toContainText('Respiration 25 breaths/min');
      const described = await page.evaluate(() => document.getElementById(document.activeElement.getAttribute('aria-describedby'))?.textContent);
      expect(described).toContain('Respiration 25 breaths/min');
      await page.keyboard.press('Escape');
      await expect(tooltip(page)).toHaveCount(0);
      expect(await focused()).toBe('4-2');
      await page.keyboard.press('Tab'); // one stop for the whole chart
      expect(await focused()).toContain('FHIR');
    });

    test('tells a screen reader the scores in words', async ({ page }) => {
      await openDemo(page, framework);
      await expect(page.locator('[data-cell="17-14"]')).toHaveAccessibleName('Oxygen sats 99% on oxygen 14L/min 40%, score 3');
      await expect(page.locator('[data-cell="71-14"]')).toHaveAccessibleName('NEWS total 9. Total 7 or more: Emergency response threshold');
      await expect(page.getByRole('rowheader', { name: /^≥25 ?, score 3$/ })).toBeVisible();
      await expect(page.getByRole('status')).toHaveText('Showing the SpO2 scale recorded with each set of observations');
    });

    test('has no accessibility failures', async ({ page }) => {
      await openDemo(page, framework);
      await page.hover('[data-cell="71-14"]');
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).slice(0, 12).join(' | ')}`)).toEqual([]);
    });

    test('shows the FHIR output', async ({ page }) => {
      await openDemo(page, framework);
      await page.getByRole('button', { name: /FHIR/ }).click();
      const { bundle } = JSON.parse(await page.locator('pre').textContent());
      expect(bundle.entry.at(-1).resource.valueInteger).toBe(6);
    });
  });

  test(`${framework}: tooltips work by touch`, async ({ browser }) => {
    const page = await browser.newPage(devices['iPad (gen 7)']);
    await openDemo(page, framework);
    await page.tap('[data-cell="71-14"]');
    await expect(tooltip(page)).toContainText('NEWS total: 9');
    await page.waitForTimeout(400);
    await expect(tooltip(page)).toBeVisible();
    await page.tap('[data-cell="71-6"]');
    await expect(tooltip(page)).toContainText('NEWS total: 7');
    await page.tap('.news2-title');
    await expect(tooltip(page)).toHaveCount(0);
    await page.tap('.news2-scale');
    await expect(tooltip(page)).toContainText('ONLY use Scale 2');
    await expect(total(page, 10)).toHaveText('5*');
    await page.close();
  });
}
