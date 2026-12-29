import {
  bloodPressureBands, consciousnessBands, oxygenScore, pulseBands, respirationBands, saturationScale1Bands,
  saturationScale2Bands, temperatureBands, type Acvpu, type Band, type Score,
} from './bands.js';
import { riskFor, type Risk } from './guidance.js';
import type { ObservationSet, SpO2Scale } from './input.js';

/** Which SpO2 scale to show: the one recorded with each set, or one scale for them all */
export type ScaleSetting = 'recorded' | SpO2Scale;

export interface ParameterScore {
  score: Score;
  /** Position in the parameter's bands, from the top of the chart */
  band: number;
}

export type ParameterName = 'respirations' | 'oxygenSaturation' | 'systolic' | 'pulse' | 'consciousness' | 'temperature';

export interface MissingParameter {
  parameter: ParameterName;
  name: string;
  /** What was recorded, if it could not be scored. Blank if nothing was recorded */
  value: string;
}

export interface NewsResult {
  scale: SpO2Scale;
  parameters: Record<ParameterName, ParameterScore | null>;
  onOxygen: boolean;
  oxygenScore: Score;
  /** Sum of what could be scored. If anything is missing, the true score may be higher */
  total: number;
  /** A single parameter scored 3 */
  redScore: boolean;
  missing: MissingParameter[];
  complete: boolean;
  risk: Risk;
}

const parameterNames: Record<ParameterName, string> = {
  respirations: 'Respirations',
  oxygenSaturation: 'Oxygen saturation',
  systolic: 'Systolic blood pressure',
  pulse: 'Pulse',
  consciousness: 'Consciousness',
  temperature: 'Temperature',
};

export const isNumeric = (value: string): boolean => !Number.isNaN(parseFloat(value)) && Number.isFinite(Number(value));

/** Finds the band for a value, or -1. Rounds to the precision of the chart first, so that 38.05 does not fall between bands */
export function findBand(value: string, bands: readonly Band[], decimals = 0, onOxygen?: boolean): number {
  if (!isNumeric(value)) return -1;
  const factor = 10 ** decimals;
  const rounded = Math.round(Number(value) * factor + 0.000001) / factor;
  return bands.findIndex((b) => rounded >= b.min && rounded <= b.max
    && (!b.when || onOxygen === undefined || (b.when === 'oxygen') === onOxygen));
}

/** Converts a consciousness answer to its ACVPU letter. Null if not recognised, so it is never scored by guesswork */
export function acvpuLetter(value: string): Acvpu | null {
  if (/^(a|alert)$/i.test(value)) return 'A';
  if (/^(c|(new(ly)?([ -]onset)? )?confus(ed|ion))$/i.test(value)) return 'C';
  if (/^(v|voice|verbal)$/i.test(value)) return 'V';
  if (/^(p|pain)$/i.test(value)) return 'P';
  if (/^(u|unresponsive)$/i.test(value)) return 'U';
  return null;
}

/** On oxygen if a flow rate, a percentage or a device was recorded. Device code A is breathing air */
export const isOnOxygen = (obs: ObservationSet): boolean =>
  obs.oxygenFlow !== '' || obs.oxygenPercent !== '' || (obs.oxygenDeviceCode !== '' && obs.oxygenDeviceCode.toUpperCase() !== 'A');

const scoreBand = (value: string, bands: readonly Band[], decimals = 0, onOxygen?: boolean): ParameterScore | null => {
  const band = findBand(value, bands, decimals, onOxygen);
  return band < 0 ? null : { score: bands[band]!.score, band };
};

function scoreConsciousness(value: string): ParameterScore | null {
  const letter = acvpuLetter(value);
  const band = consciousnessBands.findIndex((b) => b.letter === letter);
  return band < 0 ? null : { score: consciousnessBands[band]!.score, band };
}

export function calculateNews2(obs: ObservationSet, setting: ScaleSetting = 'recorded'): NewsResult {
  const scale = setting === 'recorded' ? obs.recordedScale : setting;
  const onOxygen = isOnOxygen(obs);
  const saturation = obs.oxygenSaturation.replace('%', '');

  const parameters: NewsResult['parameters'] = {
    respirations: scoreBand(obs.respirations, respirationBands),
    oxygenSaturation: scale === '2'
      ? scoreBand(saturation, saturationScale2Bands, 0, onOxygen)
      : scoreBand(saturation, saturationScale1Bands),
    systolic: scoreBand(obs.systolic, bloodPressureBands),
    pulse: scoreBand(obs.pulse, pulseBands),
    consciousness: scoreConsciousness(obs.consciousness),
    temperature: scoreBand(obs.temperature, temperatureBands, 1),
  };

  const names = Object.keys(parameters) as ParameterName[];
  const airOrOxygen: Score = onOxygen ? oxygenScore : 0;
  const total = names.reduce((sum, name) => sum + (parameters[name]?.score ?? 0), airOrOxygen as number);
  const redScore = names.some((name) => parameters[name]?.score === 3);
  const missing = names.filter((name) => !parameters[name])
    .map((parameter) => ({ parameter, name: parameterNames[parameter], value: obs[parameter] }));

  return {
    scale, parameters, onOxygen, oxygenScore: airOrOxygen, total, redScore, missing,
    complete: missing.length === 0,
    risk: riskFor(total, redScore),
  };
}

/** True if a total was recorded on the form and it is not the one calculated */
export const differsFromRecorded = (obs: ObservationSet, result: NewsResult): boolean =>
  obs.recordedTotal !== '' && Number(obs.recordedTotal) !== result.total;
