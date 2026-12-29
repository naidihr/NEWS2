// Runs the original chart.js and the core on the same data and compares every cell, tooltip and line.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { buildChart } from '@naidihr/news2-core';
import { openLegacy, readLegacy, toggleLegacy } from '../reference/legacy.mjs';

const data = JSON.parse(readFileSync(new URL('../../data.json', import.meta.url)));
const reference = JSON.parse(readFileSync(new URL('../reference/reference.json', import.meta.url)));
const scales = ['recorded', '1', '2'];

const plain = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, '').trim();
/** Only the spelling and wording corrections agreed for the components */
const corrected = (title) => plain(title.replace(/Conciousness/g, 'Consciousness').replace('Celcius', 'Celsius')
  .replace('differs form original', 'differs from the original').replace('Chart scores: , ', 'Chart scores: '));
const tooltipText = (tip) => (tip ? plain([tip.heading, ...tip.blocks.flatMap((b) => (b.kind === 'list' ? b.items : [b.text]))].join(' ').replace(/</g, '&lt;')) : '');
const markNames = { 'news2-plotted': 'plotted', 'news2-diastolic': 'diastolic', 'news2-range': 'diastolicrange', 'news2-yellow': 'yellowrow', 'news2-orange': 'orangerow', 'news2-red': 'redrow' };

function readCore(observations, scale, columns = 20) {
  const model = buildChart({ observations, scale, columns });
  const list = Array.from({ length: columns }, () => []);
  for (const row of model.sections.flatMap((s) => s.rows)) {
    for (const c of row.cells) if (c.lines.length || c.tooltip) list[c.column - 1].push({ row: c.row, text: plain(c.lines.join(' ')), title: tooltipText(c.tooltip), marks: c.className });
  }
  return { model, columns: list };
}

function compareColumns(legacy, core, sets, except = () => false) {
  legacy.columns.forEach((cells, i) => {
    const mine = core.columns[i];
    for (const cell of cells) {
      const text = plain(cell.text);
      const title = corrected(cell.title);
      const where = `set ${i} row ${cell.row} ${JSON.stringify(sets[i])}`;
      if (!text && !title) continue;
      if (except(cell, sets[i], mine)) continue;
      const match = mine.find((c) => c.row === cell.row);
      expect(match?.text, where).toBe(text);
      expect(match?.title, where).toBe(title);
      if (cell.row < 71) continue;
      const colours = ['yellowrow', 'orangerow', 'redrow'];
      expect(match.marks.split(' ').map((m) => markNames[m]).filter((m) => colours.includes(m)), where).toEqual(cell.marks.filter((m) => colours.includes(m)));
    }
    const extra = mine.filter((c) => !cells.some((l) => l.row === c.row));
    if (!except({ extra }, sets[i], mine)) expect(extra, `set ${i} ${JSON.stringify(sets[i])}`).toEqual([]);
  });
}

test('the original chart still shows what was recorded in the reference', async ({ page }) => {
  await openLegacy(page);
  for (const [i] of scales.entries()) {
    if (i) await toggleLegacy(page);
    expect(await page.evaluate(readLegacy)).toEqual(reference[i]);
  }
});

test('the core matches the reference for data.json on each scale', () => {
  scales.forEach((scale, i) => {
    const core = readCore(data, scale);
    compareColumns(reference[i], core, data);
    const visible = (id) => core.model.sections.some((s) => s.id === id);
    expect([visible('scale1'), visible('scale2')]).toEqual([reference[i].scale1Visible, reference[i].scale2Visible]);
    const lines = core.model.lines.map((l) => l.points.map((p) => p.label));
    expect(lines).toEqual(reference[i].lines.map((l) => l.labels));
    const labels = core.model.sections.flatMap((s) => s.rows).filter((r) => r.label);
    for (const row of labels) {
      expect(row.label.map((p) => (typeof p === 'string' ? p : `<sub>${p.sub}</sub>`)).join('')).toBe(reference[i].labels[row.row - 1]);
      expect(row.className.match(/news2-score(\d)/)?.[1] ?? '0').toBe(reference[i].scores[row.row - 1] ?? '0');
    }
  });
});

const base = { date: '01-Jan', time: '10:00', resp: '16', oxcode: '', oxpercent: '', oxflow: '', oxcodename: '', oxsat: '97', oxsatscale: '1', bps: '125', bpd: '75', pulse: '70', acvpu: 'Alert', temp: '37.0', newstotal: '0' };
function edgeCases() {
  const sets = [];
  const add = (change) => sets.push({ ...base, ...change });
  const around = (values, step = 1) => [...new Set(values.flatMap((v) => [v - step, v, v + step]))].map((v) => (step < 1 ? v.toFixed(1) : String(v)));
  for (const resp of around([0, 8, 12, 15, 18, 21, 25, 200])) add({ resp });
  for (const oxsat of around([0, 83, 86, 88, 92, 95, 97, 100])) for (const oxflow of ['', '2']) for (const oxsatscale of ['1', '2']) add({ oxsat, oxflow, oxsatscale });
  for (const bps of around([0, 50, 60, 70, 80, 90, 100, 110, 120, 140, 160, 180, 200, 219, 500])) add({ bps, bpd: '45' });
  for (const pulse of around([0, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 500])) add({ pulse });
  for (const temp of [...around([0, 35, 36, 37, 38, 39, 50], 0.1), '38.05', '38.04', '35.05']) add({ temp });
  for (const acvpu of ['A', 'C', 'V', 'P', 'U', 'confused', 'New confusion', 'Pain', 'Drowsy', '']) add({ acvpu });
  for (const change of [{ oxcode: 'A', oxcodename: 'air' }, { oxcode: 'N', oxflow: '0' }, { oxcode: 'V40', oxcodename: 'Venturi mask', oxpercent: '40', oxflow: '8' }, { oxcode: 'N', oxcodename: 'nasal cannula' }, { oxcode: 'a' }]) add(change);
  for (const change of [{ bps: '' }, { bpd: '' }, { bpd: '600' }, { bps: 'x', bpd: '130' }, { bps: '100', bpd: '140' }, { oxsat: '82%' }, { oxsat: '' }, { oxsat: '', oxsatscale: '2' }]) add(change);
  for (const key of ['resp', 'oxsat', 'bps', 'pulse', 'acvpu', 'temp']) for (const newstotal of ['', '0', '4']) add({ [key]: undefined, newstotal, resp: key === 'resp' ? undefined : '25' });
  // a fixed sequence of mixed sets
  let seed = 7;
  const pick = (list) => list[(seed = (seed * 16807) % 2147483647) % list.length];
  for (let i = 0; i < 250; i++) {
    add({
      resp: pick(['7', '10', '16', '22', '28', '']), oxsat: pick(['82', '84', '87', '90', '92', '94', '96', '99', '']), oxsatscale: pick(['1', '2']), oxflow: pick(['', '', '4']),
      bps: pick(['85', '95', '105', '130', '225', '']), pulse: pick(['35', '45', '75', '100', '120', '140', '']), acvpu: pick(['Alert', 'Alert', 'Confused', 'P', '']), temp: pick(['34', '35.5', '37', '38.6', '39.5', '']),
      newstotal: String(pick([0, 3, 5, 7])), newsrepeat: pick(['1 hour', '12 hours', '1.5 hours', '']), escalation: pick(['Yes', 'No']), userinitials: 'AB', username: pick(['A B', undefined]),
    });
  }
  return sets.map((s) => JSON.parse(JSON.stringify(s)));
}

const cases = edgeCases();
const batches = 6;
test('there are enough edge cases', () => expect(cases.length).toBeGreaterThan(400));
for (let batch = 0; batch < batches; batch++) test(`the core matches the original for edge cases, except where a change was agreed (${batch + 1} of ${batches})`, async ({ page }) => {
  const sets = cases.filter((_, i) => i % batches === batch);
  await openLegacy(page, { data: sets, columns: sets.length });
  // each exception allows only the exact change that was agreed
  const agreed = (cell, set, mine) => {
    // the percentage shows in the oxygen row if there is no flow rate
    if (cell.extra) return cell.extra.length === 1 && cell.extra[0].row === 27 && !set.oxflow && cell.extra[0].text === `${set.oxpercent}%`;
    const now = mine.find((c) => c.row === cell.row);
    // no asterisk if no total was recorded on the form. Every other part of the total is the same
    if (cell.row === 71 && !set.newstotal && cell.text.endsWith('*')) return now.text === plain(cell.text).replace('*', '');
    // both pressures show if they share a band. The original shows only the diastolic
    return cell.row >= 30 && cell.row <= 43 && cell.text === set.bpd && now?.text === `${set.bps}/${set.bpd}` && cell.marks.includes('plotted');
  };
  for (const [i, scale] of scales.entries()) {
    if (i) await toggleLegacy(page);
    const legacy = await page.evaluate(readLegacy);
    expect(legacy.columns).toHaveLength(sets.length);
    compareColumns(legacy, readCore(sets, scale, sets.length), sets, agreed);
  }
});
