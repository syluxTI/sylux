import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'hub-toolbar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './hub-toolbar.scss',
  template: `
    <div class="start">
      <ng-content select="[hub-toolbar-start]" />
    </div>
    <div class="end">
      <ng-content select="[hub-toolbar-end]" />
    </div>
    <div class="rest">
      <ng-content />
    </div>
  `,
})
export class HubToolbar {}
