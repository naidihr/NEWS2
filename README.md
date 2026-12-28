# NEWS2

NEWS2 is the latest version of the National Early Warning Score (NEWS), first produced in 2012 and updated in December 2017, which advocates a system to standardise the assessment and response to acute illness.

## Demonstrations

**[NEWS2 chart](https://naidihr.github.io/NEWS2/chart.html)**: the free, open source chart in this repository. It plots observations from a JSON file on the standard NEWS2 chart, checks the NEWS2 total, and recalculates it if the patient is switched to SpO2 scale 2 (hypercapnic respiratory failure).

**[NEWS2 form and chart](https://eforms-engine.vercel.app/)**: a fuller demonstration of recording observations, automatic scoring, advice, and corrections that keep the original reading and the reason for the change. The form is defined using the HL7 FHIR standard, to support use with electronic patient records. [How it works](https://eforms-engine.vercel.app/help.html)

Please do not enter real patient details in either demonstration.

## Licence and clinical use

The chart code in this repository is available under the [MIT licence](LICENSE). The form software is a separate project, all rights reserved, and needs a written agreement to use. NEWS2 is © Royal College of Physicians 2017.

Both are demonstrations. Anyone using them in patient care is responsible for clinical safety and for meeting medical device requirements.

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
