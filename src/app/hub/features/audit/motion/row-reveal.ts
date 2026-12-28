import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { countTo, prefersReducedMotion, scramble } from '../../../core';
import { formatNumber } from '../../../shared';

gsap.registerPlugin(ScrollTrigger);

export const SCROLL_REVEAL_THRESHOLD = 24;
export const MAX_SCRAMBLED = 18;

export function revealRows(scope: HTMLElement, selector: string): gsap.Context | null {
  if (prefersReducedMotion()) return null;
  const rows = Array.from(scope.querySelectorAll<HTMLElement>(selector));
  if (rows.length === 0) return null;

  return gsap.context(() => {
    if (rows.length <= SCROLL_REVEAL_THRESHOLD) {
      gsap.fromTo(
        rows,
        { opacity: 0, y: 10 },
        {
          opacity: 1,
          y: 0,
          duration: 0.4,
          ease: 'power2.out',
          stagger: 0.025,
          clearProps: 'opacity,transform',
        },
      );
      return;
    }

    gsap.set(rows, { opacity: 0, y: 10 });
    ScrollTrigger.batch(rows, {
      start: 'top 96%',
      onEnter: (batch) =>
        gsap.to(batch, {
          opacity: 1,
          y: 0,
          duration: 0.4,
          ease: 'power2.out',
          stagger: 0.025,
          overwrite: true,
          clearProps: 'opacity,transform',
        }),
    });
    ScrollTrigger.refresh();
  }, scope);
}

export function scrambleIdentifiers(scope: HTMLElement): void {
  if (prefersReducedMotion()) return;
  const targets = Array.from(scope.querySelectorAll<HTMLElement>('[data-scramble]'));
  for (const target of targets.slice(0, MAX_SCRAMBLED)) {
    const text = target.textContent ?? '';
    if (text.trim() === '') continue;
    scramble(target, text);
  }
}

export function animateCounters(scope: HTMLElement): void {
  const targets = Array.from(scope.querySelectorAll<HTMLElement>('[data-count]'));
  for (const target of targets) {
    const raw = target.getAttribute('data-count');
    if (raw === null) continue;
    const value = Number.parseInt(raw, 10);
    if (!Number.isFinite(value)) continue;
    if (prefersReducedMotion()) {
      target.textContent = formatNumber(value);
      continue;
    }
    countTo(target, value);
  }
}
