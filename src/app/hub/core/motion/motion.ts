import anime from 'animejs';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const SCRAMBLE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/\\<>[]{}_-=+*#%';

interface CountHolder {
  value: number;
}

interface ScrambleHolder {
  progress: number;
}

const countHolders = new WeakMap<HTMLElement, CountHolder>();
const scrambleHolders = new WeakMap<HTMLElement, ScrambleHolder>();

function toElements(target: Element | readonly Element[]): Element[] {
  if (Array.isArray(target)) return target.filter((el): el is Element => el instanceof Element);
  return target instanceof Element ? [target] : [];
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function reveal(
  target: Element | readonly Element[],
  options?: { delay?: number; y?: number; stagger?: number; duration?: number },
): void {
  const elements = toElements(target);
  if (elements.length === 0) return;

  if (prefersReducedMotion()) {
    gsap.set(elements, { opacity: 1, y: 0, clearProps: 'transform' });
    return;
  }

  gsap.fromTo(
    elements,
    { opacity: 0, y: options?.y ?? 18 },
    {
      opacity: 1,
      y: 0,
      duration: options?.duration ?? 0.72,
      delay: options?.delay ?? 0,
      stagger: options?.stagger ?? 0.06,
      ease: 'power3.out',
      clearProps: 'transform',
      overwrite: 'auto',
    },
  );
}

export function countTo(
  el: HTMLElement,
  to: number,
  options?: {
    from?: number;
    duration?: number;
    decimals?: number;
    prefix?: string;
    suffix?: string;
  },
): void {
  const decimals = options?.decimals ?? 0;
  const prefix = options?.prefix ?? '';
  const suffix = options?.suffix ?? '';
  const format = (value: number): string => `${prefix}${value.toFixed(decimals)}${suffix}`;

  const previous = countHolders.get(el);
  if (previous !== undefined) anime.remove(previous);

  if (prefersReducedMotion()) {
    el.textContent = format(to);
    return;
  }

  const holder: CountHolder = { value: previous?.value ?? options?.from ?? 0 };
  countHolders.set(el, holder);

  anime({
    targets: holder,
    value: to,
    duration: options?.duration ?? 900,
    easing: 'easeOutExpo',
    update: () => {
      el.textContent = format(holder.value);
    },
    complete: () => {
      holder.value = to;
      el.textContent = format(to);
    },
  });
}

export function scramble(el: HTMLElement, text: string, options?: { duration?: number }): void {
  const previous = scrambleHolders.get(el);
  if (previous !== undefined) anime.remove(previous);

  if (prefersReducedMotion()) {
    el.textContent = text;
    return;
  }

  const holder: ScrambleHolder = { progress: 0 };
  scrambleHolders.set(el, holder);

  anime({
    targets: holder,
    progress: 1,
    duration: options?.duration ?? 760,
    easing: 'easeInOutQuad',
    update: () => {
      const revealed = Math.floor(holder.progress * text.length);
      let out = '';
      for (let i = 0; i < text.length; i += 1) {
        const char = text.charAt(i);
        if (i < revealed || char === ' ') {
          out += char;
          continue;
        }
        out += SCRAMBLE_ALPHABET.charAt(Math.floor(Math.random() * SCRAMBLE_ALPHABET.length));
      }
      el.textContent = out;
    },
    complete: () => {
      el.textContent = text;
    },
  });
}

export function pulse(target: Element): void {
  if (prefersReducedMotion()) {
    gsap.set(target, { scale: 1, opacity: 1, clearProps: 'transform' });
    return;
  }
  gsap.fromTo(
    target,
    { scale: 1 },
    {
      scale: 1.07,
      duration: 0.18,
      yoyo: true,
      repeat: 1,
      ease: 'power2.inOut',
      clearProps: 'transform',
      overwrite: 'auto',
    },
  );
}

export function killMotion(scope: Element): void {
  const elements: Element[] = [scope, ...Array.from(scope.querySelectorAll('*'))];

  gsap.killTweensOf(elements);

  for (const trigger of ScrollTrigger.getAll()) {
    const element = trigger.trigger;
    if (element instanceof Element && (element === scope || scope.contains(element))) {
      trigger.kill();
    }
  }

  for (const element of elements) {
    if (!(element instanceof HTMLElement)) continue;
    const countHolder = countHolders.get(element);
    if (countHolder !== undefined) {
      anime.remove(countHolder);
      countHolders.delete(element);
    }
    const scrambleHolder = scrambleHolders.get(element);
    if (scrambleHolder !== undefined) {
      anime.remove(scrambleHolder);
      scrambleHolders.delete(element);
    }
  }

  anime.remove(elements);
}
