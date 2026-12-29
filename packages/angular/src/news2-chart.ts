import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, ViewEncapsulation, afterRenderEffect, computed, inject,
  input, model, signal, viewChild,
} from '@angular/core';
import {
  attachChart, bannerItems, buildChart, chartTitle, copyright, defaultColumns, describeScale, findTooltip, firstStop,
  initialState, nextScale, scaleButtonText,
  type ChartHandle, type ChartModel, type ChartObservation, type PatientDetails, type RichText, type ScaleSetting, type SectionId,
} from '@naidihr/news2-core';

let count = 0;

@Component({
  selector: 'news2-chart',
  imports: [NgTemplateOutlet],
  templateUrl: './news2-chart.html',
  encapsulation: ViewEncapsulation.None, // styled by @naidihr/news2-core/chart.css
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: block' },
})
export class News2Chart {
  /** Sets of observations, oldest first */
  readonly observations = input.required<readonly ChartObservation[]>();
  /** Shown in a banner above the chart. Leave out for no banner */
  readonly patient = input<PatientDetails>();
  /** Which SpO2 scale to show. Emits scaleChange when the user changes it */
  readonly scale = model<ScaleSetting>('recorded');
  /** Number of columns. The most recent sets are shown if there are more */
  readonly columns = input(defaultColumns);

  protected readonly chart = computed(() => buildChart({ observations: this.observations(), scale: this.scale(), columns: this.columns() }));
  protected readonly state = signal(initialState);
  protected readonly tooltip = computed(() => findTooltip(this.chart(), this.state().tooltip));
  protected readonly tabStop = computed(() => this.state().tabStop ?? firstStop(this.chart()));
  protected readonly banner = computed(() => bannerItems(this.patient() ?? {}));
  protected readonly scaleDescription = computed(() => describeScale(this.scale()));
  protected readonly tooltipId = `news2-chart-${++count}-tooltip`;
  protected readonly chartTitle = chartTitle;
  protected readonly copyright = copyright;
  protected readonly scaleButtonText = scaleButtonText;

  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');
  private readonly tooltipElement = viewChild<ElementRef<HTMLElement>>('tooltipElement');
  private handle: ChartHandle | null = null;

  constructor() {
    // these run in the browser only, after the page is drawn
    afterRenderEffect(() => {
      const chart = this.chart();
      this.handle ??= attachChart(this.root().nativeElement, (state) => this.state.set(state));
      this.handle.update(chart);
    });
    afterRenderEffect(() => {
      this.state();
      const element = this.tooltipElement()?.nativeElement;
      if (element) this.handle?.placeTooltip(element);
    });
    inject(DestroyRef).onDestroy(() => this.handle?.destroy());
  }

  protected changeScale(): void {
    this.scale.set(nextScale(this.scale()));
  }

  protected hasLine(chart: ChartModel, id: SectionId): boolean {
    return chart.lines.some((line) => line.section === id);
  }

  protected parts(text: RichText): { text: string; sub: boolean }[] {
    return text.map((part) => (typeof part === 'string' ? { text: part, sub: false } : { text: part.sub, sub: true }));
  }
}
