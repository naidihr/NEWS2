// @vitest-environment jsdom
import '@angular/compiler';
import { createComponent, provideZonelessChangeDetection, type ComponentRef } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { News2Chart as ReactChart, type News2ChartProps } from '@naidihr/news2-react';
import { News2Chart as AngularChart } from '../../packages/angular/dist/fesm2022/naidihr-news2-angular.mjs';
import data from '../../data.json' with { type: 'json' };
import reference from '../reference/reference.json' with { type: 'json' };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const patient = { name: 'SMITH, John (Mr)', dob: '15-Aug-1956', sex: 'Male', nhsno: '444 444 4444' };

type Mount = (props: News2ChartProps) => Promise<{ host: HTMLElement; set: (change: Partial<News2ChartProps>) => Promise<void>; act: (work: () => void) => Promise<void> }>;

const mountReact: Mount = async (props) => {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  let current = props;
  const run = async (work: () => void) => { await act(async () => work()); };
  await run(() => root.render(<ReactChart {...current} />));
  return { host, act: run, set: (change) => run(() => { current = { ...current, ...change }; root.render(<ReactChart {...current} />); }) };
};

const mountAngular: Mount = async ({ onScaleChange, ...inputs }) => {
  const app = await createApplication({ providers: [provideZonelessChangeDetection()] });
  const host = document.body.appendChild(document.createElement('div'));
  const component: ComponentRef<unknown> = createComponent(AngularChart, { environmentInjector: app.injector, hostElement: host });
  const set = async (change: object) => {
    for (const [name, value] of Object.entries(change)) component.setInput(name, value);
    await app.whenStable();
  };
  for (const [name, value] of Object.entries(inputs)) component.setInput(name, value);
  if (onScaleChange) (component.instance as { scale: { subscribe(f: (s: never) => void): void } }).scale.subscribe(onScaleChange);
  app.attachView(component.hostView);
  await app.whenStable();
  return { host, set, act: async (work) => { work(); await app.whenStable(); } };
};

const shown = (host: HTMLElement, row: number) => [...host.querySelectorAll(`[data-cell^="${row}-"]`)].map((c) => c.querySelector('.news2-value')?.textContent ?? '');
const expected = (scale: number) => reference[scale]!.columns.map((c) => c.find((x) => x.row === 71)!.text);

beforeEach(() => document.body.replaceChildren());

describe.each([['React', mountReact], ['Angular', mountAngular]] as const)('%s component', (_, mount) => {
  it('shows the reference totals on each scale, and reports each change', async () => {
    const onScaleChange = vi.fn();
    const { host, act: run } = await mount({ observations: data, patient, onScaleChange });
    const button = host.querySelector<HTMLButtonElement>('button')!;
    expect(shown(host, 71)).toEqual(expected(0));
    await run(() => button.click());
    expect(shown(host, 71)).toEqual(expected(1));
    await run(() => button.click());
    expect(shown(host, 71)).toEqual(expected(2));
    await run(() => button.click());
    expect(shown(host, 71)).toEqual(expected(0));
    expect(onScaleChange.mock.calls.map(([s]) => s)).toEqual(['1', '2', 'recorded']);
  });
  it('takes the scale, columns, patient and observations as inputs', async () => {
    const { host, set } = await mount({ observations: data, scale: '2', columns: 5 });
    expect(shown(host, 71)).toEqual(expected(2).slice(-5));
    expect(host.querySelector('.news2-banner')).toBeNull();
    await set({ scale: '1', columns: 20, patient: { name: 'TEST, Sam' } });
    expect(shown(host, 71)).toEqual(expected(1));
    expect(host.querySelector('.news2-banner')!.textContent).toBe('TEST, Sam');
    await set({ observations: [] });
    expect(host.querySelector('[data-chart]')!.textContent!.trim()).toBe('No data');
  });
  it('shows text from the data as text, not HTML', async () => {
    const { host } = await mount({ observations: [{ ...data[0], userinitials: '<img src=x>' }], patient: { name: '<b>x</b>' } });
    expect(host.querySelector('img, b')).toBeNull();
    expect(host.textContent).toContain('<img src=x>');
  });
});

it('React keeps the scale it is given until the parent changes it', async () => {
  const onScaleChange = vi.fn();
  const { host, act: run } = await mountReact({ observations: data, scale: 'recorded', onScaleChange });
  await run(() => host.querySelector('button')!.click());
  expect(onScaleChange).toHaveBeenCalledWith('1');
  expect(shown(host, 71)).toEqual(expected(0));
});

it('React renders on a server', () => expect(renderToString(<ReactChart observations={data} patient={patient} />)).toContain('NEWS TOTAL'));

it('both components draw the same table', async () => {
  const props = { observations: data, patient };
  const tidy = (host: HTMLElement) => {
    const table = host.querySelector('.news2-table')!.cloneNode(true) as HTMLElement;
    return [...table.querySelectorAll('td, th')].map((c) => [c.tagName, [...c.classList].sort().join(' '), c.textContent!.replace(/\s+/g, ''),
      ...['data-cell', 'data-tip', 'data-column', 'tabindex', 'scope'].map((a) => c.getAttribute(a)), c.getAttribute('colspan') ?? '1', c.getAttribute('rowspan') ?? '1'].join('|'));
  };
  expect(tidy((await mountAngular(props)).host)).toEqual(tidy((await mountReact(props)).host));
});
