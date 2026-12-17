import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  input,
  signal,
  viewChild,
} from '@angular/core';
import anime from 'animejs';
import { Teardown } from '../../../../core/teardown';

type CopyStatus = 'idle' | 'done' | 'failed' | 'unsupported';

@Component({
  selector: 'hub-copy',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hub-copy.html',
  styleUrl: './hub-copy.scss',
  host: { '[attr.data-status]': 'status()' },
})
export class HubCopy implements OnDestroy {
  readonly value = input.required<string>();
  readonly label = input('');

  protected readonly status = signal<CopyStatus>('idle');

  protected readonly text = computed(() => this.label() || this.value());

  protected readonly feedback = computed(() => {
    switch (this.status()) {
      case 'done':
        return 'Copiado';
      case 'failed':
        return 'Não foi possível copiar';
      case 'unsupported':
        return 'Cópia indisponível neste navegador';
      default:
        return '';
    }
  });

  private readonly mark = viewChild<ElementRef<HTMLElement>>('mark');
  private readonly teardown = new Teardown();

  ngOnDestroy(): void {
    const element = this.mark()?.nativeElement;
    if (element) anime.remove(element);
    this.teardown.dispose();
  }

  protected copy(): void {
    const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
    if (!clipboard || typeof clipboard.writeText !== 'function') {
      this.status.set('unsupported');
      this.resetLater();
      return;
    }

    clipboard.writeText(this.value()).then(
      () => {
        this.status.set('done');
        this.confirm();
        this.resetLater();
      },
      () => {
        this.status.set('failed');
        this.resetLater();
      },
    );
  }

  private confirm(): void {
    const element = this.mark()?.nativeElement;
    if (!element || this.reducedMotion()) return;

    anime.remove(element);
    anime({
      targets: element,
      scale: [0.65, 1],
      opacity: [0.2, 1],
      duration: 420,
      easing: 'easeOutBack',
    });
  }

  private resetLater(): void {
    this.teardown.timeout(() => this.status.set('idle'), 2200);
  }

  private reducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }
}
