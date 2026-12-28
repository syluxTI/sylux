import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { gsap } from 'gsap';
import { Teardown } from '../../../../core/teardown';

export interface HubSubnavLink {
  readonly path: string;
  readonly label: string;
}

@Component({
  selector: 'hub-subnav',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './hub-subnav.html',
  styleUrl: './hub-subnav.scss',
})
export class HubSubnav implements AfterViewInit, OnDestroy {
  readonly links = input.required<readonly HubSubnavLink[]>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly router = inject(Router);
  private readonly indicator = viewChild<ElementRef<HTMLElement>>('indicator');
  private readonly teardown = new Teardown();
  private tween: gsap.core.Tween | null = null;
  private ready = false;

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.teardown.raf(() => this.sync(false)));

    effect(() => {
      this.links();
      if (this.ready) this.teardown.raf(() => this.sync(true));
    });
  }

  ngAfterViewInit(): void {
    this.ready = true;
    this.teardown.raf(() => this.sync(true));
    this.teardown.on(window, 'resize', () => this.sync(true));
  }

  ngOnDestroy(): void {
    this.tween?.kill();
    this.tween = null;
    this.teardown.dispose();
  }

  private sync(instant: boolean): void {
    const bar = this.indicator()?.nativeElement;
    if (!bar) return;

    const active = this.host.nativeElement.querySelector<HTMLElement>('a.is-active');
    if (!active) {
      gsap.set(bar, { autoAlpha: 0 });
      return;
    }

    const target = { x: active.offsetLeft, width: active.offsetWidth, autoAlpha: 1 };

    this.tween?.kill();
    this.tween = null;

    if (instant || this.reducedMotion()) {
      gsap.set(bar, target);
      return;
    }

    this.tween = gsap.to(bar, { ...target, duration: 0.55, ease: 'expo.out' });
  }

  private reducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }
}
