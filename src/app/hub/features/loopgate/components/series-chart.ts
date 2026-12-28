import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { formatNumber } from '../../../shared';
import { shortDay } from '../loopgate.format';

export interface SeriesChartLine {
  readonly key: string;
  readonly label: string;
  readonly color: string;
  readonly values: readonly number[];
}

interface DrawnLine {
  readonly key: string;
  readonly label: string;
  readonly color: string;
  readonly path: string;
  readonly area: string;
  readonly values: readonly number[];
  readonly total: number;
}

const VIEW_W = 1000;
const PAD_Y = 6;

function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = Math.pow(10, Math.floor(Math.log10(value)));
  const scaled = value / power;
  const step = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10;
  return step * power;
}

@Component({
  selector: 'lg-series-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './series-chart.scss',
  template: `
    <ul class="sc__legend" aria-label="Séries">
      @for (line of drawn(); track line.key) {
        <li>
          <span class="sc__swatch" [style.background]="line.color"></span>
          <span class="sc__name">{{ line.label }}</span>
          <span class="sc__val">{{ readout(line) }}</span>
        </li>
      }
      <li class="sc__when">{{ whenLabel() }}</li>
    </ul>

    <div class="sc__plot" [style.height.px]="height()">
      <div class="sc__axis" aria-hidden="true">
        <span>{{ format()(top()) }}</span>
        <span>{{ format()(top() / 2) === format()(top()) ? '' : format()(top() / 2) }}</span>
        <span>{{ format()(0) }}</span>
      </div>
      <div
        class="sc__stage"
        (pointermove)="onMove($event)"
        (pointerleave)="hover.set(null)"
      >
        <svg
          [attr.viewBox]="'0 0 ' + viewW + ' ' + height()"
          preserveAspectRatio="none"
          role="img"
          [attr.aria-label]="summary()"
        >
          <line class="sc__grid" x1="0" [attr.x2]="viewW" [attr.y1]="padY" [attr.y2]="padY" />
          <line
            class="sc__grid"
            x1="0"
            [attr.x2]="viewW"
            [attr.y1]="height() / 2"
            [attr.y2]="height() / 2"
          />
          <line
            class="sc__grid sc__grid--base"
            x1="0"
            [attr.x2]="viewW"
            [attr.y1]="height() - padY"
            [attr.y2]="height() - padY"
          />
          @for (line of drawn(); track line.key) {
            @if (fill() && drawn().length === 1) {
              <path [attr.d]="line.area" [attr.fill]="line.color" opacity="0.12" />
            }
            <path
              class="sc__line"
              [attr.d]="line.path"
              [attr.stroke]="line.color"
              fill="none"
              vector-effect="non-scaling-stroke"
            />
          }
          @if (hoverX(); as x) {
            <line
              class="sc__cursor"
              [attr.x1]="x"
              [attr.x2]="x"
              y1="0"
              [attr.y2]="height()"
              vector-effect="non-scaling-stroke"
            />
          }
        </svg>
        @for (dot of dots(); track dot.key) {
          <span
            class="sc__dot"
            [style.left.%]="dot.left"
            [style.top.px]="dot.top"
            [style.background]="dot.color"
          ></span>
        }
      </div>
    </div>

    <div class="sc__ticks" aria-hidden="true">
      <span>{{ firstLabel() }}</span>
      <span>{{ lastLabel() }}</span>
    </div>
  `,
})
export class LoopgateSeriesChart {
  readonly labels = input.required<readonly string[]>();
  readonly lines = input.required<readonly SeriesChartLine[]>();
  readonly height = input(220);
  readonly fill = input(true);
  readonly format = input<(value: number) => string>((value) => formatNumber(Math.round(value)));

  protected readonly viewW = VIEW_W;
  protected readonly padY = PAD_Y;
  protected readonly hover = signal<number | null>(null);

  protected readonly top = computed(() => {
    let max = 0;
    for (const line of this.lines()) for (const value of line.values) if (value > max) max = value;
    return niceMax(max);
  });

  protected readonly drawn = computed<readonly DrawnLine[]>(() => {
    const count = this.labels().length;
    const height = this.height();
    const top = this.top();
    return this.lines().map((line) => {
      const points: string[] = [];
      let total = 0;
      for (let i = 0; i < count; i += 1) {
        const value = line.values[i] ?? 0;
        total += value;
        points.push(`${this.x(i, count).toFixed(1)},${this.y(value, top, height).toFixed(1)}`);
      }
      const path = points.length > 0 ? `M${points.join('L')}` : '';
      const area =
        points.length > 0
          ? `${path}L${this.x(count - 1, count).toFixed(1)},${height - PAD_Y}L${this.x(0, count).toFixed(1)},${height - PAD_Y}Z`
          : '';
      return { ...line, path, area, total };
    });
  });

  protected readonly hoverX = computed(() => {
    const index = this.hover();
    if (index === null) return null;
    return Math.max(0.5, this.x(index, this.labels().length));
  });

  protected readonly dots = computed(() => {
    const index = this.hover();
    if (index === null) return [];
    const count = this.labels().length;
    const top = this.top();
    const height = this.height();
    return this.lines().map((line) => ({
      key: line.key,
      color: line.color,
      left: (this.x(index, count) / VIEW_W) * 100,
      top: this.y(line.values[index] ?? 0, top, height),
    }));
  });

  protected readonly whenLabel = computed(() => {
    const index = this.hover();
    const labels = this.labels();
    if (index === null) return `Total · ${labels.length} dias`;
    return shortDay(labels[index] ?? '');
  });

  protected readonly firstLabel = computed(() => shortDay(this.labels()[0] ?? ''));
  protected readonly lastLabel = computed(() => {
    const labels = this.labels();
    return shortDay(labels[labels.length - 1] ?? '');
  });

  protected readonly summary = computed(() =>
    this.drawn()
      .map((line) => `${line.label}: ${this.format()(line.total)}`)
      .join('; '),
  );

  protected readout(line: DrawnLine): string {
    const index = this.hover();
    return this.format()(index === null ? line.total : (line.values[index] ?? 0));
  }

  protected onMove(event: PointerEvent): void {
    const target = event.currentTarget;
    if (!(target instanceof HTMLElement)) return;
    const count = this.labels().length;
    if (count === 0) return;
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    this.hover.set(Math.round(ratio * (count - 1)));
  }

  private x(index: number, count: number): number {
    if (count <= 1) return VIEW_W / 2;
    return (index / (count - 1)) * VIEW_W;
  }

  private y(value: number, top: number, height: number): number {
    const usable = height - PAD_Y * 2;
    return PAD_Y + usable - (Math.max(0, value) / top) * usable;
  }
}
