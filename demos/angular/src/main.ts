import { Component, provideBrowserGlobalErrorListeners, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { News2Chart } from '@naidihr/news2-angular';
import { toFhirBundle } from '@naidihr/news2-core/fhir';
import { observations, patient } from '../../shared/sample';

@Component({
  selector: 'demo-root',
  imports: [News2Chart],
  template: `
    <main class="demo">
      <news2-chart [observations]="observations" [patient]="patient" />
      <div class="demo-fhir">
        <p>Demonstration only. The patient is fictional. Do not enter real patient details.</p>
        <button type="button" (click)="showFhir()">View latest set as FHIR</button>
        @if (fhir()) {<pre tabindex="0" aria-label="FHIR output">{{ fhir() }}</pre>}
      </div>
    </main>
  `,
})
class Demo {
  protected readonly observations = observations;
  protected readonly patient = patient;
  protected readonly fhir = signal('');

  protected showFhir(): void {
    const { bundle, warnings } = toFhirBundle(observations.at(-1)!);
    this.fhir.set(JSON.stringify({ warnings, bundle }, null, 2));
  }
}

bootstrapApplication(Demo, { providers: [provideBrowserGlobalErrorListeners()] }).catch((error) => console.error(error));
