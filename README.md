# NEWS2

NEWS2 is the latest version of the National Early Warning Score (NEWS), first produced in 2012 and updated in December 2017, which advocates a system to standardise the assessment and response to acute illness.

## Demonstrations

**[NEWS2 chart](https://naidihr.github.io/NEWS2/chart.html)**: the free, open source chart in this repository. It plots observations from a JSON file on the standard NEWS2 chart, checks the NEWS2 total, and recalculates it if the patient is switched to SpO2 scale 2 (hypercapnic respiratory failure).

**[NEWS2 form and chart](https://eforms-engine.vercel.app/)**: a fuller demonstration of recording observations, automatic scoring, advice, and corrections that keep the original reading and the reason for the change. The form is defined using the HL7 FHIR standard, to support use with electronic patient records. [How it works](https://eforms-engine.vercel.app/help.html)

Please do not enter real patient details in either demonstration.

## React and Angular components

The chart is also available as a React component and an Angular component. Both use the same core, so the scoring is in one place. They need no other libraries when they run, and they never fetch or send data.

| Package | What it is |
|---|---|
| `@naidihr/news2-core` | Scoring, guidance, chart layout, styles and FHIR export, in TypeScript with no framework |
| `@naidihr/news2-react` | React 19 component |
| `@naidihr/news2-angular` | Angular 22 component |

### Install

The packages are not on npm yet. Build them from this repository (Node 22.22.3 or later):

```bash
npm install
npm run build
npm run pack
```

This puts three `.tgz` files in `dist-packages`. In your own project, install the core and the component for your framework:

```bash
npm install ./naidihr-news2-core-0.1.0.tgz ./naidihr-news2-react-0.1.0.tgz
# or
npm install ./naidihr-news2-core-0.1.0.tgz ./naidihr-news2-angular-0.1.0.tgz
```

### React

```tsx
import { News2Chart } from '@naidihr/news2-react';
import '@naidihr/news2-core/chart.css';

<News2Chart
  observations={observations}
  patient={{ name: 'SMITH, John (Mr)', dob: '15-Aug-1956', sex: 'Male', nhsno: '444 444 4444' }}
  onScaleChange={(scale) => console.log(scale)}
/>
```

If you set `scale`, change it yourself in `onScaleChange`. If you leave it out, the chart keeps its own setting.

### Angular

Add the styles to `angular.json`, in the `build` options:

```json
"styles": ["src/styles.css", "node_modules/@naidihr/news2-core/chart.css"]
```

```ts
import { Component } from '@angular/core';
import { News2Chart, type ChartObservation } from '@naidihr/news2-angular';

@Component({
  selector: 'app-root',
  imports: [News2Chart],
  template: `<news2-chart [observations]="observations" [patient]="patient" (scaleChange)="onScaleChange($event)" />`,
})
export class App {
  observations: ChartObservation[] = [];
  patient = { name: 'SMITH, John (Mr)', dob: '15-Aug-1956', sex: 'Male', nhsno: '444 444 4444' };
  onScaleChange(scale: string) { console.log(scale); }
}
```

You can also bind the scale both ways, with `[(scale)]="scale"`.

### Inputs

| Input | Values |
|---|---|
| `observations` | Sets of observations, oldest first, with the field names in [data.json](data.json). Any field can be left out |
| `patient` | Optional. `name`, `dob`, `sex` and `nhsno`, shown as given. Leave out for no banner |
| `scale` | `'recorded'` (the default), `'1'` or `'2'` |
| `columns` | Number of columns, 20 by default. The most recent sets are shown if there are more |

The scale event gives the new `scale` value. The chart fills the width it is given, from 600 to 1024 pixels. 20 columns need about 800 pixels.

If the data changes, pass a new array. Changing the existing array does not redraw the chart.

### Scoring without a chart

```ts
import { calculateNews2, fromChartObservation, guidance } from '@naidihr/news2-core';

const result = calculateNews2(fromChartObservation(observation));
// result.total, result.complete, result.missing, result.parameters
// guidance[result.risk] has the advice
```

If `complete` is false, the true score may be higher than `total`. Always show this.

### FHIR export

```ts
import { toFhirBundle } from '@naidihr/news2-core/fhir';

const { bundle, warnings } = toFhirBundle(observation, {
  effectiveDateTime: '2026-01-07T11:18:00Z',
  patientReference: 'Patient/123',
});
```

This gives a FHIR R4 Bundle of Observations: one for each measurement, and one for the NEWS2 total with its individual scores. Always check `warnings`.

- The score is on the SpO2 scale recorded with the observations, whatever scale the chart is showing.
- An incomplete set has no NEWS2 total, because a partial score could be read as a final one.
- The chart dates have no year, so supply the full date and time. It is never guessed.
- It does not claim to conform to a UK profile. Have the mapping reviewed before using it with a real system.

### Differences from the original chart

The scoring is the same. The components differ from `chart.html` in these ways:

- If the systolic and diastolic are in the same band, both are shown, such as 115/112. The original labels the point with the diastolic.
- There is no asterisk if no total was recorded on the form.
- If oxygen was recorded as a percentage with no flow rate, the percentage shows in the O<sub>2</sub> row.
- Spelling is corrected, such as Consciousness and systolic.
- The dots are in the middle of their bands. In the original some are up to 3 pixels lower.
- The chart can be used with a keyboard, by touch and with a screen reader.

### Development

```bash
npm run demo:react      # after npm run build
npm run demo:angular
npm test                # builds everything, then runs all the tests
```

`tests/reference` holds what the original chart shows for `data.json`. The tests compare the core and both components with it.

## Licence and clinical use

The chart and component code in this repository is available under the [MIT licence](LICENSE). The form software is a separate project, all rights reserved, and needs a written agreement to use. NEWS2 is © Royal College of Physicians 2017.

Both, and the components, are demonstrations. Anyone using them in patient care is responsible for clinical safety and for meeting medical device requirements.

## How NEWS works
The NEWS is based on a simple aggregate scoring system in which a score is allocated to physiological measurements, already recorded in routine practice, when patients present to, or are being monitored in hospital. Six simple physiological parameters form the basis of the scoring system:

1. respiration rate
1. oxygen saturation
1. systolic blood pressure
1. pulse rate
1. level of consciousness or new confusion*
1. temperature.

*The patient has new-onset confusion, disorientation and/or agitation, where previously their mental state was normal – this may be subtle. The patient may respond to questions coherently, but there is some confusion, disorientation and/or agitation. This would score 3 or 4 on the GCS (rather than the normal 5 for verbal response), and scores 3 on the NEWS system.*

A score is allocated to each parameter as they are measured, with the magnitude of the score reflecting how extremely the parameter varies from the norm. The score is then aggregated and uplifted by 2 points for people requiring supplemental oxygen to maintain their recommended oxygen saturation.

This is a pragmatic approach, with a key emphasis on system-wide standardisation and the use of physiological  parameters that are already routinely measured in NHS hospitals and in prehospital care, recorded on a standardised clinical chart – the NEWS2 chart.

[National Early Warning Score (NEWS) 2](https://www.rcp.ac.uk/resources/national-early-warning-score-news-2/)

Reproduced from: Royal College of Physicians. National Early Warning Score (NEWS) 2: Standardising the assessment of acute-illness severity in the NHS. Updated report of a working party. London: RCP, 2017.
