import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';
import { initialsOf, safeHttpUrl } from '../loopgate.format';

@Component({
  selector: 'lg-avatar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-size]': 'size()', 'aria-hidden': 'true' },
  template: `
    <span>{{ initials() }}</span>
    @if (source(); as src) {
      <img
        [src]="src"
        alt=""
        loading="lazy"
        decoding="async"
        referrerpolicy="no-referrer"
        (error)="failed.set(true)"
      />
    }
  `,
  styles: `
    :host {
      position: relative;
      display: inline-grid;
      place-items: center;
      flex: none;
      width: 2rem;
      height: 2rem;
      overflow: hidden;
      border: 1px solid var(--line, rgba(240, 238, 230, 0.13));
      border-radius: 50%;
      background: var(--surface-raise, rgba(240, 238, 230, 0.05));
      font-family: var(--font-label, inherit);
      font-size: 0.6875rem;
      letter-spacing: 0.06em;
      color: var(--text-2, rgba(240, 238, 230, 0.62));
    }

    :host([data-size='lg']) {
      width: 4.5rem;
      height: 4.5rem;
      font-size: 1.125rem;
    }

    :host([data-size='md']) {
      width: 2.75rem;
      height: 2.75rem;
      font-size: 0.8125rem;
    }

    img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  `,
})
export class LoopgateAvatar {
  readonly url = input<string | null>(null);
  readonly label = input('');
  readonly size = input<'sm' | 'md' | 'lg'>('sm');

  protected readonly failed = signal(false);
  protected readonly initials = computed(() => initialsOf(this.label()));
  protected readonly source = computed(() => (this.failed() ? null : safeHttpUrl(this.url())));

  constructor() {
    effect(() => {
      this.url();
      this.failed.set(false);
    });
  }
}
