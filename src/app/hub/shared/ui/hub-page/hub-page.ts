import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  input,
  viewChild,
} from '@angular/core';
import { gsap } from 'gsap';

@Component({
  selector: 'hub-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hub-page.html',
  styleUrl: './hub-page.scss',
})
export class HubPage implements AfterViewInit, OnDestroy {
  readonly eyebrow = input<string>('');
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');

  private readonly head = viewChild.required<ElementRef<HTMLElement>>('head');
  private timeline: gsap.core.Timeline | null = null;

  ngAfterViewInit(): void {
    if (this.reducedMotion()) return;

    const targets = Array.from(
      this.head().nativeElement.querySelectorAll<HTMLElement>('[data-reveal]'),
    );
    if (targets.length === 0) return;

    this.timeline = gsap.timeline();
    this.timeline.fromTo(
      targets,
      { yPercent: 40, autoAlpha: 0 },
      {
        yPercent: 0,
        autoAlpha: 1,
        duration: 0.9,
        ease: 'expo.out',
        stagger: 0.07,
        clearProps: 'transform,opacity,visibility',
      },
    );
  }

  ngOnDestroy(): void {
    this.timeline?.kill();
    this.timeline = null;
  }

  private reducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }
}
