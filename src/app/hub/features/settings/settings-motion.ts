import anime from 'animejs';
import { prefersReducedMotion } from '../../core';

export function confirmSave(target: Element): void {
  anime.remove(target);
  if (prefersReducedMotion()) return;
  anime({
    targets: target,
    opacity: [0, 1],
    translateY: [-8, 0],
    duration: 480,
    easing: 'easeOutExpo',
  });
}

export function flashPanel(target: Element): void {
  anime.remove(target);
  if (prefersReducedMotion()) return;
  anime({
    targets: target,
    boxShadow: [
      '0 0 0 0 rgba(28, 127, 78, 0)',
      '0 0 0 3px rgba(28, 127, 78, 0.28)',
      '0 0 0 0 rgba(28, 127, 78, 0)',
    ],
    duration: 900,
    easing: 'easeOutQuad',
  });
}

export interface MotionHandle {
  pause(): void;
}

export function startChecking(target: Element): MotionHandle | null {
  anime.remove(target);
  if (prefersReducedMotion()) return null;
  return anime({
    targets: target,
    opacity: [1, 0.42],
    duration: 720,
    direction: 'alternate',
    loop: true,
    easing: 'easeInOutSine',
  });
}

export function stopChecking(instance: MotionHandle | null, target: Element): void {
  if (instance !== null) instance.pause();
  anime.remove(target);
  if (target instanceof HTMLElement) target.style.removeProperty('opacity');
}
