/**
 * Input mapping. The rest of the core only sees ObservationSet, so another source
 * (such as FHIR) can be added later as another function that returns one.
 */

type Value = string | number | null | undefined;

/** One set of observations, using the field names in data.json. Any field can be left out. */
export interface ChartObservation {
  eformdataid?: Value;
  /** Day and month, such as "07-Jan" */
  date?: Value;
  time?: Value;
  resp?: Value;
  /** Oxygen device code. "A" or "a" is breathing air */
  oxcode?: Value;
  oxcodename?: Value;
  oxpercent?: Value;
  oxflow?: Value;
  oxsat?: Value;
  /** "2" for SpO2 scale 2. Anything else is scale 1 */
  oxsatscale?: Value;
  bps?: Value;
  bpd?: Value;
  pulse?: Value;
  pulsepattern?: Value;
  acvpu?: Value;
  temp?: Value;
  /** The total recorded on the form, which the chart checks */
  newstotal?: Value;
  newsrepeat?: Value;
  escalation?: Value;
  userinitials?: Value;
  username?: Value;
  userid?: Value;
}

/** Observations as text, exactly as recorded. Blank means not recorded. */
export interface ObservationSet {
  id: string;
  date: string;
  time: string;
  respirations: string;
  oxygenSaturation: string;
  recordedScale: SpO2Scale;
  oxygenFlow: string;
  oxygenPercent: string;
  oxygenDeviceCode: string;
  oxygenDeviceName: string;
  systolic: string;
  diastolic: string;
  pulse: string;
  pulsePattern: string;
  consciousness: string;
  temperature: string;
  recordedTotal: string;
  repeat: string;
  escalation: string;
  initials: string;
  enteredBy: string;
}

export type SpO2Scale = '1' | '2';

const text = (value: Value): string => (value === null || value === undefined ? '' : String(value));
const trimmed = (value: Value): string => text(value).trim();

export function fromChartObservation(data: ChartObservation): ObservationSet {
  return {
    id: text(data.eformdataid),
    date: trimmed(data.date),
    time: trimmed(data.time),
    respirations: trimmed(data.resp),
    oxygenSaturation: trimmed(data.oxsat),
    recordedScale: text(data.oxsatscale) === '2' ? '2' : '1',
    oxygenFlow: text(data.oxflow),
    oxygenPercent: text(data.oxpercent),
    oxygenDeviceCode: text(data.oxcode),
    oxygenDeviceName: text(data.oxcodename),
    systolic: trimmed(data.bps),
    diastolic: trimmed(data.bpd),
    pulse: trimmed(data.pulse),
    pulsePattern: text(data.pulsepattern),
    consciousness: trimmed(data.acvpu),
    temperature: trimmed(data.temp),
    recordedTotal: text(data.newstotal),
    repeat: text(data.newsrepeat),
    escalation: text(data.escalation),
    initials: text(data.userinitials),
    enteredBy: text(data.username),
  };
}
