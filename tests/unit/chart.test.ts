import { describe, expect, it } from 'vitest';
import { buildChart, nextStop, type ChartObservation } from '@naidihr/news2-core';
import data from '../../data.json' with { type: 'json' };

const normal: ChartObservation = { date: '01-Jan', time: '10:00', resp: '16', oxsat: '97', oxsatscale: '1', bps: '125', bpd: '75', pulse: '70', acvpu: 'Alert', temp: '37.0' };
const chart = (...sets: ChartObservation[]) => buildChart({ observations: sets.map((s) => ({ ...normal, ...s })) });
const cell = (model: ReturnType<typeof buildChart>, key: string) => model.sections.flatMap((s) => s.rows.flatMap((r) => r.cells)).find((c) => c.key === key)!;
const words = (c: ReturnType<typeof cell>) => c.tooltip!.blocks.map((b) => (b.kind === 'list' ? b.items.join('; ') : b.text)).join(' | ');

describe('changes agreed for the components', () => {
  it('shows both pressures when they share a band, not the diastolic alone', () => {
    const model = chart({ bps: '115', bpd: '112' });
    expect(cell(model, '36-1').lines).toEqual(['115/112']);
    expect(words(cell(model, '36-1'))).toBe('BP 115/112 mmHg');
    expect(model.lines.find((l) => l.section === 'bp')!.points[0]).toMatchObject({ label: '115/112', diastolicRow: null });
  });
  it('has no asterisk if no total was recorded on the form', () => {
    for (const newstotal of ['', undefined, null]) expect(cell(chart({ newstotal, pulse: '95' }), '71-1').lines).toEqual(['1']);
  });
  it('shows the percentage if there is no flow rate', () => {
    expect(cell(chart({ oxpercent: '40' }), '27-1').lines).toEqual(['40%']);
    expect(cell(chart({ oxpercent: '40', oxflow: '14' }), '27-1').lines).toEqual(['14']);
    expect(cell(chart({ oxcode: 'N' }), '27-1')).toMatchObject({ lines: [], tooltip: null, spoken: 'On oxygen, score 2' });
  });
});

describe('total', () => {
  it('marks a total that differs from the form', () => {
    const total = cell(chart({ newstotal: '3' }), '71-1');
    expect(total.lines).toEqual(['0*']);
    expect(words(total)).toContain('shown on the chart [0] differs from the original NEWS2 score calculated on the form [3]');
  });
  it('marks an incomplete set, and gives no advice if the total so far is 0', () => {
    const zero = cell(chart({ resp: '', temp: 'hot' }), '71-1');
    expect(zero.lines).toEqual(['≥0']);
    expect(words(zero)).toContain('Respirations not recorded; Temperature "hot" not recognised');
    expect(words(zero)).not.toContain('Repeat');
    const more = cell(chart({ resp: '', pulse: '95' }), '71-1');
    expect(more.lines).toEqual(['≥1']);
    expect(words(more)).toContain('Repeat: Minimum 4–6 hourly');
  });
  it('is blank if there were no observations', () => {
    expect(cell(buildChart({ observations: [{ date: '01-Jan', time: '10:00' }] }), '71-1').lines).toEqual([]);
  });
});

describe('columns', () => {
  it('shows the most recent sets, and blank columns if there are fewer', () => {
    const few = buildChart({ observations: data, columns: 5 });
    expect(few.columns).toBe(5);
    expect(few.results.map((r) => r.total)).toEqual([2, 5, 6, 5, 6]);
    const many = buildChart({ observations: data, columns: 25 });
    expect(many.results).toHaveLength(20);
    expect(many.lines[0]!.points.at(-1)!.column).toBe(20);
  });
  it('draws lines beyond column 20', () => {
    const many = buildChart({ observations: [...data, ...data], columns: 30 });
    expect(many.lines.find((l) => l.section === 'pulse')!.points).toHaveLength(30);
  });
  it('is marked empty with no data', () => expect(buildChart({ observations: [] }).empty).toBe(true));
});

it('gives every scored value its score in words, not by colour alone', () => {
  for (const scale of ['recorded', '1', '2'] as const) {
    for (const section of buildChart({ observations: data, scale }).sections) {
      for (const row of section.rows) {
        for (const c of row.cells) {
          if (c.lines.length) expect(c.spoken, c.key).not.toBe('');
          if (c.className.includes('news2-plotted') && !['total', 'record'].includes(section.id)) expect(c.spoken, c.key).toMatch(/score \d/);
        }
      }
    }
  }
});

it('moves between readings with the arrow keys', () => {
  const model = buildChart({ observations: data });
  expect(nextStop(model, '1-1', 'ArrowDown')).toBe('8-1'); // date to respirations of 12
  expect(nextStop(model, '8-1', 'ArrowRight')).toBe('4-2'); // to respirations of 25 in the next set
  expect(nextStop(model, '4-2', 'ArrowLeft')).toBe('8-1');
  expect(nextStop(model, '8-1', 'End')).toBe('75-1');
  expect(nextStop(model, '1-1', 'ArrowUp')).toBeNull();
});

describe('score column', () => {
  const boxes = (id: string) => buildChart({ observations: [normal, { ...normal, oxsatscale: '2' }] }).sections.find((s) => s.id === id)!.rows.flatMap((r) => (r.scoreBox ? [[r.scoreBox.text, r.scoreBox.rowSpan]] : []));
  // from the RCP observation chart, top to bottom
  it.each([
    ['when', [['', 2]]],
    ['respirations', [['3', 1], ['2', 1], ['', 3], ['1', 1], ['3', 1]]],
    ['scale1', [['', 1], ['1', 1], ['2', 1], ['3', 1]]],
    ['scale2', [['3', 1], ['2', 1], ['1', 1], ['', 2], ['1', 1], ['2', 1], ['3', 1]]],
    ['oxygen', [['', 1], ['2', 1], ['', 1]]],
    ['bp', [['3', 1], ['', 6], ['1', 1], ['2', 1], ['3', 5]]],
    ['pulse', [['3', 1], ['2', 2], ['1', 2], ['', 4], ['1', 1], ['3', 2]]],
    ['consciousness', [['', 1], ['3', 4]]],
    ['temperature', [['2', 1], ['1', 1], ['', 2], ['1', 1], ['3', 1]]],
    ['total', [['', 1]]],
    ['record', [['', 3]]],
  ])('matches the RCP chart for %s', (id, expected) => expect(boxes(id)).toEqual(expected));
});

describe('sample data', () => {
  it('is never repeated less often than the RCP minimum', () => {
    const longest = { none: 12, low: 6, lowmedium: 1, medium: 1, high: 1 };
    buildChart({ observations: data }).results.forEach((r, i) => expect(parseInt(data[i]!.newsrepeat), `${data[i]!.date} ${data[i]!.time}`).toBeLessThanOrEqual(longest[r.risk]));
  });
});
