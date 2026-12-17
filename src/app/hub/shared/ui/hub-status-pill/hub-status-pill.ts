import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  input,
  viewChild,
} from '@angular/core';
import anime from 'animejs';
import { SERVICE_STATE_LABELS, ServiceState } from '../../../core/models/service-status';
import { formatLatency } from '../../format/format';

type HubStatusTone = 'ok' | 'warn' | 'hot' | 'cold' | 'none';

const STATE_TONES: Readonly<Record<ServiceState, HubStatusTone>> = {
  unconfigured: 'none',
  checking: 'cold',
  online: 'ok',
  degraded: 'warn',
  offline: 'hot',
};

@Component({
  selector: 'hub-status-pill',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hub-status-pill.html',
  styleUrl: './hub-status-pill.scss',
  host: {
    '[attr.data-tone]': 'tone()',
    '[attr.title]': 'detail() || null',
  },
})
export class HubStatusPill implements OnDestroy {
  readonly state = input.required<ServiceState>();
  readonly label = input('');
  readonly detail = input('');
  readonly latencyMs = input<number | null>(null);

  protected readonly tone = computed(() => STATE_TONES[this.state()]);

  protected readonly text = computed(() => this.label() || SERVICE_STATE_LABELS[this.state()]);

  protected readonly latencyText = computed(() => {
    const latency = this.latencyMs();
    return latency === null ? '' : formatLatency(latency);
  });

  private readonly halo = viewChild<ElementRef<HTMLElement>>('halo');
  private pulse: anime.AnimeInstance | null = null;

  constructor() {
    effect(() => {
      const element = this.halo()?.nativeElement;
      const checking = this.state() === 'checking';
      this.stopPulse(element);
      if (!element || !checking || this.reducedMotion()) return;

      this.pulse = anime({
        targets: element,
        scale: [1, 2.3],
        opacity: [0.55, 0],
        duration: 1500,
        easing: 'easeOutSine',
        loop: true,
      });
    });
  }

  ngOnDestroy(): void {
    this.stopPulse(this.halo()?.nativeElement);
  }

  private stopPulse(element: HTMLElement | undefined): void {
    if (this.pulse) {
      this.pulse.pause();
      this.pulse = null;
    }
    if (element) {
      anime.remove(element);
      element.style.removeProperty('transform');
      element.style.removeProperty('opacity');
    }
  }

  private reducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }
}
