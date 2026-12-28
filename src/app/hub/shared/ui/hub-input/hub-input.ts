import { Directive } from '@angular/core';

@Directive({
  selector: 'input[hubInput], textarea[hubInput]',
  standalone: true,
  host: { class: 'hub-input' },
})
export class HubInput {}
