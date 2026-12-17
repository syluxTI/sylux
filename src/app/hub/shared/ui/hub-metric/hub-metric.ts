import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  viewChild,
} from '@angular/core';
import { LoadState } from '../../../core/http/load-state';
import { countTo } from '../../../core/motion/motion';
import { HUB_NO_DATA, formatNumber } from '../../format/format';
import { HubSkeleton } from '../hub-skeleton/hub-skeleton';

@Component({
  selector: 'hub-metric',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HubSkeleton],
  templateUrl: './hub-metric.html',
  styleUrl: './hub-metric.scss',
  host: { '[attr.data-state]': 'state()' },
})
export class HubMetric {
  readonly label = input.required<string>();
  readonly value = input<number | string | null>(null);
  readonly unit = input('');
  readonly hint = input('');
  readonly state = input<LoadState>('ready');
  readonly decimals = input(0);
  readonly trend = input<number | null>(null);

  protected readonly hasValue = computed(() => this.state() === 'ready' && this.value() !== null);

  protected readonly trendText = computed(() => {
    const trend = this.trend();
    if (trend === null) return '';
    const sign = trend > 0 ? '+' : '';
    return `${sign}${formatNumber(trend, 1)}`;
  });

  protected readonly trendTone = computed(() => {
    const trend = this.trend();
    if (trend === null || trend === 0) return 'flat';
    return trend > 0 ? 'up' : 'down';
  });

  private readonly figure = viewChild<ElementRef<HTMLElement>>('figure');

  constructor() {
    effect(() => {
      const element = this.figure()?.nativeElement;
      if (!element) return;

      const state = this.state();
      const value = this.value();
      const decimals = this.decimals();

      if (state !== 'ready' || value === null) {
        element.textContent = HUB_NO_DATA;
        return;
      }

      if (typeof value === 'string') {
        element.textContent = value;
        return;
      }

      if (this.reducedMotion()) {
        element.textContent = formatNumber(value, decimals);
        return;
      }

      countTo(element, value, { decimals, duration: 0.9 });
    });
  }

  private reducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }
}
