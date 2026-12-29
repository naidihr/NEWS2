/** Thresholds and responses. Reproduced from the RCP NEWS2 report, 2017 (see bands.ts). */

export type Risk = 'none' | 'low' | 'lowmedium' | 'medium' | 'high';

export interface Guidance {
  readonly risk: 'low' | 'low-medium' | 'medium' | 'high';
  readonly range: string;
  readonly threshold: string;
  readonly repeat: string;
  readonly response: readonly string[];
}

export const guidance: Readonly<Record<Risk, Guidance>> = {
  none: {
    risk: 'low',
    range: 'Total 0',
    threshold: 'Routine monitoring',
    repeat: 'Minimum 12 hourly',
    response: ['Continue routine NEWS monitoring'],
  },
  low: {
    risk: 'low',
    range: 'Total 1–4',
    threshold: 'Ward-based response',
    repeat: 'Minimum 4–6 hourly',
    response: [
      'Inform registered nurse, who must assess the patient',
      'Registered nurse decides whether increased frequency of monitoring and/or escalation of care is required',
    ],
  },
  lowmedium: {
    risk: 'low-medium',
    range: '3 in single parameter',
    threshold: 'Urgent ward-based response',
    repeat: 'Minimum 1 hourly',
    response: [
      'Registered nurse to inform medical team caring for the patient, who will review and decide whether escalation of care is necessary',
    ],
  },
  medium: {
    risk: 'medium',
    range: 'Total 5-6',
    threshold: 'Urgent response threshold',
    repeat: 'Minimum 1 hourly',
    response: [
      'Registered nurse to immediately inform the medical team caring for the patient',
      'Registered nurse to request urgent assessment by a clinician or team with core competencies in the care of acutely ill patients',
      'Provide clinical care in an environment with monitoring facilities',
    ],
  },
  high: {
    risk: 'high',
    range: 'Total 7 or more',
    threshold: 'Emergency response threshold',
    repeat: 'Continuous monitoring of vital signs',
    response: [
      'Registered nurse to immediately inform the medical team caring for the patient – this should be at least at specialist registrar level',
      'Emergency assessment by a team with critical care competencies, including practitioner(s) with advanced airway management skills',
      'Consider transfer of care to a level 2 or 3 clinical care facility, ie higher-dependency unit or ICU',
      'Clinical care in an environment with monitoring facilities',
    ],
  },
};

/** redScore: any one parameter scored 3 */
export function riskFor(total: number, redScore: boolean): Risk {
  if (total >= 7) return 'high';
  if (total >= 5) return 'medium';
  if (total >= 3 && redScore) return 'lowmedium';
  if (total >= 1) return 'low';
  return 'none';
}
