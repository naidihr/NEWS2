/**
 * Optional export of one set of observations as FHIR R4 Observations.
 *
 * Structure follows HL7 FHIR R4 vital signs, and the NHS NEWS2 guidance where it carries over from STU3
 * (https://nhsconnect.github.io/FHIR-NEWS2/). It does not claim to conform to a UK profile.
 * Have the mapping reviewed before using it with a real system.
 */
import type { Bundle, CodeableConcept, Coding, Observation, ObservationComponent, Quantity, Reference } from 'fhir/r4.js';
import type { ChartObservation, ObservationSet } from '../input.js';
import { fromChartObservation } from '../input.js';
import { acvpuLetter, calculateNews2, differsFromRecorded, isNumeric, type NewsResult, type ParameterName } from '../score.js';

export interface FhirOptions {
  /** Full date and time with a time zone, such as 2026-01-07T11:18:00Z. The chart data has no year, and it is never guessed */
  effectiveDateTime?: string;
  /** Such as "Patient/123" */
  patientReference?: string;
  /** Such as "Practitioner/456" */
  performerReference?: string;
  /** Defaults to final */
  status?: 'preliminary' | 'final' | 'amended' | 'corrected';
  /** Supplies a UUID for each Observation. Defaults to a random one */
  createId?: () => string;
}

export interface FhirExport {
  bundle: Bundle<Observation>;
  /** What is missing from the export, and why. Do not ignore these */
  warnings: string[];
}

const LOINC = 'http://loinc.org';
const SNOMED = 'http://snomed.info/sct';
const UCUM = 'http://unitsofmeasure.org';

const loinc = (code: string, display: string): Coding => ({ system: LOINC, code, display });
/** No display, as the official wording is not confirmed. The text describes the code instead */
const snomed = (code: string, text: string): CodeableConcept => ({ coding: [{ system: SNOMED, code }], text });

export const newsCodes = {
  total: snomed('1104051000000101', 'NEWS2 total'),
  respirations: snomed('1104301000000104', 'NEWS2 respiration rate score'),
  scale1: snomed('1104311000000102', 'NEWS2 oxygen saturation scale 1 score'),
  scale2: snomed('1104321000000108', 'NEWS2 oxygen saturation scale 2 score'),
  airOrOxygen: snomed('1104331000000105', 'NEWS2 air or oxygen score'),
  systolic: snomed('1104341000000101', 'NEWS2 systolic blood pressure score'),
  pulse: snomed('1104351000000103', 'NEWS2 pulse score'),
  consciousness: snomed('1104361000000100', 'NEWS2 consciousness score'),
  temperature: snomed('1104371000000107', 'NEWS2 temperature score'),
  acvpu: snomed('1104441000000107', 'Consciousness (ACVPU)'),
} as const;

const acvpuText = { A: 'Alert', C: 'New confusion', V: 'Responds to voice', P: 'Responds to pain', U: 'Unresponsive' } as const;

const vitalSigns: CodeableConcept[] = [{
  coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs', display: 'Vital Signs' }],
}];
const survey: CodeableConcept[] = [{
  coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'survey', display: 'Survey' }],
}];

const quantity = (value: string, unit: string, code: string): Quantity => ({ value: Number(value), unit, system: UCUM, code });
/** crypto.randomUUID is not available on http pages, which hospital networks may use */
function randomId(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}
/** A year, month and day at least. FHIR needs a time zone if there is a time */
const validDate = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2}))?$/;

/**
 * Exports one set of observations. The score is always on the scale recorded with the set, whatever scale the chart
 * is showing. If the set is incomplete there is no total, because a partial score could be read as a final one.
 */
export function toFhirBundle(data: ChartObservation, options: FhirOptions = {}): FhirExport {
  const obs = fromChartObservation(data);
  const result = calculateNews2(obs, 'recorded');
  const warnings: string[] = [];
  const createId = options.createId ?? randomId;
  const entries: { fullUrl: string; resource: Observation }[] = [];

  const effective = options.effectiveDateTime;
  const dated = effective !== undefined && validDate.test(effective) && !Number.isNaN(Date.parse(effective));
  if (!dated) {
    warnings.push(effective === undefined
      ? 'No effectiveDateTime was supplied, so the observations are not dated. FHIR vital signs need a date.'
      : `effectiveDateTime "${effective}" is not a full FHIR date and time, so the observations are not dated.`);
  }
  if (!options.patientReference) warnings.push('No patientReference was supplied, so the observations are not linked to a patient.');

  const add = (content: Omit<Observation, 'resourceType' | 'status'>): Reference => {
    const fullUrl = `urn:uuid:${createId()}`;
    entries.push({
      fullUrl,
      resource: {
        resourceType: 'Observation',
        status: options.status ?? 'final',
        ...content,
        ...(options.patientReference && { subject: { reference: options.patientReference } }),
        ...(dated && { effectiveDateTime: effective }),
        ...(options.performerReference && { performer: [{ reference: options.performerReference }] }),
      },
    });
    return { reference: fullUrl };
  };

  // a blank oxygen record means breathing air, but not if nothing at all was recorded
  const sources = result.onOxygen || result.missing.length < 6 ? addMeasurements(obs, result, add) : [];
  for (const m of result.missing) {
    warnings.push(`${m.name} ${m.value ? `"${m.value}" was not recognised` : 'was not recorded'}.`);
  }

  if (result.complete) {
    addTotal(obs, result, sources, add);
    if (differsFromRecorded(obs, result)) {
      warnings.push(`The calculated total ${result.total} differs from the total ${obs.recordedTotal} recorded on the form.`);
    }
  } else {
    warnings.push(`No NEWS2 total was exported, because the set is incomplete and the true score may be higher than ${result.total}.`);
  }

  return { bundle: { resourceType: 'Bundle', type: 'collection', ...(entries.length > 0 && { entry: entries }) }, warnings };
}

type Add = (content: Omit<Observation, 'resourceType' | 'status'>) => Reference;

/** Exports only what the chart could score, plus the diastolic */
function addMeasurements(obs: ObservationSet, result: NewsResult, add: Add): Reference[] {
  const recorded = (name: ParameterName) => result.parameters[name] !== null;
  const references: Reference[] = [];
  const vital = (codings: Coding[], text: string, content: Partial<Observation>) =>
    references.push(add({ category: vitalSigns, code: { coding: codings, text }, ...content }));

  if (recorded('respirations')) {
    vital([loinc('9279-1', 'Respiratory rate')], 'Respiratory rate', { valueQuantity: quantity(obs.respirations, 'breaths/minute', '/min') });
  }
  if (recorded('oxygenSaturation')) {
    vital(
      [loinc('2708-6', 'Oxygen saturation in Arterial blood'), loinc('59408-5', 'Oxygen saturation in Arterial blood by Pulse oximetry')],
      'Oxygen saturation', { valueQuantity: quantity(obs.oxygenSaturation.replace('%', ''), '%', '%') },
    );
  }
  references.push(addInspiredOxygen(obs, result, add));

  const diastolic = isNumeric(obs.diastolic);
  if (recorded('systolic') || diastolic) {
    const absent = { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/data-absent-reason', code: 'unknown', display: 'Unknown' }] };
    const part = (coding: Coding, value: string, present: boolean): ObservationComponent => ({
      code: { coding: [coding] }, ...(present ? { valueQuantity: quantity(value, 'mmHg', 'mm[Hg]') } : { dataAbsentReason: absent }),
    });
    vital([loinc('85354-9', 'Blood pressure panel with all children optional')], 'Blood pressure', {
      component: [
        part(loinc('8480-6', 'Systolic blood pressure'), obs.systolic, recorded('systolic')),
        part(loinc('8462-4', 'Diastolic blood pressure'), obs.diastolic, diastolic),
      ],
    });
  }
  if (recorded('pulse')) {
    vital([loinc('8867-4', 'Heart rate')], 'Pulse', { valueQuantity: quantity(obs.pulse, 'beats/minute', '/min') });
  }
  if (recorded('consciousness')) {
    references.push(add({
      category: survey, code: newsCodes.acvpu,
      valueCodeableConcept: { text: acvpuText[acvpuLetter(obs.consciousness)!] },
    }));
  }
  if (recorded('temperature')) {
    vital([loinc('8310-5', 'Body temperature')], 'Temperature', { valueQuantity: quantity(obs.temperature, 'degrees Celsius', 'Cel') });
  }
  return references;
}

function addInspiredOxygen(obs: ObservationSet, result: NewsResult, add: Add): Reference {
  const component: ObservationComponent[] = [];
  if (isNumeric(obs.oxygenFlow)) {
    component.push({ code: { coding: [loinc('3151-8', 'Inhaled oxygen flow rate')] }, valueQuantity: quantity(obs.oxygenFlow, 'L/min', 'L/min') });
  }
  if (isNumeric(obs.oxygenPercent)) {
    component.push({ code: { coding: [loinc('3150-0', 'Inhaled oxygen concentration')] }, valueQuantity: quantity(obs.oxygenPercent, '%', '%') });
  }
  if (result.onOxygen && (obs.oxygenDeviceCode || obs.oxygenDeviceName)) {
    component.push({ code: { text: 'Oxygen device' }, valueString: [obs.oxygenDeviceName, obs.oxygenDeviceCode && `(${obs.oxygenDeviceCode})`].filter(Boolean).join(' ') });
  }
  return add({
    category: survey, code: { text: 'Air or oxygen' },
    valueCodeableConcept: { text: result.onOxygen ? 'On supplemental oxygen' : 'Breathing air' },
    ...(component.length > 0 && { component }),
  });
}

function addTotal(obs: ObservationSet, result: NewsResult, sources: Reference[], add: Add): void {
  const p = result.parameters;
  const part = (code: CodeableConcept, value: number): ObservationComponent => ({ code, valueInteger: value });
  add({
    category: survey,
    code: newsCodes.total,
    valueInteger: result.total,
    ...(differsFromRecorded(obs, result) && {
      note: [{ text: `Calculated total. The total recorded on the form was ${obs.recordedTotal}.` }],
    }),
    derivedFrom: sources,
    component: [
      part(newsCodes.respirations, p.respirations!.score),
      part(result.scale === '2' ? newsCodes.scale2 : newsCodes.scale1, p.oxygenSaturation!.score),
      part(newsCodes.airOrOxygen, result.oxygenScore),
      part(newsCodes.systolic, p.systolic!.score),
      part(newsCodes.pulse, p.pulse!.score),
      part(newsCodes.consciousness, p.consciousness!.score),
      part(newsCodes.temperature, p.temperature!.score),
    ],
  });
}
