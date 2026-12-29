import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { toFhirBundle } from '@naidihr/news2-core/fhir';
import { News2Chart } from '@naidihr/news2-react';
import '@naidihr/news2-core/chart.css';
import '../../shared/demo.css';
import { observations, patient } from '../../shared/sample';

function Demo() {
  const [fhir, setFhir] = useState('');
  const showFhir = () => {
    const { bundle, warnings } = toFhirBundle(observations.at(-1)!);
    setFhir(JSON.stringify({ warnings, bundle }, null, 2));
  };
  return (
    <>
      <News2Chart observations={observations} patient={patient} />
      <div className="demo-fhir">
        <p>Demonstration only. The patient is fictional. Do not enter real patient details.</p>
        <button type="button" onClick={showFhir}>View latest set as FHIR</button>
        {fhir && <pre tabIndex={0} aria-label="FHIR output">{fhir}</pre>}
      </div>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Demo /></StrictMode>);
