/**
 * Pointer, touch and keyboard handling, and the positions of the lines. Shared so that both components behave the same.
 * This is the only part of the core that uses the browser.
 */
import type { ChartModel } from './chart.js';

export interface PlacedPoint { x: number; y: number; label: string; labelX: number; labelAnchor: 'start' | 'middle'; diastolicY: number | null }
export interface PlacedLine { section: string; colour: string; path: string; points: PlacedPoint[] }

export interface ChartState {
  /** Key of the cell whose tooltip is open, or "scale" for the button */
  readonly tooltip: string | null;
  /** Column highlighted from its date */
  readonly highlighted: number | null;
  /** Key of the one cell that Tab moves to. Arrow keys move from there */
  readonly tabStop: string | null;
  readonly lines: readonly PlacedLine[];
}

export const initialState: ChartState = { tooltip: null, highlighted: null, tabStop: null, lines: [] };

interface Stop { key: string; row: number; column: number; section: string }

const stopsIn = (model: ChartModel): Stop[] => model.sections.flatMap((s) => s.rows.flatMap((r) =>
  r.cells.filter((c) => c.tooltip).map((c) => ({ key: c.key, row: c.row, column: c.column, section: s.id }))));

export const firstStop = (model: ChartModel): string | null => stopsIn(model)[0]?.key ?? null;

/** Up and down move through one set of observations. Left and right move to the same measurement in the next set that has one */
export function nextStop(model: ChartModel, from: string, key: string): string | null {
  const stops = stopsIn(model);
  const current = stops.find((s) => s.key === from);
  if (!current) return null;
  const column = stops.filter((s) => s.column === current.column);
  const position = column.indexOf(current);
  const nearest = (candidates: Stop[]) => candidates.reduce<Stop | null>((best, s) => {
    if (!best) return s;
    const step = Math.abs(s.column - current.column) - Math.abs(best.column - current.column);
    return step < 0 || (step === 0 && Math.abs(s.row - current.row) < Math.abs(best.row - current.row)) ? s : best;
  }, null)?.key ?? null;
  const alike = stops.filter((s) => s.section === current.section);
  switch (key) {
    case 'ArrowUp': return column[position - 1]?.key ?? null;
    case 'ArrowDown': return column[position + 1]?.key ?? null;
    case 'ArrowLeft': return nearest(alike.filter((s) => s.column < current.column));
    case 'ArrowRight': return nearest(alike.filter((s) => s.column > current.column));
    case 'Home': return column[0]!.key;
    case 'End': return column[column.length - 1]!.key;
    default: return null;
  }
}

const contentSize = (cell: Element) => {
  const style = getComputedStyle(cell);
  return { width: parseFloat(style.width) || 0, height: parseFloat(style.height) || 0 };
};

function placeLines(container: HTMLElement, model: ChartModel): PlacedLine[] {
  const cellAt = (row: number, column: number) => container.querySelector(`[data-cell="${row}-${column}"]`);
  const sample = container.querySelector('[data-cell^="4-"]');
  if (!sample) return [];
  const { width, height } = contentSize(sample);
  const origin = container.getBoundingClientRect();
  if (!origin.width) return [];
  const at = (row: number, column: number) => {
    const box = cellAt(row, column)!.getBoundingClientRect();
    return { left: box.left - origin.left, top: box.top - origin.top };
  };
  return model.lines.filter((l) => l.points.length > 0).map((line) => {
    const points = line.points.map((p): PlacedPoint => {
      const { left, top } = at(p.row, p.column);
      const x = Math.round(left + width / 2 + 2);
      const wide = p.label.length > 5;
      return {
        x, y: Math.round(top + height / 2 + 1), label: p.label,
        labelX: wide ? x : x - 7, labelAnchor: wide ? 'middle' : 'start',
        diastolicY: p.diastolicRow === null ? null : Math.round(at(p.diastolicRow, p.column).top - height / 2 + 2),
      };
    });
    return { section: line.section, colour: line.colour, points, path: points.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join('') };
  });
}

export interface ChartHandle {
  /** Call after drawing a new model */
  update(model: ChartModel): void;
  /** Call after drawing the tooltip */
  placeTooltip(tooltip: HTMLElement): void;
  destroy(): void;
}

/**
 * root holds the whole component. It must contain an element with data-chart around the table, cells with
 * data-cell, data-tip on anything with a tooltip, data-column on the dates and data-tooltip on the tooltip itself.
 */
export function attachChart(root: HTMLElement, onChange: (state: ChartState) => void): ChartHandle {
  let model: ChartModel | null = null;
  let state = initialState;
  let closing: ReturnType<typeof setTimeout> | undefined;
  const listeners = new AbortController();
  const { signal } = listeners;

  const set = (change: Partial<ChartState>) => {
    const changed = (Object.keys(change) as (keyof ChartState)[]).some((k) => state[k] !== change[k]);
    if (!changed) return;
    state = { ...state, ...change };
    onChange(state);
  };
  const target = (event: Event) => (event.target instanceof Element ? event.target : null);
  const tipOf = (event: Event) => target(event)?.closest<HTMLElement>('[data-tip]')?.dataset['tip'] ?? null;
  const columnOf = (event: Event) => Number(target(event)?.closest<HTMLElement>('[data-column]')?.dataset['column']) || null;
  const open = (tooltip: string) => { clearTimeout(closing); set({ tooltip }); };
  const close = () => { clearTimeout(closing); set({ tooltip: null, highlighted: null }); };
  // a short delay, so that the pointer can move onto the tooltip
  const closeSoon = () => { clearTimeout(closing); closing = setTimeout(close, 150); };

  root.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch') return;
    const tip = tipOf(event);
    if (tip) { open(tip); set({ highlighted: columnOf(event) }); }
    else if (target(event)?.closest('[data-tooltip]')) clearTimeout(closing);
    else if (state.tooltip) closeSoon();
  }, { signal });
  root.addEventListener('pointerleave', (event) => { if (event.pointerType !== 'touch') closeSoon(); }, { signal });
  root.addEventListener('focusin', (event) => {
    const tip = tipOf(event);
    if (!tip) return;
    open(tip);
    set({ highlighted: columnOf(event), ...(tip !== 'scale' && { tabStop: tip }) });
  }, { signal });
  root.addEventListener('focusout', closeSoon, { signal });
  root.addEventListener('click', (event) => {
    const tip = tipOf(event);
    if (tip) { open(tip); set({ highlighted: columnOf(event) }); }
  }, { signal });
  root.addEventListener('keydown', (event) => {
    const tip = tipOf(event);
    if (!model || !tip || tip === 'scale' || event.ctrlKey || event.altKey || event.metaKey) return;
    const next = nextStop(model, tip, event.key);
    if (next) root.querySelector<HTMLElement>(`[data-cell="${next}"]`)?.focus();
    if (next || /^(Arrow|Home|End)/.test(event.key)) event.preventDefault();
  }, { signal });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') close(); }, { signal });
  document.addEventListener('pointerdown', (event) => {
    if (!tipOf(event) && !target(event)?.closest('[data-tooltip]')) close();
  }, { signal });
  window.addEventListener('scroll', () => { if (state.tooltip) onChange(state = { ...state }); }, { signal, capture: true, passive: true });

  const redraw = () => {
    const container = root.querySelector<HTMLElement>('[data-chart]');
    const lines = container && model ? placeLines(container, model) : [];
    if (JSON.stringify(lines) !== JSON.stringify(state.lines)) set({ lines });
  };
  const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(redraw);
  resize?.observe(root);

  return {
    update(next) {
      model = next;
      const stops = stopsIn(next).map((s) => s.key);
      if (!state.tabStop || !stops.includes(state.tabStop)) set({ tabStop: stops[0] ?? null });
      if (state.tooltip && state.tooltip !== 'scale' && !stops.includes(state.tooltip)) close();
      redraw();
    },
    placeTooltip(tooltip) {
      const anchor = root.querySelector(`[data-tip="${state.tooltip}"]`)?.getBoundingClientRect();
      if (!anchor) return;
      const gap = 8;
      const { offsetWidth: width, offsetHeight: height } = tooltip;
      const { clientWidth, clientHeight } = document.documentElement;
      const below = anchor.bottom + gap;
      const above = anchor.top - gap - height;
      const top = below + height <= clientHeight || above < 0 ? Math.max(gap, Math.min(below, clientHeight - height - gap)) : above;
      tooltip.style.top = `${top}px`;
      tooltip.style.left = `${Math.max(gap, Math.min(anchor.left, clientWidth - width - gap))}px`;
    },
    destroy() {
      clearTimeout(closing);
      listeners.abort();
      resize?.disconnect();
    },
  };
}
