import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'hub-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hub-card.html',
  styleUrl: './hub-card.scss',
  host: {
    '[class.is-dense]': 'dense()',
    '[class.is-flush]': 'flush()',
  },
})
export class HubCard {
  readonly title = input('');
  readonly subtitle = input('');
  readonly dense = input(false);
  readonly flush = input(false);
}
