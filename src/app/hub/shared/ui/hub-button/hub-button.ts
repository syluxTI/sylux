import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type HubButtonVariant = 'solid' | 'ghost' | 'line' | 'danger';
export type HubButtonSize = 'sm' | 'md';

@Component({
  selector: 'button[hub-button], a[hub-button]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './hub-button.scss',
  host: {
    '[class]': 'hostClass()',
    '[attr.data-loading]': 'loading() ? "" : null',
    '[attr.aria-busy]': 'loading() ? "true" : null',
    '[attr.tabindex]': 'inert() ? -1 : null',
    '[attr.aria-disabled]': 'inert() ? "true" : null',
  },
  template: `
    @if (loading()) {
      <span class="spin" aria-hidden="true"></span>
    }
    <span class="label"><ng-content /></span>
  `,
})
export class HubButton {
  readonly variant = input<HubButtonVariant>('line');
  readonly size = input<HubButtonSize>('md');
  readonly loading = input(false);
  readonly block = input(false);

  protected readonly inert = computed(() => this.loading());

  protected readonly hostClass = computed(() => {
    const classes = ['hub-btn', `hub-btn--${this.variant()}`, `hub-btn--${this.size()}`];
    if (this.block()) classes.push('hub-btn--block');
    return classes.join(' ');
  });
}
