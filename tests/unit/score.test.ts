// Expected scores are typed from the RCP charts, not from the code:
// https://www.rcp.ac.uk/resources/national-early-warning-score-news-2/ (Chart 1: The NEWS scoring system)
import { describe, expect, it, test } from 'vitest';
import { calculateNews2, fromChartObservation, guidance, type ChartObservation, type ParameterName, type ScaleSetting } from '@naidihr/news2-core';

const normal: ChartObservation = { resp: '16', oxsat: '97', oxsatscale: '1', bps: '125', bpd: '75', pulse: '70', acvpu: 'Alert', temp: '37.0' };
const score = (change: ChartObservation = {}, scale: ScaleSetting = 'recorded') => calculateNews2(fromChartObservation({ ...normal, ...change }), scale);

/** [lowest, highest, score] for every band on RCP Chart 1 */
type Rcp = [number, number, number][];
const chart1: { field: keyof ChartObservation; parameter: ParameterName; step: number; bands: Rcp; extra?: ChartObservation; name: string }[] = [
  { name: 'respiration rate', field: 'resp', parameter: 'respirations', step: 1, bands: [[0, 8, 3], [9, 11, 1], [12, 20, 0], [21, 24, 2], [25, 200, 3]] },
  { name: 'SpO2 scale 1 on air', field: 'oxsat', parameter: 'oxygenSaturation', step: 1, bands: [[0, 91, 3], [92, 93, 2], [94, 95, 1], [96, 100, 0]] },
  { name: 'SpO2 scale 1 on oxygen', field: 'oxsat', parameter: 'oxygenSaturation', step: 1, extra: { oxflow: '2' }, bands: [[0, 91, 3], [92, 93, 2], [94, 95, 1], [96, 100, 0]] },
  { name: 'SpO2 scale 2 on air', field: 'oxsat', parameter: 'oxygenSaturation', step: 1, extra: { oxsatscale: '2' }, bands: [[0, 83, 3], [84, 85, 2], [86, 87, 1], [88, 92, 0], [93, 100, 0]] },
  { name: 'SpO2 scale 2 on oxygen', field: 'oxsat', parameter: 'oxygenSaturation', step: 1, extra: { oxsatscale: '2', oxflow: '2' }, bands: [[0, 83, 3], [84, 85, 2], [86, 87, 1], [88, 92, 0], [93, 94, 1], [95, 96, 2], [97, 100, 3]] },
  { name: 'systolic blood pressure', field: 'bps', parameter: 'systolic', step: 1, bands: [[0, 90, 3], [91, 100, 2], [101, 110, 1], [111, 219, 0], [220, 500, 3]] },
  { name: 'pulse', field: 'pulse', parameter: 'pulse', step: 1, bands: [[0, 40, 3], [41, 50, 1], [51, 90, 0], [91, 110, 1], [111, 130, 2], [131, 500, 3]] },
  { name: 'temperature', field: 'temp', parameter: 'temperature', step: 0.1, bands: [[0, 35.0, 3], [35.1, 36.0, 1], [36.1, 38.0, 0], [38.1, 39.0, 1], [39.1, 50, 2]] },
];

describe.each(chart1)('$name', ({ field, parameter, step, bands, extra }) => {
  it('gives the RCP score for every value the chart covers', () => {
    const places = step < 1 ? 1 : 0;
    for (const [low, high, expected] of bands) {
      for (let i = Math.round(low / step); i <= Math.round(high / step); i++) {
        const value = (i * step).toFixed(places);
        expect(score({ ...extra, [field]: value }).parameters[parameter]?.score, `${String(field)} ${value}`).toBe(expected);
      }
    }
  });
  it('does not score values outside the chart, blanks or text', () => {
    const top = bands.at(-1)![1];
    for (const value of [String(top + 1), '-1', '', ' ', 'abc', null, undefined]) {
      const result = score({ ...extra, [field]: value });
      expect(result.parameters[parameter], String(value)).toBeNull();
      expect(result.missing.map((m) => m.parameter)).toEqual([parameter]);
    }
  });
  it('accepts numbers as well as text', () => {
    const [low, , expected] = bands[1]!;
    expect(score({ ...extra, [field]: low }).parameters[parameter]?.score).toBe(expected);
  });
});

test('values between bands round to the precision of the chart', () => {
  expect(score({ temp: '38.04' }).parameters.temperature?.score).toBe(0);
  expect(score({ temp: '38.05' }).parameters.temperature?.score).toBe(1);
  expect(score({ temp: '35.05' }).parameters.temperature?.score).toBe(1);
  expect(score({ resp: '20.5' }).parameters.respirations?.score).toBe(2);
});

describe('consciousness', () => {
  test.each([
    ['Alert', 0], ['A', 0], ['alert', 0], ['Confusion', 3], ['Confused', 3], ['New confusion', 3], ['Newly confused', 3], ['New-onset confusion', 3], ['C', 3],
    ['V', 3], ['Voice', 3], ['Verbal', 3], ['P', 3], ['Pain', 3], ['U', 3], ['Unresponsive', 3],
  ])('%s scores %i', (acvpu, expected) => expect(score({ acvpu }).parameters.consciousness?.score).toBe(expected));
  test.each(['', 'Drowsy', 'Alert and confused', 'Not confused', 'CVPU'])('"%s" is never scored by guesswork', (acvpu) => {
    expect(score({ acvpu }).parameters.consciousness).toBeNull();
  });
});

describe('air or oxygen', () => {
  test.each<[string, ChartObservation, number]>([
    ['nothing recorded', {}, 0],
    ['device A', { oxcode: 'A', oxcodename: 'air' }, 0],
    ['device a', { oxcode: 'a' }, 0],
    ['a flow rate only', { oxflow: '2' }, 2],
    ['a percentage only', { oxpercent: '28' }, 2],
    ['a device only', { oxcode: 'N' }, 2],
    ['all three', { oxflow: '10', oxpercent: '40', oxcode: 'V40' }, 2],
    ['21%, as on the eForm', { oxpercent: '21' }, 2],
    ['a flow of 0, as on the eForm', { oxflow: '0' }, 2],
  ])('%s', (_, change, expected) => {
    expect(score(change).oxygenScore).toBe(expected);
    expect(score(change).total).toBe(expected);
  });
});

describe('SpO2 scale', () => {
  it('is scale 1 unless 2 is recorded', () => {
    for (const oxsatscale of ['1', '', undefined, null, '3', 'two']) expect(score({ oxsatscale }).scale).toBe('1');
    expect(score({ oxsatscale: '2' }).scale).toBe('2');
    expect(score({ oxsatscale: 2 }).scale).toBe('2');
  });
  it('can be chosen for every set', () => {
    expect(score({ oxsat: '92', oxsatscale: '1' }, '2').total).toBe(0);
    expect(score({ oxsat: '92', oxsatscale: '2' }, '1').total).toBe(2);
  });
});

describe('total', () => {
  it('adds up to 20 at most', () => {
    const worst = score({ resp: 30, oxsat: 80, oxflow: 15, bps: 80, pulse: 140, acvpu: 'U', temp: 34 });
    expect(worst.total).toBe(20);
    expect(worst.risk).toBe('high');
  });
  test.each<[string, ChartObservation, number, string]>([
    ['0', {}, 0, 'none'],
    ['1', { pulse: 95 }, 1, 'low'],
    ['4 without a 3', { pulse: 115, resp: 22 }, 4, 'low'],
    ['3 from one parameter', { resp: 25 }, 3, 'lowmedium'],
    ['4 with a 3', { resp: 25, pulse: 95 }, 4, 'lowmedium'],
    ['5', { resp: 25, pulse: 115 }, 5, 'medium'],
    ['6', { resp: 25, pulse: 135 }, 6, 'medium'],
    ['7', { resp: 25, pulse: 135, temp: 38.5 }, 7, 'high'],
  ])('%s', (_, change, total, risk) => expect(score(change)).toMatchObject({ total, risk }));
  it('has the RCP monitoring frequency for each risk (Chart 4)', () => {
    expect(Object.fromEntries(Object.entries(guidance).map(([k, g]) => [k, g.repeat]))).toEqual({
      none: 'Minimum 12 hourly', low: 'Minimum 4–6 hourly', lowmedium: 'Minimum 1 hourly', medium: 'Minimum 1 hourly', high: 'Continuous monitoring of vital signs',
    });
  });
});

describe('incomplete sets', () => {
  const fields: [keyof ChartObservation, string][] = [
    ['resp', 'Respirations'], ['oxsat', 'Oxygen saturation'], ['bps', 'Systolic blood pressure'], ['pulse', 'Pulse'], ['acvpu', 'Consciousness'], ['temp', 'Temperature'],
  ];
  test.each(fields)('missing %s is listed', (field, name) => {
    const result = score({ [field]: undefined });
    expect(result).toMatchObject({ complete: false, missing: [{ name, value: '' }] });
  });
  it('lists everything if nothing was recorded', () => {
    expect(calculateNews2(fromChartObservation({})).missing).toHaveLength(6);
  });
  it('does not need a diastolic', () => expect(score({ bpd: '' }).complete).toBe(true));
});
