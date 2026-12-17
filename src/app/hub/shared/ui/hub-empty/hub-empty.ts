import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'hub-empty',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './hub-empty.scss',
  template: `
    @if (icon()) {
      <span class="icon" aria-hidden="true">{{ icon() }}</span>
    }
    <h3 class="title">{{ title() }}</h3>
    @if (detail()) {
      <p class="detail">{{ detail() }}</p>
    }
    <div class="action">
      <ng-content />
    </div>
  `,
})
export class HubEmpty {
  readonly title = input.required<string>();
  readonly detail = input('');
  readonly icon = input('');
}
