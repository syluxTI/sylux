import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

@Component({
  selector: 'hub-toggle',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hub-toggle.html',
  styleUrl: './hub-toggle.scss',
})
export class HubToggle {
  readonly checked = model(false);
  readonly label = input('');
  readonly disabled = input(false);

  protected toggle(): void {
    if (this.disabled()) return;
    this.checked.set(!this.checked());
  }
}
