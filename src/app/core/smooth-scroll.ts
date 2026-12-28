import { clamp } from './dom';
import { Teardown } from './teardown';

const rolavel = (no: Element | null): boolean => {
  const raiz = document.documentElement;
  for (let el = no; el && el !== document.body && el !== raiz; el = el.parentElement) {
    if (!el.scrollHeight || el.scrollHeight <= el.clientHeight + 1) continue;
    const over = getComputedStyle(el).overflowY;
    if (over === 'auto' || over === 'scroll') return true;
  }
  return false;
};

export function smoothWheelScroll(td: Teardown): void {
  if (!matchMedia('(pointer: fine)').matches) return;

  const raiz = document.documentElement;
  const maximo = (): number => Math.max(0, raiz.scrollHeight - innerHeight);
  let alvo = scrollY;
  let atual = scrollY;
  let aplicado = scrollY;
  let rodando = false;
  let marca = 0;

  const passo = (agora: number): void => {
    if (!rodando || td.destroyed) return;
    const dt = clamp((agora - marca) / 1000, 0.001, 0.05);
    marca = agora;
    atual += (alvo - atual) * (1 - Math.exp(-dt * 9));
    if (Math.abs(alvo - atual) < 0.35) {
      atual = alvo;
      rodando = false;
    }
    aplicado = atual;
    scrollTo({ top: atual, behavior: 'instant' });
    if (rodando) requestAnimationFrame(passo);
  };

  td.on<WheelEvent>(
    window,
    'wheel',
    (e) => {
      if (e.ctrlKey || e.defaultPrevented) return;
      if (raiz.style.overflow === 'hidden' || document.body.style.overflow === 'hidden') return;
      if (rolavel(e.target as Element)) return;
      const escala = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? innerHeight : 1;
      e.preventDefault();
      if (!rodando) atual = alvo = scrollY;
      alvo = clamp(alvo + e.deltaY * escala, 0, maximo());
      if (!rodando) {
        rodando = true;
        marca = performance.now();
        requestAnimationFrame(passo);
      }
    },
    { passive: false },
  );

  td.on(window, 'scroll', () => {
    if (Math.abs(scrollY - aplicado) < 2) return;
    rodando = false;
    alvo = atual = aplicado = scrollY;
  });
}
