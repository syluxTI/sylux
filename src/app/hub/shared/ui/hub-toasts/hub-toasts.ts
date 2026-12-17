import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  viewChildren,
} from '@angular/core';
import { gsap } from 'gsap';
import {
  Notification,
  NotificationStore,
} from '../../../core/notifications/notification.store';

@Component({
  selector: 'hub-toasts',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hub-toasts.html',
  styleUrl: './hub-toasts.scss',
  host: { role: 'log', 'aria-live': 'polite', 'aria-relevant': 'additions' },
})
export class HubToasts implements OnDestroy {
  private readonly store = inject(NotificationStore);

  protected readonly items = this.store.items;

  protected readonly hasMany = computed(() => this.items().length > 2);

  private readonly cards = viewChildren<ElementRef<HTMLElement>>('card');
  private destroyed = false;

  constructor() {
    effect(() => {
      const cards = this.cards();
      if (this.reducedMotion()) return;

      for (const ref of cards) {
        const element = ref.nativeElement;
        if (element.dataset['entered']) continue;
        element.dataset['entered'] = '1';
        gsap.fromTo(
          element,
          { yPercent: 18, autoAlpha: 0, scale: 0.98 },
          {
            yPercent: 0,
            autoAlpha: 1,
            scale: 1,
            duration: 0.5,
            ease: 'expo.out',
            clearProps: 'transform,opacity,visibility',
          },
        );
      }
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    for (const ref of this.cards()) {
      gsap.killTweensOf(ref.nativeElement);
    }
  }

  protected dismiss(item: Notification, index: number): void {
    const element = this.cards()[index]?.nativeElement;
    if (!element || this.reducedMotion()) {
      this.store.dismiss(item.id);
      return;
    }

    gsap.to(element, {
      xPercent: 12,
      autoAlpha: 0,
      duration: 0.32,
      ease: 'power2.in',
      onComplete: () => {
        if (!this.destroyed) this.store.dismiss(item.id);
      },
    });
  }

  protected clearAll(): void {
    this.store.clear();
  }

  private reducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }
}
