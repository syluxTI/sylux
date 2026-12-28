import { Directive, ElementRef, inject, input } from '@angular/core';
import { FocusableOption } from '@angular/cdk/a11y';

@Directive({
  selector: '[hubNavItem]',
})
export class HubNavItem implements FocusableOption {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly hubNavItem = input.required<string>();

  focus(): void {
    this.host.nativeElement.focus();
  }

  getLabel(): string {
    return this.hubNavItem();
  }
}
