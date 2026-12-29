'use client';

import { Fragment, memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  attachChart, bannerItems, buildChart, chartTitle, copyright, describeScale, findTooltip, firstStop, initialState,
  nextScale, scaleButtonText,
  type ChartHandle, type ChartObservation, type ChartRow, type PatientDetails, type PlacedLine, type RichText,
  type ScaleSetting, type TitleCell, type Tooltip,
} from '@naidihr/news2-core';

export interface News2ChartProps {
  /** Sets of observations, oldest first */
  observations: readonly ChartObservation[];
  /** Shown in a banner above the chart. Leave out for no banner */
  patient?: PatientDetails;
  /** Which SpO2 scale to show. If set, change it from onScaleChange. If not, the chart keeps its own setting */
  scale?: ScaleSetting;
  /** Number of columns. The most recent sets are shown if there are more. Defaults to 20 */
  columns?: number;
  /** Called when the user changes the scale */
  onScaleChange?: (scale: ScaleSetting) => void;
}

// measuring needs the page, so there is nothing to do on a server
const useDrawnEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function News2Chart({ observations, patient, scale, columns, onScaleChange }: News2ChartProps) {
  const [ownScale, setOwnScale] = useState<ScaleSetting>('recorded');
  const shownScale = scale ?? ownScale;
  const model = useMemo(
    () => buildChart({ observations, scale: shownScale, ...(columns !== undefined && { columns }) }),
    [observations, shownScale, columns],
  );
  const [state, setState] = useState(initialState);
  const root = useRef<HTMLElement>(null);
  const handle = useRef<ChartHandle>(null);
  const tooltipElement = useRef<HTMLDivElement>(null);
  const id = useId();

  useDrawnEffect(() => {
    const attached = attachChart(root.current!, setState);
    handle.current = attached;
    return () => attached.destroy();
  }, []);
  useDrawnEffect(() => handle.current?.update(model), [model]);
  useDrawnEffect(() => {
    if (tooltipElement.current) handle.current?.placeTooltip(tooltipElement.current);
  }, [state]);

  const changeScale = () => {
    const next = nextScale(shownScale);
    if (scale === undefined) setOwnScale(next);
    onScaleChange?.(next);
  };
  const tooltip = findTooltip(model, state.tooltip);
  const tooltipId = `${id}-tooltip`;
  const tabStop = state.tabStop ?? firstStop(model);
  const banner = patient ? bannerItems(patient) : [];

  return (
    <section className="news2" ref={root} aria-label="NEWS2 chart">
      <button type="button" className="news2-scale" data-tip="scale" onClick={changeScale} aria-describedby={state.tooltip === 'scale' ? tooltipId : undefined}>
        <Rich text={scaleButtonText} />
      </button>
      <h2 className="news2-title">{chartTitle}</h2>
      <span className="news2-spoken" role="status">{describeScale(shownScale)}</span>
      {banner.length > 0 && (
        <table className="news2-banner" role="presentation"><tbody><tr>{banner.map((item) => <td key={item}>{item}</td>)}</tr></tbody></table>
      )}
      <div className="news2-chart" data-chart="">
        {model.empty ? 'No data' : (
          <>
            <table className={`news2-table${state.lines.length ? ' news2-drawn' : ''}${state.highlighted ? ' news2-highlighting' : ''}`} role="grid" aria-readonly="true" aria-label="Observations. Use the arrow keys to move between readings">
              {model.sections.map((section) => (
                <tbody key={section.id} data-section={section.id} data-line={model.lines.some((l) => l.section === section.id) ? '' : undefined}>
                  {section.rows.map((row) => (
                    <Row
                      key={row.row} row={row} highlighted={state.highlighted}
                      tabStop={tabStop?.startsWith(`${row.row}-`) ? tabStop : null}
                      described={state.tooltip?.startsWith(`${row.row}-`) ? state.tooltip : null} tooltipId={tooltipId}
                    />
                  ))}
                  <tr className="news2-gap" aria-hidden="true"><td colSpan={model.columns + 3} /></tr>
                </tbody>
              ))}
            </table>
            <Lines lines={state.lines} />
            <div className="news2-copyright">{copyright}</div>
          </>
        )}
      </div>
      {tooltip && (
        <div className="news2-tooltip" role="tooltip" id={tooltipId} data-tooltip="" ref={tooltipElement}><TooltipContent tooltip={tooltip} /></div>
      )}
    </section>
  );
}

function Rich({ text }: { text: RichText }) {
  return text.map((part, i) => (typeof part === 'string' ? <Fragment key={i}>{part}</Fragment> : <sub key={i}>{part.sub}</sub>));
}

interface RowProps { row: ChartRow; highlighted: number | null; tabStop: string | null; described: string | null; tooltipId: string }

const Row = memo(function Row({ row, highlighted, tabStop, described, tooltipId }: RowProps) {
  return (
    <tr className={row.className || undefined}>
      {row.title && <Title title={row.title} />}
      {row.label && (
        <th scope="row" className="news2-range-label" colSpan={row.labelColSpan}>
          <Rich text={row.label} />{row.spokenScore && <span className="news2-spoken">{row.spokenScore}</span>}
        </th>
      )}
      {row.cells.map((cell) => (
        <td
          key={cell.key} data-cell={cell.key} data-tip={cell.tooltip ? cell.key : undefined}
          data-column={row.row === 1 && cell.tooltip ? cell.column : undefined}
          className={`news2-cell${cell.className && ` ${cell.className}`}${highlighted === cell.column ? ' news2-highlight' : ''}`}
          tabIndex={cell.tooltip ? (cell.key === tabStop ? 0 : -1) : undefined}
          aria-describedby={cell.key === described ? tooltipId : undefined}
        >
          {cell.lines.length > 0 && (
            <span className="news2-value" aria-hidden="true">{cell.lines.map((line, i) => <Fragment key={i}>{i > 0 && <br />}{line}</Fragment>)}</span>
          )}
          {cell.spoken && <span className="news2-spoken">{cell.spoken}</span>}
        </td>
      ))}
      {row.scoreBox && <td className={row.scoreBox.className} rowSpan={row.scoreBox.rowSpan} aria-hidden="true">{row.scoreBox.text}</td>}
    </tr>
  );
});

function Title({ title }: { title: TitleCell }) {
  return (
    <th scope={title.rowSpan > 1 ? 'rowgroup' : 'row'} rowSpan={title.rowSpan} colSpan={title.colSpan} className={`news2-heading${title.key ? ' news2-key' : ''}`}>
      {title.letter && <div className="news2-letter">{title.letter}</div>}
      <Rich text={title.text} />
      {title.key && <div>{[0, 1, 2, 3].map((n) => <span key={n} className={`news2-key${n}`}>{n}</span>)}</div>}
      {title.units && <div className="news2-units">{title.units}</div>}
      {title.info && <div className="news2-info">{title.info.map((line, i) => <Fragment key={line}>{i > 0 && <br />}{line}</Fragment>)}</div>}
      {title.warning && <div className="news2-warning">{title.warning}</div>}
    </th>
  );
}

const Lines = memo(function Lines({ lines }: { lines: readonly PlacedLine[] }) {
  return (
    <svg className="news2-lines" aria-hidden="true">
      {lines.map((line) => (
        <g key={line.section} data-line-for={line.section}>
          <path className="news2-outline" d={line.path} />
          <path d={line.path} stroke={line.colour} />
          {line.points.map((p) => <text key={p.x} x={p.labelX} y={p.y - 10} textAnchor={p.labelAnchor}>{p.label}</text>)}
          {line.points.map((p) => p.diastolicY !== null && <line key={p.x} x1={p.x} y1={p.y} x2={p.x} y2={p.diastolicY} stroke={line.colour} />)}
          {line.points.map((p) => <circle key={p.x} cx={p.x} cy={p.y} r={5} fill={line.colour} />)}
        </g>
      ))}
    </svg>
  );
});

function TooltipContent({ tooltip }: { tooltip: Tooltip }) {
  return (
    <>
      {tooltip.heading && <div className="news2-tooltip-heading">{tooltip.heading}</div>}
      {tooltip.blocks.map((block, i) => (block.kind === 'list'
        ? <ul key={i}>{block.items.map((item) => <li key={item}>{item}</li>)}</ul>
        : <div key={i} className={`news2-tooltip-${block.kind}`}>{block.text}</div>))}
    </>
  );
}
