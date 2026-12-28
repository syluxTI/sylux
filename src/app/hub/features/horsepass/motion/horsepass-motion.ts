import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { prefersReducedMotion } from '../../../core';
import { Teardown } from '../../../../core/teardown';

gsap.registerPlugin(ScrollTrigger);

export const HORSEPASS_REVEAL_ATTR = 'data-hp-reveal';
export const HORSEPASS_ROW_ATTR = 'data-hp-row';

function elementsOf(host: HTMLElement, attribute: string): HTMLElement[] {
  return Array.from(host.querySelectorAll<HTMLElement>(`[${attribute}]`));
}

export function enterScreen(host: HTMLElement, teardown: Teardown): void {
  const panels = elementsOf(host, HORSEPASS_REVEAL_ATTR);

  if (prefersReducedMotion()) {
    gsap.set([host, ...panels], { opacity: 1, y: 0, clearProps: 'transform' });
    return;
  }

  const timeline = gsap.timeline({ defaults: { ease: 'power3.out' } });
  timeline.fromTo(host, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5, clearProps: 'transform' });

  if (panels.length > 0) {
    timeline.fromTo(
      panels,
      { opacity: 0, y: 20 },
      { opacity: 1, y: 0, duration: 0.6, stagger: 0.07, clearProps: 'transform' },
      '-=0.3',
    );
  }

  teardown.onDispose(() => timeline.kill());
}

export function revealRows(host: HTMLElement, teardown: Teardown): void {
  const rows = elementsOf(host, HORSEPASS_ROW_ATTR);
  if (rows.length === 0) return;

  if (prefersReducedMotion()) {
    gsap.set(rows, { opacity: 1, y: 0, clearProps: 'transform' });
    return;
  }

  const immediate = rows.slice(0, 12);
  const deferred = rows.slice(12);

  const timeline = gsap.timeline();
  timeline.fromTo(
    immediate,
    { opacity: 0, y: 12 },
    { opacity: 1, y: 0, duration: 0.42, stagger: 0.028, ease: 'power2.out', clearProps: 'transform' },
  );
  teardown.onDispose(() => timeline.kill());

  if (deferred.length === 0) return;

  gsap.set(deferred, { opacity: 0, y: 12 });
  const triggers = ScrollTrigger.batch(deferred, {
    start: 'top 94%',
    once: true,
    batchMax: 8,
    onEnter: (batch) => {
      gsap.to(batch, {
        opacity: 1,
        y: 0,
        duration: 0.42,
        stagger: 0.028,
        ease: 'power2.out',
        clearProps: 'transform',
        overwrite: 'auto',
      });
    },
  });

  teardown.onDispose(() => {
    for (const trigger of triggers) trigger.kill();
    gsap.killTweensOf(deferred);
  });
}

export function enterNav(band: HTMLElement, teardown: Teardown): void {
  if (prefersReducedMotion()) {
    gsap.set(band, { opacity: 1, y: 0, clearProps: 'transform' });
    return;
  }

  const tween = gsap.fromTo(
    band,
    { opacity: 0, y: -10 },
    {
      opacity: 1,
      y: 0,
      duration: 0.5,
      ease: 'power3.out',
      clearProps: 'transform',
      overwrite: 'auto',
    },
  );

  teardown.onDispose(() => tween.kill());
}
