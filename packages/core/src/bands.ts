/**
 * NEWS2 scoring bands, in the row order of the chart.
 * Reproduced from: Royal College of Physicians. National Early Warning Score (NEWS) 2: Standardising the
 * assessment of acute-illness severity in the NHS. Updated report of a working party. London: RCP, 2017.
 * Do not change these without checking the RCP chart.
 */

export type Score = 0 | 1 | 2 | 3;

/** Text with subscripts, such as SpO2 */
export type RichText = readonly (string | { readonly sub: string })[];

export interface Band {
  readonly label: RichText;
  readonly score: Score;
  readonly min: number;
  readonly max: number;
  /** SpO2 scale 2 only: whether the band applies on air or on oxygen. Neither means both */
  readonly when?: 'air' | 'oxygen';
}

const O2 = { sub: '2' } as const;
const band = (label: string | RichText, score: Score, min: number, max: number, when?: 'air' | 'oxygen'): Band => ({
  label: typeof label === 'string' ? [label] : label, score, min, max, ...(when && { when }),
});

export const respirationBands: readonly Band[] = [
  band('≥25', 3, 25, 200),
  band('21–24', 2, 21, 24),
  band('18–20', 0, 18, 20),
  band('15–17', 0, 15, 17),
  band('12–14', 0, 12, 14),
  band('9–11', 1, 9, 11),
  band('≤8', 3, 0, 8),
];

export const saturationScale1Bands: readonly Band[] = [
  band('≥96', 0, 96, 100),
  band('94–95', 1, 94, 95),
  band('92–93', 2, 92, 93),
  band('≤91', 3, 0, 91),
];

export const saturationScale2Bands: readonly Band[] = [
  band(['≥97 on O', O2], 3, 97, 100, 'oxygen'),
  band(['95–96 on O', O2], 2, 95, 96, 'oxygen'),
  band(['93–94 on O', O2], 1, 93, 94, 'oxygen'),
  band('≥93 on air', 0, 93, 100, 'air'),
  band('88–92', 0, 88, 92),
  band('86–87', 1, 86, 87),
  band('84–85', 2, 84, 85),
  band('≤83%', 3, 0, 83),
];

export const bloodPressureBands: readonly Band[] = [
  band('≥220', 3, 220, 500),
  band('201–219', 0, 201, 219),
  band('181–200', 0, 181, 200),
  band('161–180', 0, 161, 180),
  band('141–160', 0, 141, 160),
  band('121–140', 0, 121, 140),
  band('111–120', 0, 111, 120),
  band('101–110', 1, 101, 110),
  band('91–100', 2, 91, 100),
  band('81–90', 3, 81, 90),
  band('71–80', 3, 71, 80),
  band('61–70', 3, 61, 70),
  band('51–60', 3, 51, 60),
  band('≤50', 3, 0, 50),
];

export const pulseBands: readonly Band[] = [
  band('≥131', 3, 131, 500),
  band('121–130', 2, 121, 130),
  band('111–120', 2, 111, 120),
  band('101–110', 1, 101, 110),
  band('91–100', 1, 91, 100),
  band('81–90', 0, 81, 90),
  band('71–80', 0, 71, 80),
  band('61–70', 0, 61, 70),
  band('51–60', 0, 51, 60),
  band('41–50', 1, 41, 50),
  band('31–40', 3, 31, 40),
  band('≤30', 3, 0, 30),
];

export const temperatureBands: readonly Band[] = [
  band('≥39.1°', 2, 39.1, 50),
  band('38.1–39.0°', 1, 38.1, 39.0),
  band('37.1–38.0°', 0, 37.1, 38.0),
  band('36.1–37.0°', 0, 36.1, 37.0),
  band('35.1–36.0°', 1, 35.1, 36.0),
  band('≤35.0°', 3, 0, 35.0),
];

export type Acvpu = 'A' | 'C' | 'V' | 'P' | 'U';

export const consciousnessBands: readonly { letter: Acvpu; label: RichText; score: Score }[] = [
  { letter: 'A', label: ['Alert'], score: 0 },
  { letter: 'C', label: ['Confusion'], score: 3 },
  { letter: 'V', label: ['V'], score: 3 },
  { letter: 'P', label: ['P'], score: 3 },
  { letter: 'U', label: ['U'], score: 3 },
];

/** Being on oxygen scores 2, whether recorded as a flow rate, a percentage or a device */
export const oxygenScore: Score = 2;
