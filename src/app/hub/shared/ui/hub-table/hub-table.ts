import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'hub-table',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './hub-table.scss',
  host: {
    '[class.is-dense]': 'dense()',
    '[class.is-sticky]': 'sticky()',
  },
  template: `
    <div class="scroll" data-hub-scroll tabindex="0" role="group" aria-label="Tabela com rolagem horizontal">
      <ng-content />
    </div>
  `,
})
export class HubTable {
  readonly dense = input(false);
  readonly sticky = input(true);
}
