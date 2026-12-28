import { A11yModule } from '@angular/cdk/a11y';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  inject,
  viewChild,
} from '@angular/core';
import { gsap } from 'gsap';
import { HubButton } from '../../../shared';
import { killMotion, prefersReducedMotion } from '../../../core';
import { CONFIRM_HANDLE, CONFIRM_REQUEST } from './confirm.model';

@Component({
  selector: 'hub-security-confirm',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [A11yModule, HubButton],
  styleUrl: './security-confirm.scss',
  host: {
    role: 'alertdialog',
    'aria-modal': 'true',
    '[attr.aria-labelledby]': 'titleId',
    '[attr.aria-describedby]': 'messageId',
    '[attr.data-tone]': 'request.tone',
    '(keydown.escape)': 'cancel($event)',
  },
  template: `
    <div class="confirm" cdkTrapFocus [cdkTrapFocusAutoCapture]="true" #panel>
      <p class="confirm__eyebrow">Confirmação necessária</p>
      <h2 class="confirm__title" [id]="titleId">{{ request.title }}</h2>
      <p class="confirm__message" [id]="messageId">{{ request.message }}</p>
      @if (request.detail !== null) {
        <p class="confirm__detail">{{ request.detail }}</p>
      }
      <div class="confirm__actions">
        <button hub-button variant="ghost" size="sm" type="button" (click)="cancel()">
          {{ request.cancelLabel }}
        </button>
        <button
          hub-button
          [variant]="request.tone === 'danger' ? 'danger' : 'solid'"
          size="sm"
          type="button"
          (click)="accept()"
        >
          {{ request.confirmLabel }}
        </button>
      </div>
    </div>
  `,
})
export class SecurityConfirm implements OnDestroy {
  private readonly handle = inject(CONFIRM_HANDLE);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly request = inject(CONFIRM_REQUEST);
  protected readonly titleId = 'hub-security-confirm-title';
  protected readonly messageId = 'hub-security-confirm-message';

  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  constructor() {
    afterNextRender(() => {
      const element = this.panel()?.nativeElement;
      if (element === undefined) return;
      if (prefersReducedMotion()) {
        gsap.set(element, { opacity: 1, y: 0, scale: 1 });
        return;
      }
      gsap.fromTo(
        element,
        { opacity: 0, y: 14, scale: 0.985 },
        { opacity: 1, y: 0, scale: 1, duration: 0.38, ease: 'power3.out', clearProps: 'transform' },
      );
    });
  }

  protected accept(): void {
    this.handle.confirm();
  }

  protected cancel(event?: Event): void {
    event?.preventDefault();
    this.handle.cancel();
  }

  ngOnDestroy(): void {
    killMotion(this.host.nativeElement);
  }
}
