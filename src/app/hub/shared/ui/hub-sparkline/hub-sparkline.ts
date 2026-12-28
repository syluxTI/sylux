import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { HUB_NO_DATA } from '../../format/format';

export type HubSparklineTone = 'paper' | 'ok' | 'warn' | 'hot' | 'cold';

interface SparkGeometry {
  readonly line: string;
  readonly area: string;
  readonly single: boolean;
  readonly dotX: number;
  readonly dotY: number;
}

const WIDTH = 100;
const PAD = 2;

@Component({
  selector: 'hub-sparkline',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hub-sparkline.html',
  styleUrl: './hub-sparkline.scss',
  host: { '[attr.data-tone]': 'tone()', '[style.height.px]': 'height()' },
})
export class HubSparkline {
  readonly points = input.required<readonly number[]>();
  readonly height = input(36);
  readonly tone = input<HubSparklineTone>('paper');

  protected readonly noData = HUB_NO_DATA;
  protected readonly width = WIDTH;

  protected readonly box = computed(() => `0 0 ${WIDTH} ${this.safeHeight()}`);

  protected readonly caption = computed(() => {
    const total = this.points().length;
    if (total === 0) return 'Sem série disponível';
    return `Série com ${total} ponto${total > 1 ? 's' : ''}`;
  });

  protected readonly geometry = computed<SparkGeometry | null>(() => {
    const series = this.points();
    if (series.length === 0) return null;

    const usable = series.filter((value) => Number.isFinite(value));
    if (usable.length === 0) return null;

    const height = this.safeHeight();
    const min = Math.min(...usable);
    const max = Math.max(...usable);
    const span = max - min;

    const toY = (value: number): number =>
      span === 0 ? height / 2 : PAD + (1 - (value - min) / span) * (height - PAD * 2);
    const toX = (index: number): number =>
      usable.length === 1 ? WIDTH / 2 : (index / (usable.length - 1)) * WIDTH;

    const coords = usable.map((value, index) => [toX(index), toY(value)] as const);
    const line = coords
      .map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`)
      .join(' ');

    return {
      line,
      area: `${line} L${WIDTH} ${height} L0 ${height} Z`,
      single: coords.length === 1,
      dotX: coords[0][0],
      dotY: coords[0][1],
    };
  });

  private safeHeight(): number {
    return Math.max(16, Math.round(this.height()));
  }
}
