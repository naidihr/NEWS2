// Opens the original chart.html, unmodified, with its CDN libraries served locally.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const modules = root + 'node_modules/';
const libraries = {
  'jquery-1.7.2.min.js': root + 'tests/reference/vendor/jquery-1.7.2.min.js',
  'jquery-ui.min.js': modules + 'jquery-ui-dist/jquery-ui.min.js',
  'jquery-ui.css': modules + 'jquery-ui-dist/jquery-ui.css',
  'd3.v3.min.js': modules + 'd3/d3.min.js',
  'd3-selection-multi.v1.min.js': modules + 'd3-selection-multi/build/d3-selection-multi.min.js',
};

/** data: replaces data.json. columns: replaces the chart's own setting of 20. */
export async function openLegacy(page, { data, columns } = {}) {
  await page.route('**/*', (route) => {
    const file = new URL(route.request().url()).pathname.split('/').pop();
    if (file === 'data.json' && data) return route.fulfill({ json: data });
    if (libraries[file]) return route.fulfill({ path: libraries[file] });
    if (['chart.html', 'chart.js', 'chart.css', 'data.json'].includes(file) && existsSync(root + file)) {
      return route.fulfill({ path: root + file });
    }
    return route.fulfill({ status: 404, body: '' });
  });
  if (columns) {
    // chart.js declares "var chartsize = 20" before the page draws itself on document ready
    await page.addInitScript((n) => {
      document.addEventListener('DOMContentLoaded', () => { window.chartsize = n; }, true);
    }, columns);
  }
  await page.goto('http://legacy.test/chart.html');
  await page.waitForSelector('.copyright');
}

export async function toggleLegacy(page) {
  await page.evaluate(() => document.querySelector('#newschartcontainer').replaceChildren());
  await page.click('#togglescalebtn');
  await page.waitForSelector('.copyright');
  await page.mouse.move(0, 0);
  await page.waitForFunction(() => !document.querySelector('.ui-tooltip'));
}

/** Everything the chart shows, column by column. Runs in the page. */
export function readLegacy() {
  /* global $, patient */
  const columns = [];
  const trs = [...document.querySelectorAll('table.newschart > tbody > tr')];
  const count = trs[0].querySelectorAll('td.nval').length;
  for (let c = 1; c <= count; c++) {
    const cells = [];
    trs.forEach((tr, i) => {
      const td = tr.querySelector('td.nval' + c);
      if (!td) return;
      const title = td.getAttribute('title') || $(td).data('ui-tooltip-title') || '';
      if (!td.innerHTML && !title) return;
      const marks = ['plotted', 'diastolic', 'diastolicrange', 'yellowrow', 'orangerow', 'redrow'].filter((k) => td.classList.contains(k));
      cells.push({ row: i + 1, text: td.innerHTML, marks, title });
    });
    columns.push(cells);
  }
  return {
    scale: patient.oxsatscale,
    labels: trs.map((tr) => tr.querySelector('td.nrange')?.innerHTML ?? null),
    scores: trs.map((tr) => /nscore(\d)/.exec(tr.className)?.[1] ?? null),
    scale1Visible: $('tr.nchart2').first().is(':visible'),
    scale2Visible: $('tr.nchart3').first().is(':visible'),
    lines: [...document.querySelectorAll('#newschartcontainer > svg')].map((svg) => ({
      chart: Number(svg.id.replace('svg', '')),
      colour: svg.querySelector('path.line')?.style.stroke ?? null,
      labels: [...svg.querySelectorAll('.text-id')].map((t) => t.textContent),
    })),
    columns,
  };
}
