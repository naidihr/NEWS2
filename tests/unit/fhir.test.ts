import { readJson } from '@medplum/definitions';
import { indexStructureDefinitionBundle, validateResource } from '@medplum/core';
import { beforeAll, describe, expect, it } from 'vitest';
import { calculateNews2, fromChartObservation, type ChartObservation } from '@naidihr/news2-core';
import { toFhirBundle } from '@naidihr/news2-core/fhir';
import data from '../../data.json' with { type: 'json' };

let next = 0;
const options = {
  effectiveDateTime: '2026-01-07T11:18:00Z', patientReference: 'Patient/example',
  createId: () => `00000000-0000-4000-8000-${String(++next).padStart(12, '0')}`,
};
const sets: ChartObservation[] = data;
const coded = (o: fhir4.Observation) => o.code.coding?.[0]?.code;
const totalOf = (b: fhir4.Bundle<fhir4.Observation>) => b.entry?.map((e) => e.resource!).find((o) => coded(o) === '1104051000000101');

beforeAll(() => {
  for (const file of ['fhir/r4/profiles-types.json', 'fhir/r4/profiles-resources.json']) indexStructureDefinitionBundle(readJson(file) as never);
});

describe('FHIR export', () => {
  it('is valid FHIR R4 for every set', () => {
    for (const set of sets) {
      const { bundle, warnings } = toFhirBundle(set, options);
      expect(warnings).toEqual([]);
      expect(() => validateResource(bundle as never)).not.toThrow();
      for (const { resource } of bundle.entry!) expect(() => validateResource(resource as never)).not.toThrow();
    }
  });
  it('matches the vital signs profiles', () => {
    const profiles = (readJson('fhir/r4/profiles-others.json') as fhir4.Bundle).entry!.map((e) => e.resource as fhir4.StructureDefinition);
    const profileFor: Record<string, string> = { '9279-1': 'resprate', '2708-6': 'oxygensat', '85354-9': 'bp', '8867-4': 'heartrate', '8310-5': 'bodytemp' };
    const seen = new Set<string>();
    for (const { resource } of toFhirBundle(sets[13]!, options).bundle.entry!) {
      const name = profileFor[coded(resource!) ?? ''];
      if (!name) continue;
      const profile = profiles.find((p) => p.resourceType === 'StructureDefinition' && p.id === name);
      expect(profile, name).toBeDefined();
      if (name === 'bp') {
        // this validator cannot match the profile's nested slices (it also rejects a minimal textbook example),
        // so check the codes the profile fixes for each part
        const parts = resource!.component!;
        ['SystolicBP', 'DiastolicBP'].forEach((slice, i) => {
          const fixed = (path: string) => {
            const element = profile!.snapshot!.element.find((e) => e.id === `Observation.component:${slice}.${path}`);
            return element?.fixedCode ?? element?.fixedUri;
          };
          const code = slice === 'SystolicBP' ? 'SBPCode' : 'DBPCode';
          expect(parts[i]!.code.coding![0]).toMatchObject({ system: fixed(`code.coding:${code}.system`), code: fixed(`code.coding:${code}.code`) });
          expect(parts[i]!.valueQuantity).toMatchObject({ system: fixed('value[x].system'), code: fixed('value[x].code') });
        });
      } else {
        expect(() => validateResource(resource as never, { profile: profile as never }), name).not.toThrow();
      }
      seen.add(name);
    }
    expect([...seen].sort()).toEqual(['bodytemp', 'bp', 'heartrate', 'oxygensat', 'resprate']);
  });
  it('always has the total and scores the chart calculated, on the recorded scale', () => {
    for (const set of sets) {
      const result = calculateNews2(fromChartObservation(set));
      const total = totalOf(toFhirBundle(set, options).bundle)!;
      expect(total.valueInteger).toBe(result.total);
      expect(total.valueInteger).toBe(Number(set.newstotal));
      expect(total.component!.reduce((sum, c) => sum + c.valueInteger!, 0)).toBe(result.total);
      expect(total.component!.some((c) => c.code.coding![0]!.code === (set.oxsatscale === '2' ? '1104321000000108' : '1104311000000102'))).toBe(true);
    }
  });
  it('links the total to every measurement in the bundle', () => {
    const { bundle } = toFhirBundle(sets[0]!, options);
    const others = bundle.entry!.filter((e) => coded(e.resource!) !== '1104051000000101').map((e) => e.fullUrl);
    expect(totalOf(bundle)!.derivedFrom!.map((r) => r.reference)).toEqual(others);
  });
  it('has no total for an incomplete set, and says why', () => {
    const { bundle, warnings } = toFhirBundle({ ...sets[1], temp: '', acvpu: 'Drowsy' }, options);
    expect(totalOf(bundle)).toBeUndefined();
    expect(bundle.entry).toHaveLength(5);
    expect(warnings).toEqual([
      'Consciousness "Drowsy" was not recognised.', 'Temperature was not recorded.',
      'No NEWS2 total was exported, because the set is incomplete and the true score may be higher than 5.',
    ]);
  });
  it('gives each Observation its own UUID', () => {
    const ids = toFhirBundle(sets[0]!).bundle.entry!.map((e) => e.fullUrl!);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  it('exports nothing if nothing was recorded', () => expect(toFhirBundle({}, options).bundle.entry).toBeUndefined());
  it('never guesses the year', () => {
    const { bundle, warnings } = toFhirBundle(sets[0]!);
    expect(bundle.entry!.every((e) => e.resource!.effectiveDateTime === undefined)).toBe(true);
    expect(warnings[0]).toMatch(/not dated/);
    for (const effectiveDateTime of ['07-Jan', '2026-01-07T11:18', '2026-13-45']) {
      expect(toFhirBundle(sets[0]!, { effectiveDateTime }).warnings[0]).toMatch(/not a full FHIR date/);
    }
  });
  it('notes a total that differs from the form', () => {
    const { bundle, warnings } = toFhirBundle({ ...sets[0], newstotal: '9' }, options);
    expect(totalOf(bundle)!.note![0]!.text).toContain('recorded on the form was 9');
    expect(warnings[0]).toContain('differs from the total 9');
  });
});
