/**
 * Works out everything the chart shows, as data. The components only draw it.
 */
import {
  bloodPressureBands, consciousnessBands, pulseBands, respirationBands, saturationScale1Bands, saturationScale2Bands,
  temperatureBands, type RichText, type Score,
} from './bands.js';
import { guidance } from './guidance.js';
import { fromChartObservation, type ChartObservation, type ObservationSet } from './input.js';
import { acvpuLetter, calculateNews2, differsFromRecorded, findBand, isNumeric, type NewsResult, type ScaleSetting } from './score.js';

export type TooltipBlock =
  | { readonly kind: 'text' | 'strong' | 'small'; readonly text: string }
  | { readonly kind: 'warning'; readonly text: string }
  | { readonly kind: 'list'; readonly items: readonly string[] };

export interface Tooltip {
  readonly heading: string;
  readonly blocks: readonly TooltipBlock[];
}

export interface ChartCell {
  /** "row-column", which is also the tooltip key */
  readonly key: string;
  readonly row: number;
  readonly column: number;
  /** One or two lines */
  readonly lines: readonly string[];
  readonly className: string;
  /** What a screen reader should say in place of the visible text. Always includes the score */
  readonly spoken: string;
  readonly tooltip: Tooltip | null;
}

export interface TitleCell {
  readonly rowSpan: number;
  readonly colSpan: number;
  readonly letter?: string;
  readonly text: RichText;
  readonly units?: string;
  readonly info?: readonly string[];
  readonly warning?: string;
  /** The score colour key */
  readonly key?: boolean;
}

/** A box in the score column. Rows next to each other with the same score share one */
export interface ScoreBox {
  readonly rowSpan: number;
  /** Blank for 0, and for rows that are not scored */
  readonly text: string;
  readonly className: string;
}

export interface ChartRow {
  /** Position on the full chart, from 1, counting the gaps between sections */
  readonly row: number;
  readonly title: TitleCell | null;
  readonly label: RichText | null;
  readonly labelColSpan: number;
  /** Said after the label by a screen reader */
  readonly spokenScore: string;
  readonly className: string;
  readonly cells: readonly ChartCell[];
  /** The box that starts on this row, if any. A screen reader gets spokenScore instead */
  readonly scoreBox: ScoreBox | null;
}

export type SectionId = 'when' | 'respirations' | 'scale1' | 'scale2' | 'oxygen' | 'bp' | 'pulse' | 'consciousness'
  | 'temperature' | 'total' | 'record';

export interface ChartSection {
  readonly id: SectionId;
  readonly rows: readonly ChartRow[];
}

export interface ChartPoint {
  readonly column: number;
  readonly row: number;
  readonly label: string;
  /** Row holding the diastolic value, for the dashed line */
  readonly diastolicRow: number | null;
}

export interface ChartLine {
  readonly section: SectionId;
  readonly colour: string;
  readonly points: readonly ChartPoint[];
}

export interface ChartModel {
  readonly columns: number;
  readonly scale: ScaleSetting;
  readonly sections: readonly ChartSection[];
  readonly lines: readonly ChartLine[];
  /** The result for each column shown, from the left */
  readonly results: readonly NewsResult[];
  readonly empty: boolean;
}

export interface ChartOptions {
  observations: readonly ChartObservation[];
  scale?: ScaleSetting;
  /** Number of columns. The most recent sets are shown if there are more */
  columns?: number;
}

export const defaultColumns = 20;
export const copyright = 'National Early Warning Score 2 (NEWS2) © Royal College of Physicians 2017';
export const chartTitle = 'NEWS2 Chart';
export const scaleButtonText: RichText = ['Toggle SpO', { sub: '2' }, ' Scale'];
export const scaleTooltip: Tooltip = {
  heading: '',
  blocks: [
    { kind: 'text', text: 'Toggle the chart between the normal oxygen saturation scale 1, chronic hypercapnia scale 2, or show both scales' },
    { kind: 'text', text: 'NB the NEWS total may change according to the scale.' },
    { kind: 'warning', text: 'ONLY use Scale 2 under the direction of a qualified clinician.' },
  ],
};

/** Order of the scale button: as recorded, scale 1, scale 2 */
export const nextScale = (scale: ScaleSetting): ScaleSetting =>
  scale === 'recorded' ? '1' : scale === '1' ? '2' : 'recorded';

export const describeScale = (scale: ScaleSetting): string =>
  scale === 'recorded' ? 'Showing the SpO2 scale recorded with each set of observations' : `Showing all observations on SpO2 scale ${scale}`;

interface RowDefinition { label: RichText | null; score?: Score; className?: string }
interface SectionDefinition { id: SectionId; first: number; title: Omit<TitleCell, 'rowSpan' | 'colSpan'> | null; rows: RowDefinition[]; colour?: string }

const O2 = { sub: '2' } as const;
const fromBands = (bands: readonly { label: RichText; score: Score }[]): RowDefinition[] =>
  bands.map(({ label, score }) => ({ label, score }));

const definitions: SectionDefinition[] = [
  { id: 'when', first: 1, title: { text: ['NEWS key'], key: true }, rows: [{ label: ['DATE'], className: 'news2-date' }, { label: ['TIME'], className: 'news2-time' }] },
  { id: 'respirations', first: 4, colour: '#009933', title: { letter: 'A+B', text: ['Respirations'], units: 'breaths/min' }, rows: fromBands(respirationBands) },
  { id: 'scale1', first: 12, colour: '#9933ff', title: { letter: 'A+B', text: ['SpO', O2, ' scale 1'], units: 'Oxygen saturation %' }, rows: fromBands(saturationScale1Bands) },
  {
    id: 'scale2', first: 17, colour: '#9933ff', rows: fromBands(saturationScale2Bands),
    title: {
      text: ['SpO', O2, ' scale 2'], units: 'Oxygen saturation %',
      info: ['Use Scale 2 if target range is 88–92 %,', 'eg in hypercapnic respiratory failure'],
      warning: 'ONLY use Scale 2 under the direction of a qualified clinician',
    },
  },
  { id: 'oxygen', first: 26, title: { text: ['Air or oxygen?'] }, rows: [{ label: ['A=Air'], score: 0 }, { label: ['O', O2, ' L/min'], score: 2 }, { label: ['Device'] }] },
  { id: 'bp', first: 30, colour: '#0066CC', title: { letter: 'C', text: ['Blood pressure'], units: 'mmHg', info: ['Score uses', 'systolic BP only'] }, rows: fromBands(bloodPressureBands) },
  { id: 'pulse', first: 45, colour: '#559BD8', title: { letter: 'C', text: ['Pulse'], units: 'Beats/min' }, rows: fromBands(pulseBands) },
  { id: 'consciousness', first: 58, colour: '#cc00cc', title: { letter: 'D', text: ['Consciousness'], info: ['Score for NEW', 'onset of confusion', '(no score if chronic)'] }, rows: fromBands(consciousnessBands) },
  { id: 'temperature', first: 64, colour: '#FF0000', title: { letter: 'E', text: ['Temperature'], units: '℃' }, rows: fromBands(temperatureBands) },
  { id: 'total', first: 71, title: { text: ['NEWS TOTAL'] }, rows: [{ label: null }] },
  { id: 'record', first: 73, title: null, rows: [{ label: ['Monitoring frequency'] }, { label: ['Escalation of care Y/N'] }, { label: ['Initials'] }] },
];
const firstRow = Object.fromEntries(definitions.map((d) => [d.id, d.first])) as Record<SectionId, number>;

interface Plot { lines?: string[]; classes: string[]; spoken: string[]; tooltip?: Tooltip }
type Plots = Map<string, Plot>;

const text = (value: string): TooltipBlock => ({ kind: 'text', text: value });

function totalTooltip(when: string, obs: ObservationSet, result: NewsResult): Tooltip {
  const blocks: TooltipBlock[] = [{ kind: 'strong', text: `NEWS total: ${result.complete ? '' : '≥'}${result.total}` }];
  if (!result.complete) {
    blocks.push({ kind: 'strong', text: 'Incomplete: the true score may be higher' });
    blocks.push({ kind: 'list', items: result.missing.map((m) => `${m.name} ${m.value ? `"${m.value}" not recognised` : 'not recorded'}`) });
  }
  // no advice for an incomplete total of 0, as routine monitoring cannot be assumed
  if (result.complete || result.total > 0) {
    const advice = guidance[result.risk];
    blocks.push(text(`${advice.range}: ${advice.threshold}`), text(`Repeat: ${advice.repeat}`), { kind: 'list', items: advice.response });
  }
  if (differsFromRecorded(obs, result)) {
    blocks.push(text(`*Please note: The calculated NEWS2 total shown on the chart [${result.total}] differs from the original NEWS2 score calculated on the form [${obs.recordedTotal}].`));
  }
  const p = result.parameters;
  const scores = [
    p.respirations && `resp [${p.respirations.score}]`,
    p.oxygenSaturation && `sats [${p.oxygenSaturation.score}]`,
    `${result.onOxygen ? 'oxygen' : 'onair'} [${result.oxygenScore}]`,
    p.systolic && `bp [${p.systolic.score}]`,
    p.pulse && `pulse [${p.pulse.score}]`,
    p.consciousness && `acvpu [${p.consciousness.score}]`,
    p.temperature && `temp [${p.temperature.score}]`,
  ].filter(Boolean);
  blocks.push({ kind: 'small', text: `Chart scores: ${scores.join(', ')}` });
  return { heading: when, blocks };
}

function plotSet(plots: Plots, points: Partial<Record<SectionId, ChartPoint[]>>, obs: ObservationSet, result: NewsResult, column: number): void {
  const when = `${obs.date} ${obs.time}`;
  const plot = (row: number, change: { lines?: string[]; classes?: string[]; spoken?: string; tooltip?: string[] | Tooltip }) => {
    const key = `${row}-${column}`;
    const cell = plots.get(key) ?? { classes: [], spoken: [] };
    plots.set(key, cell);
    if (change.lines) cell.lines = change.lines;
    if (change.classes) cell.classes.push(...change.classes);
    if (change.spoken) cell.spoken.push(change.spoken);
    if (change.tooltip) cell.tooltip = Array.isArray(change.tooltip) ? { heading: when, blocks: change.tooltip.map(text) } : change.tooltip;
  };
  const point = (section: SectionId, row: number, label: string, diastolicRow: number | null = null) =>
    (points[section] ??= []).push({ column, row, label, diastolicRow });
  const { parameters: p } = result;

  if (obs.date) {
    plot(1, { lines: obs.date.replace('-', '\n').split('\n'), spoken: obs.date.replace('-', ' '), tooltip: ['NEWS2 observations'] });
  }
  plot(2, { lines: [obs.time], spoken: obs.time });

  if (p.respirations) {
    const row = firstRow.respirations + p.respirations.band;
    const title = `Respiration ${obs.respirations} breaths/min`;
    plot(row, { lines: [obs.respirations], classes: ['news2-plotted'], tooltip: [title], spoken: `${title}, score ${p.respirations.score}` });
    point('respirations', row, obs.respirations);
  }

  let oxygenTitle = `Oxygen sats ${obs.oxygenSaturation}% on ${result.onOxygen ? 'oxygen' : 'air'}`;
  if (obs.oxygenFlow !== '') oxygenTitle += ` ${obs.oxygenFlow}L/min`;
  if (obs.oxygenPercent !== '') oxygenTitle += ` ${obs.oxygenPercent}%`;
  const oxygenTooltip = [oxygenTitle, ...(obs.oxygenDeviceName ? [`via ${obs.oxygenDeviceName} ${obs.oxygenDeviceCode}`.trimEnd()] : [])];

  if (p.oxygenSaturation) {
    const section = result.scale === '2' ? 'scale2' : 'scale1';
    const row = firstRow[section] + p.oxygenSaturation.band;
    const label = obs.oxygenSaturation.replace('%', '');
    plot(row, { lines: [label], classes: ['news2-plotted'], tooltip: oxygenTooltip, spoken: `${oxygenTitle}, score ${p.oxygenSaturation.score}` });
    point(section, row, label);
  }

  if (!result.onOxygen) plot(26, { lines: ['A'], tooltip: oxygenTooltip, spoken: 'Air, score 0' });
  if (obs.oxygenFlow !== '') {
    plot(27, { lines: [obs.oxygenFlow], tooltip: oxygenTooltip, spoken: `Oxygen ${obs.oxygenFlow} litres per minute, score 2` });
  } else if (result.onOxygen) {
    // no flow rate, so show the percentage. Without either, the device alone shows below
    const lines = obs.oxygenPercent !== '' ? [`${obs.oxygenPercent}%`] : undefined;
    plot(27, { ...(lines && { lines }), ...(lines && { tooltip: oxygenTooltip }), spoken: `On oxygen${lines ? ` ${lines[0]}` : ''}, score 2` });
  }
  if (obs.oxygenDeviceCode !== '') {
    plot(28, { lines: [obs.oxygenDeviceCode], tooltip: oxygenTooltip, spoken: `Device ${obs.oxygenDeviceCode} ${obs.oxygenDeviceName}`.trimEnd() });
  }

  const both = `BP ${obs.systolic}/${obs.diastolic} mmHg`;
  // a diastolic outside the chart limits shows in the top row
  const diastolicRow = isNumeric(obs.diastolic) ? firstRow.bp + Math.max(0, findBand(obs.diastolic, bloodPressureBands)) : null;
  const systolicRow = p.systolic ? firstRow.bp + p.systolic.band : null;
  const sameBand = systolicRow !== null && systolicRow === diastolicRow;
  const boxed = systolicRow === null ? ['news2-boxed'] : []; // no line to show the range, so it has a border
  if (p.systolic && systolicRow !== null) {
    // both values in one cell if they share a band, so that the diastolic is never shown as the systolic
    const label = sameBand ? `${obs.systolic}/${obs.diastolic}` : obs.systolic;
    plot(systolicRow, {
      lines: [label], classes: ['news2-plotted'], tooltip: [sameBand ? both : `BP systolic ${obs.systolic} mmHg`],
      spoken: `BP systolic ${obs.systolic} mmHg, score ${p.systolic.score}${sameBand ? `, diastolic ${obs.diastolic}` : ''}`,
    });
    point('bp', systolicRow, label, sameBand ? null : diastolicRow);
  }
  if (diastolicRow !== null) {
    bloodPressureBands.forEach(({ min }, i) => {
      if (isNumeric(obs.systolic) && Number(obs.systolic) >= min && Number(obs.diastolic) <= min) {
        plot(firstRow.bp + i, { classes: ['news2-range', ...boxed], tooltip: [both] });
      }
    });
    if (!sameBand) {
      plot(diastolicRow, { lines: [obs.diastolic], classes: ['news2-diastolic', ...boxed], spoken: `BP diastolic ${obs.diastolic} mmHg, not scored` });
    }
  }

  if (p.pulse) {
    const row = firstRow.pulse + p.pulse.band;
    const title = `Pulse ${obs.pulse} beats/min${obs.pulsePattern ? ` ${obs.pulsePattern.toLowerCase()}` : ''}`;
    plot(row, { lines: [obs.pulse], classes: ['news2-plotted'], tooltip: [title], spoken: `${title}, score ${p.pulse.score}` });
    point('pulse', row, obs.pulse);
  }
  if (p.consciousness) {
    const row = firstRow.consciousness + p.consciousness.band;
    const letter = acvpuLetter(obs.consciousness)!;
    plot(row, { lines: [letter], classes: ['news2-plotted'], tooltip: [obs.consciousness], spoken: `Consciousness ${obs.consciousness}, score ${p.consciousness.score}` });
    point('consciousness', row, letter);
  }
  if (p.temperature) {
    const row = firstRow.temperature + p.temperature.band;
    const title = `Temp ${obs.temperature} Celsius`;
    plot(row, { lines: [obs.temperature], classes: ['news2-plotted'], tooltip: [title], spoken: `${title}, score ${p.temperature.score}` });
    point('temperature', row, obs.temperature);
  }

  // nothing is shown if there were no observations at all
  if (result.total > 0 || result.missing.length < 6) {
    const differs = differsFromRecorded(obs, result);
    const shown = `${result.complete ? '' : '≥'}${result.total}`;
    const colour = { none: [], low: [], lowmedium: ['news2-yellow'], medium: ['news2-orange'], high: ['news2-red'] }[result.risk];
    const advice = result.complete || result.total > 0 ? `. ${guidance[result.risk].range}: ${guidance[result.risk].threshold}` : '';
    plot(71, {
      lines: [shown + (differs ? '*' : '')], classes: ['news2-plotted', ...colour], tooltip: totalTooltip(when, obs, result),
      spoken: `NEWS total ${result.complete ? '' : 'at least '}${result.total}${result.complete ? '' : ', incomplete, the true score may be higher'}${differs ? `, differs from ${obs.recordedTotal} recorded on the form` : ''}${advice}`,
    });
  }

  if (obs.repeat) {
    plot(73, { lines: [obs.repeat.replace(/ hours?/, '').trim()], classes: ['news2-plotted'], tooltip: [`Repeat NEWS set to ${obs.repeat}`], spoken: `Repeat NEWS set to ${obs.repeat}` });
  }
  if (obs.escalation) {
    plot(74, { lines: [obs.escalation.substring(0, 1)], classes: ['news2-plotted'], tooltip: [`Escalated: ${obs.escalation}`], spoken: `Escalated: ${obs.escalation}` });
  }
  if (obs.initials) {
    plot(75, { lines: [obs.initials], classes: ['news2-plotted'], ...(obs.enteredBy && { tooltip: [`Entered by ${obs.enteredBy}`] }), spoken: obs.enteredBy ? `Entered by ${obs.enteredBy}` : `Initials ${obs.initials}` });
  }
}

function scoreBox(section: SectionDefinition, i: number): ScoreBox | null {
  const scoreOf = (row: RowDefinition | undefined) => row && (row.score ?? 0);
  const score = scoreOf(section.rows[i])!;
  if (i > 0 && scoreOf(section.rows[i - 1]) === score) return null;
  let rowSpan = 1;
  while (scoreOf(section.rows[i + rowSpan]) === score) rowSpan++;
  return { rowSpan, text: score ? String(score) : '', className: `news2-scorebox news2-scorebox${section.id === 'total' ? 'total' : score}` };
}

export function buildChart({ observations, scale = 'recorded', columns = defaultColumns }: ChartOptions): ChartModel {
  const width = Math.max(1, Math.floor(columns) || defaultColumns);
  const sets = observations.slice(-width).map(fromChartObservation);
  const results = sets.map((obs) => calculateNews2(obs, scale));
  const plots: Plots = new Map();
  const points: Partial<Record<SectionId, ChartPoint[]>> = {};
  sets.forEach((obs, i) => plotSet(plots, points, obs, results[i]!, i + 1));

  // a chart appears if it is chosen or has data. Scale 1 is the default
  const recorded = (wanted: '1' | '2') => scale === wanted
    || (scale === 'recorded' && results.some((r, i) => r.scale === wanted && sets[i]!.oxygenSaturation.replace('%', '') !== ''));
  const showScale2 = recorded('2');
  const showScale1 = recorded('1') || !showScale2;
  const visible = definitions.filter((d) => (d.id !== 'scale1' || showScale1) && (d.id !== 'scale2' || showScale2));

  const sections = visible.map((d): ChartSection => ({
    id: d.id,
    rows: d.rows.map((definition, i): ChartRow => {
      const row = d.first + i;
      return {
        row,
        title: i === 0 && d.title ? { ...d.title, rowSpan: d.rows.length, colSpan: d.id === 'total' ? 2 : 1 } : null,
        label: definition.label,
        labelColSpan: d.id === 'record' ? 2 : 1,
        spokenScore: definition.score === undefined ? '' : `, score ${definition.score}`,
        className: [definition.className, definition.score && `news2-score${definition.score}`, d.id === 'scale2' && i === 2 && 'news2-split'].filter(Boolean).join(' '),
        cells: Array.from({ length: width }, (_, c): ChartCell => {
          const key = `${row}-${c + 1}`;
          const cell = plots.get(key);
          return {
            key, row, column: c + 1,
            lines: cell?.lines ?? [],
            className: cell?.classes.join(' ') ?? '',
            spoken: cell?.spoken.join(', ') ?? '',
            tooltip: cell?.tooltip ?? null,
          };
        }),
        scoreBox: scoreBox(d, i),
      };
    }),
  }));

  return {
    columns: width, scale, sections, results,
    lines: visible.filter((d) => d.colour).map((d) => ({ section: d.id, colour: d.colour!, points: points[d.id] ?? [] })),
    empty: observations.length === 0,
  };
}

export function findTooltip(model: ChartModel, key: string | null): Tooltip | null {
  if (key === null) return null;
  if (key === 'scale') return scaleTooltip;
  for (const section of model.sections) {
    for (const row of section.rows) {
      const cell = row.cells.find((c) => c.key === key);
      if (cell) return cell.tooltip;
    }
  }
  return null;
}

/** Patient details for the banner. All optional */
export interface PatientDetails { name?: string; dob?: string; sex?: string; nhsno?: string }

export const bannerItems = (patient: PatientDetails): string[] => [
  patient.name ?? '',
  patient.dob ? `Born: ${patient.dob}` : '',
  patient.sex ? `Gender: ${patient.sex}` : '',
  patient.nhsno ? `NHS: ${patient.nhsno}` : '',
].filter(Boolean);
