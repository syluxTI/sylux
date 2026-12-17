import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'hub-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hub-field.html',
  styleUrl: './hub-field.scss',
  host: { '[class.is-invalid]': 'error().length > 0' },
})
export class HubField {
  readonly label = input.required<string>();
  readonly hint = input('');
  readonly error = input('');
  readonly required = input(false);
  readonly for = input('');
}
