import { Directive } from '@angular/core';

@Directive({
  selector: 'select[hubSelect]',
  standalone: true,
  host: { class: 'hub-select' },
})
export class HubSelect {}
