// The fictional patient and observations used by the original chart. Not a real person.
import data from '../../data.json' with { type: 'json' };
import type { ChartObservation, PatientDetails } from '@naidihr/news2-core';

export const patient: PatientDetails = { name: 'SMITH, John (Mr)', dob: '15-Aug-1956', sex: 'Male', nhsno: '444 444 4444' };
export const observations: ChartObservation[] = data;
