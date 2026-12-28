import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

@Component({
  selector: 'hub-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './hub-skeleton.scss',
  host: { 'aria-hidden': 'true' },
  template: `
    @for (row of lines(); track row) {
      <span class="bar" [style.height]="height()" [style.width]="row === last() ? lastWidth() : width()"></span>
    }
  `,
})
export class HubSkeleton {
  readonly rows = input(3);
  readonly height = input('1rem');
  readonly width = input('100%');

  protected readonly lines = computed(() => {
    const total = Math.max(1, Math.floor(this.rows()));
    return Array.from({ length: total }, (_, index) => index);
  });

  protected readonly last = computed(() => this.lines().length - 1);

  protected readonly lastWidth = computed(() => (this.width() === '100%' ? '62%' : this.width()));
}
