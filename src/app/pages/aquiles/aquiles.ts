import {
  AfterViewInit,
  Component,
  OnDestroy,
  ViewEncapsulation,
  computed,
  inject,
  signal,
} from '@angular/core';
import anime from 'animejs';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import * as THREE from 'three';
import { $, $$, clamp, lerp, movimentoReduzido } from '../../core/dom';
import { I18nService, onLocaleChange } from '../../i18n';
import { PageRuntime } from '../../core/page-runtime';

gsap.registerPlugin(ScrollTrigger);

const curva = (x1: number, y1: number, x2: number, y2: number): ((x: number) => number) => {
  const A = (a: number, b: number): number => 1 - 3 * b + 3 * a;
  const B = (a: number, b: number): number => 3 * b - 6 * a;
  const C = (a: number): number => 3 * a;
  const calc = (t: number, a: number, b: number): number =>
    ((A(a, b) * t + B(a, b)) * t + C(a)) * t;
  const incl = (t: number, a: number, b: number): number =>
    3 * A(a, b) * t * t + 2 * B(a, b) * t + C(a);
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const s = incl(t, x1, x2);
      if (!s) break;
      t -= (calc(t, x1, x2) - x) / s;
    }
    return calc(t, y1, y2);
  };
};

gsap.registerEase('aq-sy', curva(0.16, 1, 0.3, 1));
gsap.registerEase('aq-pe', curva(0.22, 1, 0.36, 1));

interface Bloco {
  n: string;
  titulo: string;
  texto: string;
  cursor: string;
  traco: string[];
  circulos?: Array<[number, number, number]>;
  retangulos?: Array<[number, number, number, number, number]>;
}

interface Plano {
  nome: string;
  preco: string;
  moeda: boolean;
  texto: string;
  acao: string;
  acaoCursor: string;
  destaque: boolean;
  cursor: string;
}

interface Cena {
  clique: (x: number, y: number) => void;
  cor: (hex: number, claro: boolean) => void;
}

@Component({
  selector: 'page-aquiles',
  templateUrl: './aquiles.html',
  styleUrl: './aquiles.css',
  encapsulation: ViewEncapsulation.None,
})
export class Aquiles implements AfterViewInit, OnDestroy {
  protected readonly url = 'https://aquiles.sylux.com.br';

  protected readonly cargaFora = signal(false);
  protected readonly aberto = signal(false);
  protected readonly fabVisivel = signal(false);
  private readonly i18n = inject(I18nService);

  protected readonly t = this.i18n.t;
  protected readonly year = String(new Date().getFullYear());
  protected readonly recado = signal('');

  protected readonly frase = computed(() => this.t('aquiles.method.statement').split(/\s+/));

  protected readonly links = computed(() => [
    { href: '#produto', texto: this.t('aquiles.nav.product') },
    { href: '#malha', texto: this.t('aquiles.nav.mesh') },
    { href: '#fluxo', texto: this.t('aquiles.nav.method') },
    { href: '#planos', texto: this.t('aquiles.nav.plans') },
  ]);

  protected readonly tags = computed(() => this.i18n.list('aquiles.hero.tags'));

  protected readonly selos = computed(() => this.i18n.list('aquiles.mesh.badges'));

  protected readonly blocos = computed<readonly Bloco[]>(() => [
    {
      n: '01',
      titulo: this.t('aquiles.block.contacts.title'),
      cursor: this.t('aquiles.block.contacts.cursor'),
      texto: this.t('aquiles.block.contacts.text'),
      circulos: [[12, 8, 3.4]],
      traco: ['M4.5 20a7.5 7.5 0 0 1 15 0'],
    },
    {
      n: '02',
      titulo: this.t('aquiles.block.pipelines.title'),
      cursor: this.t('aquiles.block.pipelines.cursor'),
      texto: this.t('aquiles.block.pipelines.text'),
      traco: ['M3 5h18l-7 8v6l-4 2v-8Z'],
    },
    {
      n: '03',
      titulo: this.t('aquiles.block.activities.title'),
      cursor: this.t('aquiles.block.activities.cursor'),
      texto: this.t('aquiles.block.activities.text'),
      retangulos: [[3.5, 4.5, 17, 16, 3]],
      traco: ['M8 3v3M16 3v3M3.5 10h17M9 14.5l2 2 4-4'],
    },
    {
      n: '04',
      titulo: this.t('aquiles.block.support.title'),
      cursor: this.t('aquiles.block.support.cursor'),
      texto: this.t('aquiles.block.support.text'),
      traco: ['M20.5 12a8.5 8.5 0 1 1-4.3-7.4', 'M4.2 19.8 5.6 16', 'M8.5 12h7'],
    },
    {
      n: '05',
      titulo: this.t('aquiles.block.automations.title'),
      cursor: this.t('aquiles.block.automations.cursor'),
      texto: this.t('aquiles.block.automations.text'),
      circulos: [
        [6, 6, 2.4],
        [18, 18, 2.4],
      ],
      traco: ['M6 8.4v5.2a4 4 0 0 0 4 4h5.6'],
    },
    {
      n: '06',
      titulo: this.t('aquiles.block.bi.title'),
      cursor: this.t('aquiles.block.bi.cursor'),
      texto: this.t('aquiles.block.bi.text'),
      traco: ['M4 20V10M10 20V4M16 20v-7M22 20H2'],
    },
  ]);

  protected readonly planos = computed<readonly Plano[]>(() => [
    {
      nome: this.t('aquiles.plan.base.name'),
      preco: this.i18n.formatNumber(149),
      moeda: true,
      texto: this.t('aquiles.plan.base.text'),
      acao: this.t('aquiles.plan.base.action'),
      acaoCursor: this.t('aquiles.cursor.subscribe'),
      destaque: false,
      cursor: this.t('aquiles.plan.base.cursor'),
    },
    {
      nome: this.t('aquiles.plan.scale.name'),
      preco: this.i18n.formatNumber(449),
      moeda: true,
      texto: this.t('aquiles.plan.scale.text'),
      acao: this.t('aquiles.plan.scale.action'),
      acaoCursor: this.t('aquiles.cursor.subscribe'),
      destaque: true,
      cursor: this.t('aquiles.plan.scale.cursor'),
    },
    {
      nome: this.t('aquiles.plan.mesh.name'),
      preco: this.t('aquiles.plan.mesh.price'),
      moeda: false,
      texto: this.t('aquiles.plan.mesh.text'),
      acao: this.t('aquiles.plan.mesh.action'),
      acaoCursor: this.t('aquiles.cursor.talk'),
      destaque: false,
      cursor: this.t('aquiles.plan.mesh.cursor'),
    },
  ]);

  private readonly rt = new PageRuntime();
  private readonly fino = matchMedia('(hover: hover) and (pointer: fine)').matches;
  private readonly anima = !movimentoReduzido();

  private readonly ponteiro = { x: innerWidth / 2, y: innerHeight / 2, vx: 0, vy: 0 };
  private readonly docEl = document.documentElement;

  private cena: Cena | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private vaiPara: (destino: number, duracao?: number) => void = () => {};
  private devolve: HTMLElement | null = null;

  constructor() {
    this.recado.set(this.t('aquiles.sheet.hint'));
    onLocaleChange(this.i18n, () => this.relocalizaFrase());
  }

  ngAfterViewInit(): void {
    this.docEl.setAttribute('data-tema', 'escuro');
    this.rt.replayOnRestore();
    this.docEl.style.colorScheme = 'dark';
    this.rt.td.onDispose(() => {
      this.docEl.removeAttribute('data-tema');
      this.docEl.classList.remove('rola-js');
      this.docEl.style.removeProperty('color-scheme');
      this.docEl.style.removeProperty('overflow');
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#070708');
    });

    this.rt.td.on<PointerEvent>(
      window,
      'pointermove',
      (e) => {
        this.ponteiro.vx = e.clientX - this.ponteiro.x;
        this.ponteiro.vy = e.clientY - this.ponteiro.y;
        this.ponteiro.x = e.clientX;
        this.ponteiro.y = e.clientY;
      },
      { passive: true },
    );

    this.ligaRolagem();
    this.cena = this.montaCena();
    this.ligaCursor();
    this.ligaMagnetismo();
    this.ligaVidro();
    this.ligaOndas();
    this.ligaNav();
    this.ligaRevelacao();
    this.ligaContadores();
    this.ligaMalha();
    this.ligaTags();
    this.ligaAcender();
    this.ligaMovimento();
    this.ligaFab();
    this.ligaTeclado();
    const sistema = matchMedia('(prefers-color-scheme: light)');
    if (sistema.matches) this.aplicaTema('claro');
    this.rt.td.on(sistema, 'change', () => this.aplicaTema(sistema.matches ? 'claro' : 'escuro'));
    this.abertura();
  }

  ngOnDestroy(): void {
    this.rt.destroy();
    this.renderer?.dispose();
    this.renderer = null;
    this.cena = null;
  }

  protected trocaTema(): void {
    this.aplicaTema(this.docEl.getAttribute('data-tema') === 'claro' ? 'escuro' : 'claro');
  }

  protected abre(e: Event): void {
    e.preventDefault();
    const origem = e.currentTarget;
    this.devolve = origem instanceof HTMLElement ? origem : null;
    this.aberto.set(true);
    this.docEl.style.overflow = 'hidden';
    if (this.anima) {
      const campos = $$('.veu .campo, .veu form > button, #recado');
      anime.remove(campos);
      anime({
        targets: campos,
        translateY: [16, 0],
        opacity: [0, 1],
        delay: anime.stagger(60, { start: 120 }),
        duration: 700,
        easing: 'easeOutExpo',
      });
    }
    this.rt.td.timeout(() => $<HTMLInputElement>('#f-nome').focus(), 260);
  }

  protected fecha(): void {
    this.aberto.set(false);
    this.docEl.style.removeProperty('overflow');
    this.devolve?.focus();
  }

  protected envia(e: Event): void {
    e.preventDefault();
    const nome = $<HTMLInputElement>('#f-nome').value.trim();
    const mail = $<HTMLInputElement>('#f-mail').value.trim();
    if (!nome || !/.+@.+\..+/.test(mail)) {
      this.recado.set(this.t('aquiles.sheet.invalid'));
      return;
    }
    this.recado.set(this.t('aquiles.sheet.received', { name: nome }));
  }

  private relocalizaFrase(): void {
    this.recado.set(this.t('aquiles.sheet.hint'));
    ScrollTrigger.refresh();
  }

  private aplicaTema(tema: string): void {
    this.docEl.setAttribute('data-tema', tema);
    this.docEl.style.colorScheme = tema === 'claro' ? 'light' : 'dark';
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', tema === 'claro' ? '#f0eee6' : '#070708');
    this.cena?.cor(tema === 'claro' ? 0x0d0d0c : 0xf0eee6, tema === 'claro');
  }

  /* ---------------------------------------------------------- rolagem */

  private ligaRolagem(): void {
    const ativo = this.anima && this.fino;
    const maximo = (): number => Math.max(0, this.docEl.scrollHeight - innerHeight);

    let alvo = scrollY;
    let atual = scrollY;
    let aplicado = scrollY;
    let rodando = false;
    let tween: gsap.core.Tween | null = null;
    let marca = 0;

    const sincroniza = (): void => {
      alvo = atual = aplicado = scrollY;
    };

    const aplica = (y: number): void => {
      aplicado = y;
      scrollTo(0, y);
    };

    const passo = (agora: number): void => {
      if (!rodando || this.rt.td.destroyed) return;
      const dt = clamp((agora - marca) / 1000, 0.001, 0.05);
      marca = agora;
      atual += (alvo - atual) * (1 - Math.exp(-dt * 9));
      if (Math.abs(alvo - atual) < 0.35) {
        atual = alvo;
        rodando = false;
      }
      aplica(atual);
      if (rodando) requestAnimationFrame(passo);
    };

    const empurra = (d: number): void => {
      if (tween) {
        tween.kill();
        tween = null;
      }
      if (!rodando) {
        atual = scrollY;
        alvo = scrollY;
      }
      alvo = clamp(alvo + d, 0, maximo());
      if (!rodando) {
        rodando = true;
        marca = performance.now();
        requestAnimationFrame(passo);
      }
    };

    const vaiPara = (destino: number, duracao?: number): void => {
      const y = clamp(destino, 0, maximo());
      rodando = false;
      if (tween) tween.kill();
      if (!ativo) {
        scrollTo({ top: y, behavior: this.anima ? 'smooth' : 'auto' });
        return;
      }
      const estado = { y: scrollY };
      tween = gsap.to(estado, {
        y,
        duration: duracao ?? clamp(Math.abs(y - scrollY) / 1700, 0.55, 1.5),
        ease: 'aq-sy',
        onUpdate: () => aplica(estado.y),
        onComplete: () => {
          tween = null;
          sincroniza();
        },
      });
    };
    this.vaiPara = vaiPara;

    const rolavel = (no: Element | null): boolean => {
      for (let el = no; el && el !== document.body && el !== this.docEl; el = el.parentElement) {
        if (!el.scrollHeight || el.scrollHeight <= el.clientHeight + 1) continue;
        const over = getComputedStyle(el).overflowY;
        if (over === 'auto' || over === 'scroll') return true;
      }
      return false;
    };

    this.rt.td.on<MouseEvent>(document, 'click', (e) => {
      const link = (e.target as Element).closest('a[href^="#"]');
      if (!link) return;
      const id = link.getAttribute('href')?.slice(1);
      if (!id) return;
      const destino = document.getElementById(id);
      if (!destino) return;
      e.preventDefault();
      vaiPara(destino.getBoundingClientRect().top + scrollY);
      history.replaceState(null, '', `#${id}`);
    });

    if (!ativo) return;

    this.docEl.classList.add('rola-js');

    this.rt.td.on<WheelEvent>(
      window,
      'wheel',
      (e) => {
        if (e.ctrlKey || e.defaultPrevented || this.docEl.style.overflow === 'hidden') return;
        if (rolavel(e.target as Element)) return;
        const escala = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? innerHeight : 1;
        e.preventDefault();
        empurra(e.deltaY * escala);
      },
      { passive: false },
    );

    this.rt.td.on(window, 'scroll', () => {
      if (Math.abs(scrollY - aplicado) < 2) return;
      rodando = false;
      if (tween) {
        tween.kill();
        tween = null;
      }
      sincroniza();
    });

    this.rt.td.on<KeyboardEvent>(
      window,
      'keydown',
      (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (this.docEl.style.overflow === 'hidden') return;
        const campo = document.activeElement;
        const tag = campo ? campo.tagName : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (rolavel(campo)) return;
        const salto = innerHeight * 0.86;
        let d: number | null = null;
        if (e.key === 'ArrowDown') d = 110;
        else if (e.key === 'ArrowUp') d = -110;
        else if (e.key === 'PageDown') d = salto;
        else if (e.key === 'PageUp') d = -salto;
        else if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'A') d = e.shiftKey ? -salto : salto;
        if (d !== null) {
          e.preventDefault();
          empurra(d);
          return;
        }
        if (e.key === 'Home' || e.key === 'End') {
          e.preventDefault();
          vaiPara(e.key === 'Home' ? 0 : maximo());
        }
      },
      { passive: false },
    );

    this.rt.td.on(window, 'resize', sincroniza, { passive: true });
  }

  /* ------------------------------------------------------------- cena */

  private montaCena(): Cena | null {
    const canvas = $<HTMLCanvasElement>('#cena');
    let gl: THREE.WebGLRenderer;
    try {
      gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
    } catch {
      return null;
    }
    this.renderer = gl;
    const pixel = Math.min(devicePixelRatio || 1, 1.5);
    gl.setPixelRatio(pixel);
    gl.setSize(innerWidth, innerHeight, false);
    gl.autoClear = false;

    const comum = {
      uTempo: { value: 0 },
      uCor: { value: new THREE.Color(0xf0eee6) },
      uPixel: { value: pixel },
      uAlonga: { value: 0 },
    };

    const SORTEIO = `
      float sorteio(float n) {
        return fract(sin(n * 12.9898) * 43758.5453123);
      }
    `;

    const indices = (total: number): THREE.BufferGeometry => {
      const dados = new Float32Array(total);
      for (let i = 0; i < total; i++) dados[i] = i;
      const g = new THREE.BufferGeometry();
      g.setAttribute('aId', new THREE.BufferAttribute(dados, 1));
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3));
      g.setDrawRange(0, total);
      return g;
    };

    const palcoG = new THREE.Scene();
    const camG = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.3, 400);
    camG.position.set(0, 2.6, 30);

    const N = innerWidth > 1180 ? 11000 : innerWidth > 680 ? 7000 : 4000;
    const geoG = indices(N);

    const uG = Object.assign({}, comum, {
      uFoco: { value: 34 },
      uOpacidade: { value: 1 },
    });

    const matG = new THREE.ShaderMaterial({
      uniforms: uG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      vertexShader:
        SORTEIO +
        `
        uniform float uTempo;
        uniform float uFoco;
        uniform float uPixel;
        uniform float uOpacidade;
        attribute float aId;
        varying float vAlfa;
        varying float vNitidez;

        void main() {
          float s1 = sorteio(aId + 0.17);
          float s2 = sorteio(aId + 7.31);
          float s3 = sorteio(aId + 19.73);
          float s4 = sorteio(aId + 31.11);
          float semente = sorteio(aId + 53.29);
          float brilho = 0.22 + pow(sorteio(aId + 71.57), 2.6) * 1.05;

          vec3 p;
          float giro = s3 * 6.2831853;
          if (s1 < 0.13) {
            float u = s2 * 2.0 - 1.0;
            float k = sqrt(max(0.0, 1.0 - u * u));
            float rr = 90.0 + s4 * 60.0;
            p = vec3(cos(giro) * k * rr, u * rr * 0.55, sin(giro) * k * rr);
          } else {
            float r = 46.0 * pow(s2, 0.56);
            float bulbo = exp(-r / 9.66);
            p = vec3(cos(giro) * r, (s4 + semente - 1.0) * (0.7 + bulbo * 4.2), sin(giro) * r);
          }

          float raio = length(p.xz);
          float ang = uTempo * (0.082 / (0.5 + raio * 0.055));
          float c = cos(ang);
          float s = sin(ang);
          p.xz = mat2(c, -s, s, c) * p.xz;
          p.y += sin(uTempo * 0.28 + semente * 14.0) * 0.2;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;

          float dist = max(-mv.z, 0.8);
          float nitido = (0.4 + semente * 1.5) * (72.0 / dist);
          float coc = dist < uFoco
            ? (uFoco - dist) / uFoco * 24.0
            : (dist - uFoco) / dist * 2.2;
          float tam = sqrt(nitido * nitido + coc * coc);

          float cintila = 0.7 + 0.3 * sin(uTempo * 1.7 + semente * 52.0);
          vNitidez = clamp(nitido / tam, 0.0, 1.0);
          vAlfa = brilho * cintila * pow(vNitidez, 1.85) * uOpacidade * 0.76;
          gl_PointSize = clamp(tam * 0.44, 0.35, 12.0) * uPixel;
        }
      `,
      fragmentShader: `
        uniform vec3 uCor;
        uniform float uAlonga;
        varying float vAlfa;
        varying float vNitidez;
        void main() {
          vec2 c = (gl_PointCoord - 0.5) * vec2(1.0 + uAlonga, 1.0);
          float r = length(c) * 2.0;
          if (r > 1.0) discard;
          float disco = smoothstep(1.0, 0.74, r);
          float ponto = smoothstep(1.0, 0.0, r);
          float a = mix(disco, ponto, vNitidez) * vAlfa;
          if (a < 0.004) discard;
          gl_FragColor = vec4(uCor, a);
        }
      `,
    });

    const nuvemG = new THREE.Points(geoG, matG);
    nuvemG.frustumCulled = false;
    palcoG.add(nuvemG);

    const matFlare = new THREE.ShaderMaterial({
      uniforms: uG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uCor;
        uniform float uTempo;
        uniform float uOpacidade;
        varying vec2 vUv;

        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          float fora = max(0.0, 1.0 - r);

          float cintila = 0.86 + 0.14 * sin(uTempo * 0.9);
          float nucleo = pow(fora, 42.0) * 1.35;
          float bloom = pow(fora, 3.2) * 0.1;

          float raioH = exp(-pow(p.y * 52.0, 2.0)) * pow(max(0.0, 1.0 - abs(p.x)), 2.3) * 0.46;
          float raioV = exp(-pow(p.x * 64.0, 2.0)) * pow(max(0.0, 1.0 - abs(p.y)), 5.5) * 0.22;

          vec2 d = vec2(p.x + p.y, p.x - p.y) * 0.70710678;
          float raioD =
            (exp(-pow(d.x * 90.0, 2.0)) + exp(-pow(d.y * 90.0, 2.0))) * pow(fora, 4.2) * 0.13;

          float a = (nucleo + bloom + raioH + raioV + raioD) * cintila * uOpacidade;
          if (a < 0.003) discard;
          gl_FragColor = vec4(uCor, clamp(a, 0.0, 1.0));
        }
      `,
    });

    const geoFlare = new THREE.PlaneGeometry(40, 40);
    const flare = new THREE.Mesh(geoFlare, matFlare);
    flare.renderOrder = 2;
    palcoG.add(flare);

    const palcoM = new THREE.Scene();
    const camM = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 200);
    camM.position.set(0, 0, 26);

    const colunas = innerWidth > 1100 ? 118 : innerWidth > 680 ? 86 : 58;
    const filas = innerWidth > 1100 ? 74 : innerWidth > 680 ? 54 : 38;
    const geoM = indices(colunas * filas);

    const uM = Object.assign({}, comum, {
      uPonteiro: { value: new THREE.Vector2(0, 0) },
      uForca: { value: 0 },
      uOnda: { value: new THREE.Vector3(0, 0, -99) },
      uOpacidade: { value: 0 },
      uGrade: { value: new THREE.Vector2(colunas, filas) },
    });

    const matM = new THREE.ShaderMaterial({
      uniforms: uM,
      transparent: true,
      depthWrite: false,
      vertexShader:
        SORTEIO +
        `
        uniform float uTempo;
        uniform vec2 uPonteiro;
        uniform float uForca;
        uniform vec3 uOnda;
        uniform float uPixel;
        uniform float uOpacidade;
        uniform vec2 uGrade;
        attribute float aId;
        varying float vAlfa;

        float membrana(vec2 p, float t) {
          float w = sin(p.x * 0.17 + t * 0.52) * cos(p.y * 0.14 - t * 0.37) * 1.5;
          w += sin((p.x + p.y) * 0.09 - t * 0.26) * 0.95;
          w += sin(length(p) * 0.26 - t * 0.74) * 0.42;
          w += sin(p.y * 0.33 + t * 0.19) * 0.35;
          return w;
        }

        void main() {
          float coluna = mod(aId, uGrade.x);
          float fila = floor(aId / uGrade.x);
          float r1 = sorteio(aId + 2.1);
          float r2 = sorteio(aId + 9.7);

          vec2 grade = vec2(coluna / (uGrade.x - 1.0) - 0.5, fila / (uGrade.y - 1.0) - 0.5);
          vec3 pos = vec3(grade * vec2(50.0, 32.0) + (vec2(r1, r2) - 0.5) * 0.4, 0.0);
          float t = uTempo;

          float d = distance(pos.xy, uPonteiro);
          float bolha = exp(-(d * d) / 112.5);

          pos.z += membrana(pos.xy, t) + bolha * (1.6 + uForca * 5.0);
          pos.xy += normalize(pos.xy - uPonteiro + vec2(0.0001)) * bolha * (0.35 + uForca * 1.1);

          float idade = t - uOnda.z;
          if (idade > 0.0 && idade < 3.4) {
            float anel = exp(-pow(distance(pos.xy, uOnda.xy) - idade * 11.0, 2.0) * 0.1);
            pos.z += anel * 5.6 * (1.0 - idade / 3.4);
          }

          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mv;

          float prof = clamp((pos.z + 3.2) / 9.0, 0.0, 1.0);
          float borda = 1.0 - smoothstep(9.0, 20.0, length(pos.xy));
          float fundo = (0.4 + prof * 0.4) * (0.32 + borda * 0.68);
          vAlfa = (fundo + bolha * (0.6 + uForca * 0.2) + r1 * 0.013) * uOpacidade;
          gl_PointSize = (0.42 + prof * 0.6 + bolha * 1.3) * uPixel * (26.0 / -mv.z) * 1.5;
        }
      `,
      fragmentShader: `
        uniform vec3 uCor;
        uniform float uAlonga;
        varying float vAlfa;
        void main() {
          vec2 c = (gl_PointCoord - 0.5) * vec2(1.0 + uAlonga, 1.0);
          float r = length(c);
          if (r > 0.5) discard;
          float a = smoothstep(0.5, 0.08, r) * vAlfa;
          if (a < 0.004) discard;
          gl_FragColor = vec4(uCor, a);
        }
      `,
    });

    const nuvemM = new THREE.Points(geoM, matM);
    nuvemM.frustumCulled = false;
    palcoM.add(nuvemM);

    const alvo = new THREE.Vector2(0, 0);
    const relogio = new THREE.Clock();
    let forca = 0;
    let largura = 0;
    let altura = 0;
    let rolagem = 0;
    let velRolagem = 0;
    let ultimoY = scrollY;

    const medir = (): void => {
      const d = camM.position.z;
      altura = 2 * Math.tan((camM.fov * Math.PI) / 360) * d;
      largura = altura * camM.aspect;
    };
    medir();

    let larguraCss = innerWidth;
    let alturaCss = innerHeight;
    let agendado = 0;

    const aplicaTamanho = (): void => {
      if (innerWidth === larguraCss && innerHeight === alturaCss) return;
      larguraCss = innerWidth;
      alturaCss = innerHeight;
      gl.setSize(larguraCss, alturaCss, false);
      camM.aspect = larguraCss / alturaCss;
      camM.updateProjectionMatrix();
      camG.aspect = larguraCss / alturaCss;
      camG.updateProjectionMatrix();
      medir();
    };

    this.rt.td.on(
      window,
      'resize',
      () => {
        clearTimeout(agendado);
        agendado = this.rt.td.timeout(aplicaTamanho, 140);
      },
      { passive: true },
    );

    let sobra = 0;

    const quadro = (): void => {
      this.rt.td.raf(quadro);
      if (document.hidden) {
        relogio.getDelta();
        sobra = 0;
        return;
      }

      sobra += Math.min(relogio.getDelta(), 0.05);
      if (sobra < 0.0156) return;
      const dt = sobra;
      sobra = 0;
      comum.uTempo.value += this.anima ? dt : 0;

      const y = scrollY;
      const bruta = (y - ultimoY) / Math.max(innerHeight, 1);
      ultimoY = y;
      velRolagem = lerp(velRolagem, clamp(Math.abs(bruta) * 9, 0, 1), 0.18);
      rolagem = clamp(y / Math.max(innerHeight * 0.92, 1), 0, 1);
      comum.uAlonga.value = this.anima ? velRolagem * 1.9 : 0;

      uG.uOpacidade.value = 1 - rolagem * rolagem;
      uM.uOpacidade.value = 0.95 * clamp((rolagem - 0.4) / 0.72, 0, 1);

      const px = (this.ponteiro.x / innerWidth - 0.5) * largura;
      const py = -(this.ponteiro.y / innerHeight - 0.5) * altura;
      alvo.x = lerp(alvo.x, px, 0.075);
      alvo.y = lerp(alvo.y, py, 0.075);
      uM.uPonteiro.value.copy(alvo);

      const vel = Math.hypot(this.ponteiro.vx, this.ponteiro.vy);
      forca = lerp(forca, clamp(vel / 42, 0, 1), vel > forca * 42 ? 0.3 : 0.045);
      uM.uForca.value = forca;
      this.ponteiro.vx *= 0.86;
      this.ponteiro.vy *= 0.86;

      const nx = this.ponteiro.x / innerWidth - 0.5;
      const ny = this.ponteiro.y / innerHeight - 0.5;

      camM.position.x = lerp(camM.position.x, nx * 2.1, 0.035);
      camM.position.y = lerp(camM.position.y, -ny * 1.4, 0.035);
      camM.lookAt(0, 0, 0);

      camG.position.x = lerp(camG.position.x, nx * 2.6, 0.03);
      camG.position.y = lerp(camG.position.y, 2.6 - ny * 1.8, 0.03);
      camG.position.z = lerp(camG.position.z, 30 - rolagem * 15, 0.08);
      camG.lookAt(-9.4 + nx * 1.4, -9.2 - ny * 1.2, -16);

      flare.quaternion.copy(camG.quaternion);

      gl.clear();
      if (uG.uOpacidade.value > 0.01) gl.render(palcoG, camG);
      if (uM.uOpacidade.value > 0.01) gl.render(palcoM, camM);
    };
    quadro();

    this.rt.td.onDispose(() => {
      geoG.dispose();
      geoM.dispose();
      geoFlare.dispose();
      matG.dispose();
      matM.dispose();
      matFlare.dispose();
    });

    return {
      clique: (x: number, y: number) => {
        const px = (x / innerWidth - 0.5) * largura;
        const py = -(y / innerHeight - 0.5) * altura;
        uM.uOnda.value.set(px, py, comum.uTempo.value);
      },
      cor: (hex: number, claro: boolean) => {
        comum.uCor.value.set(hex);
        const mistura = claro ? THREE.NormalBlending : THREE.AdditiveBlending;
        matG.blending = mistura;
        matFlare.blending = mistura;
        matG.needsUpdate = true;
        matFlare.needsUpdate = true;
      },
    };
  }

  /* ----------------------------------------------------------- cursor */

  private ligaCursor(): void {
    if (!this.fino || !this.anima) return;
    const el = $('#cursor');
    const anel = $('.anel', el);
    const ponto = $('.ponto', el);
    const rotulo = $('.rotulo', el);

    const a = { x: this.ponteiro.x, y: this.ponteiro.y, ang: 0 };
    const p = { x: this.ponteiro.x, y: this.ponteiro.y };
    let escala = 1;
    let alvoEscala = 1;

    const laco = (): void => {
      a.x = lerp(a.x, this.ponteiro.x, 0.17);
      a.y = lerp(a.y, this.ponteiro.y, 0.17);
      p.x = lerp(p.x, this.ponteiro.x, 0.44);
      p.y = lerp(p.y, this.ponteiro.y, 0.44);
      const dx = this.ponteiro.x - a.x;
      const dy = this.ponteiro.y - a.y;
      const vel = clamp(Math.hypot(dx, dy) / 90, 0, 0.42);
      if (vel > 0.012) a.ang = (Math.atan2(dy, dx) * 180) / Math.PI;
      escala = lerp(escala, alvoEscala, 0.14);

      anel.style.transform = `translate(${a.x}px,${a.y}px) rotate(${a.ang}deg) scale(${
        escala * (1 + vel)
      },${escala * (1 - vel * 0.72)})`;
      rotulo.style.transform = `translate(${a.x - rotulo.offsetWidth / 2}px,${a.y - 5}px)`;
      ponto.style.transform = `translate(${p.x}px,${p.y}px)`;
      this.rt.td.raf(laco);
    };
    laco();

    const alvos = '[data-cursor],a,button,input,textarea,.tag';
    this.rt.td.on<PointerEvent>(document, 'pointerover', (e) => {
      const foco = (e.target as Element).closest(alvos);
      if (!foco) return;
      const texto = foco.getAttribute('data-cursor');
      alvoEscala = texto ? 2.25 : 1.6;
      anel.style.borderColor = 'rgb(240 238 230 / .72)';
      if (texto) {
        rotulo.textContent = texto;
        gsap.to(rotulo, { opacity: 1, duration: 0.42, ease: 'aq-sy' });
      }
    });
    this.rt.td.on<PointerEvent>(document, 'pointerout', (e) => {
      if (!(e.target as Element).closest(alvos)) return;
      const rel = e.relatedTarget as Element | null;
      if (rel && rel.closest && rel.closest(alvos)) return;
      alvoEscala = 1;
      anel.style.borderColor = 'rgb(240 238 230 / .45)';
      gsap.to(rotulo, { opacity: 0, duration: 0.3, ease: 'aq-sy' });
    });
  }

  /* ------------------------------------------------------- magnetismo */

  private ligaMagnetismo(): void {
    if (!this.fino || !this.anima) return;
    $$('[data-ima]').forEach((el) => {
      const x = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'aq-sy' });
      const y = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'aq-sy' });
      this.rt.td.on<PointerEvent>(el, 'pointermove', (e) => {
        const r = el.getBoundingClientRect();
        x((e.clientX - r.left - r.width / 2) * 0.28);
        y((e.clientY - r.top - r.height / 2) * 0.42);
      });
      this.rt.td.on(el, 'pointerleave', () => {
        x(0);
        y(0);
      });
    });
  }

  /* ----------------------------------------- vidro: brilho e inclinação */

  private ligaVidro(): void {
    $$('.vidro').forEach((el) => {
      const inclinavel = el.hasAttribute('data-cartao') && this.fino && this.anima;
      const girax = inclinavel
        ? gsap.quickTo(el, 'rotateX', { duration: 0.8, ease: 'aq-sy' })
        : null;
      const giray = inclinavel
        ? gsap.quickTo(el, 'rotateY', { duration: 0.8, ease: 'aq-sy' })
        : null;
      if (inclinavel) gsap.set(el, { transformPerspective: 900 });

      let agendado = false;
      let ex = 0;
      let ey = 0;

      this.rt.td.on<PointerEvent>(
        el,
        'pointermove',
        (e) => {
          ex = e.clientX;
          ey = e.clientY;
          if (agendado) return;
          agendado = true;
          this.rt.td.raf(() => {
            agendado = false;
            const r = el.getBoundingClientRect();
            const mx = ex - r.left;
            const my = ey - r.top;
            el.style.setProperty('--mx', `${mx}px`);
            el.style.setProperty('--my', `${my}px`);
            if (!girax || !giray) return;
            girax((0.5 - my / r.height) * 6);
            giray((mx / r.width - 0.5) * 6);
          });
        },
        { passive: true },
      );

      this.rt.td.on(el, 'pointerleave', () => {
        girax?.(0);
        giray?.(0);
      });
    });
  }

  /* ------------------------------------------------------------ ondas */

  private ligaOndas(): void {
    this.rt.td.on<PointerEvent>(document, 'pointerdown', (e) => {
      this.cena?.clique(e.clientX, e.clientY);
      const botao = (e.target as Element).closest('.pilula, .circular, .fab');
      if (!botao || !this.anima) return;
      const r = botao.getBoundingClientRect();
      const onda = document.createElement('span');
      onda.className = 'onda';
      const tam = Math.max(r.width, r.height) * 2.4;
      onda.style.width = onda.style.height = `${tam}px`;
      onda.style.left = `${e.clientX - r.left}px`;
      onda.style.top = `${e.clientY - r.top}px`;
      botao.appendChild(onda);
      gsap.fromTo(
        onda,
        { scale: 0, opacity: 0.6 },
        {
          scale: 1,
          opacity: 0,
          duration: 0.75,
          ease: 'aq-pe',
          onComplete: () => onda.remove(),
        },
      );
    });
  }

  /* -------------------------------------------------------------- nav */

  private ligaNav(): void {
    const caixa = $('.nav__links');
    const pilula = $('.nav__pilula', caixa);
    const linksEl = $$<HTMLAnchorElement>('.nav__link', caixa);
    let atual: HTMLElement | null = null;

    const mover = (el: HTMLElement | null, visivel: boolean): void => {
      if (!el) {
        gsap.to(pilula, { opacity: 0, duration: 0.35, ease: 'aq-sy' });
        return;
      }
      const r = el.getBoundingClientRect();
      const base = caixa.getBoundingClientRect();
      gsap.to(pilula, {
        x: r.left - base.left,
        width: r.width,
        opacity: visivel ? 1 : 0,
        duration: 0.6,
        ease: 'aq-sy',
      });
    };

    linksEl.forEach((link) => {
      this.rt.td.on(link, 'pointerenter', () => mover(link, true));
    });
    this.rt.td.on(caixa, 'pointerleave', () => mover(atual, !!atual));

    linksEl.forEach((l, i) => {
      const sec = document.querySelector(l.getAttribute('href') ?? '');
      if (!sec) return;
      ScrollTrigger.create({
        trigger: sec,
        start: 'top 55%',
        end: 'bottom 55%',
        onToggle: (self) => {
          if (!self.isActive) return;
          linksEl.forEach((x) => x.removeAttribute('aria-current'));
          linksEl[i].setAttribute('aria-current', 'true');
          atual = linksEl[i];
          mover(atual, true);
        },
      });
    });
    this.rt.td.on(window, 'resize', () => mover(atual, !!atual), { passive: true });
  }

  /* --------------------------------------------------------- revelação */

  private ligaRevelacao(): void {
    if (!this.anima) {
      $$('.linha > i').forEach((i) => (i.style.transform = 'none'));
      return;
    }

    $$('[data-titulo]').forEach((el) => {
      if (el.closest('.hero')) return;
      gsap.to(el.querySelectorAll('.linha > i'), {
        y: 0,
        duration: 1.1,
        ease: 'aq-sy',
        stagger: 0.08,
        scrollTrigger: { trigger: el, start: 'top 86%', once: true },
      });
    });

    $$('[data-revela]').forEach((el) => {
      gsap.fromTo(
        el,
        { y: 18, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.9,
          ease: 'aq-sy',
          scrollTrigger: { trigger: el, start: 'top 92%', once: true },
        },
      );
    });

    $$('[data-regua]').forEach((el) => {
      gsap.fromTo(
        el,
        { scaleX: 0 },
        {
          scaleX: 1,
          duration: 1.2,
          ease: 'aq-sy',
          scrollTrigger: { trigger: el, start: 'top 94%', once: true },
        },
      );
    });

    $$('[data-cartao]').forEach((el, i) => {
      gsap.fromTo(
        el,
        { y: 36, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 1,
          ease: 'aq-sy',
          delay: (i % 3) * 0.07,
          scrollTrigger: { trigger: el, start: 'top 90%', once: true },
        },
      );
    });
  }

  /* --------------------------------------------------------- contadores */

  private ligaContadores(): void {
    const formatos: Record<string, (v: number) => string> = {
      milhar: (v) => this.i18n.formatNumber(Math.round(v)),
      decimal: (v) =>
        this.i18n.formatNumber(v / 10, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
      decimal1: (v) =>
        this.i18n.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
      decimal2: (v) =>
        this.i18n.formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    };

    $$('[data-conta]').forEach((el) => {
      const fim = parseFloat(el.getAttribute('data-conta') ?? '0');
      const fmt = formatos[el.getAttribute('data-formato') ?? ''] ?? ((v) => String(Math.round(v)));
      if (!this.anima) {
        el.textContent = fmt(fim);
        return;
      }
      const estado = { v: 0 };
      gsap.to(estado, {
        v: fim,
        duration: 2,
        ease: 'aq-sy',
        scrollTrigger: { trigger: el, start: 'top 88%', once: true },
        onUpdate: () => {
          el.textContent = fmt(estado.v);
        },
      });
    });
  }

  /* ------------------------------------------------------- malha anime */

  private ligaMalha(): void {
    const grade = $('#grade');
    const cols = innerWidth > 900 ? 46 : innerWidth > 560 ? 30 : 18;
    const filas = 7;
    grade.style.setProperty('--cols', String(cols));
    const total = cols * filas;
    for (let i = 0; i < total; i++) grade.appendChild(document.createElement('span'));
    const pontos = Array.from(grade.children) as HTMLElement[];

    if (!this.anima) return;

    anime({
      targets: pontos,
      opacity: [0, 1],
      scale: [0.3, 1],
      delay: anime.stagger(14, { grid: [cols, filas], from: 'center' }),
      duration: 900,
      easing: 'easeOutExpo',
    });

    let ultimo = 0;
    this.rt.td.on<PointerEvent>(
      grade,
      'pointermove',
      (e) => {
        const agora = performance.now();
        if (agora - ultimo < 90) return;
        ultimo = agora;
        const r = grade.getBoundingClientRect();
        const col = clamp(Math.floor(((e.clientX - r.left) / r.width) * cols), 0, cols - 1);
        const fila = clamp(Math.floor(((e.clientY - r.top) / r.height) * filas), 0, filas - 1);
        anime({
          targets: pontos,
          scale: [
            { value: 2.1, duration: 240 },
            { value: 1, duration: 900 },
          ],
          opacity: [
            { value: 1, duration: 240 },
            { value: 0.55, duration: 900 },
          ],
          delay: anime.stagger(42, { grid: [cols, filas], from: fila * cols + col }),
          easing: 'easeOutExpo',
        });
      },
      { passive: true },
    );
  }

  /* ------------------------------------------------------ tags (anime) */

  private ligaTags(): void {
    if (!this.anima) return;
    const tags = $$('#tags .tag');
    tags.forEach((tag, i) => {
      this.rt.td.on(tag, 'pointerenter', () => {
        anime.remove(tags);
        anime({
          targets: tags,
          translateY: [
            { value: -7, duration: 260 },
            { value: 0, duration: 760 },
          ],
          delay: anime.stagger(48, { from: i }),
          easing: 'easeOutExpo',
        });
      });
    });
  }

  /* ------------------------------------------------------ texto acende */

  private ligaAcender(): void {
    if (!this.anima) return;
    gsap.to('#acender span', {
      opacity: 1,
      duration: 0.35,
      stagger: 0.35,
      ease: 'none',
      scrollTrigger: { trigger: '#acender', start: 'top 78%', end: 'bottom 55%', scrub: true },
    });
  }

  /* ---------------------------------------------------- movimento */

  private ligaMovimento(): void {
    const barra = $('#progresso > i');

    if (!this.anima) {
      gsap.set(barra, { scaleX: 1 });
      return;
    }

    gsap.to(barra, {
      scaleX: 1,
      ease: 'none',
      scrollTrigger: { start: 0, end: 'max', scrub: true },
    });

    $$('[data-par]').forEach((el) => {
      const fator = parseFloat(el.getAttribute('data-par') ?? '') || -0.1;
      gsap.fromTo(
        el,
        { yPercent: -fator * 48 },
        {
          yPercent: fator * 48,
          ease: 'none',
          scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true },
        },
      );
    });
  }

  /* -------------------------------------------------------------- fab */

  private ligaFab(): void {
    const checa = (): void => this.fabVisivel.set(scrollY > innerHeight * 0.6);
    this.rt.td.on(window, 'scroll', checa, { passive: true });
    checa();
  }

  /* --------------------------------------------------------- teclado */

  private ligaTeclado(): void {
    const secoes = $$('main > section');
    this.rt.td.on<KeyboardEvent>(window, 'keydown', (e) => {
      const campo = document.activeElement;
      const tag = campo ? campo.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape' && this.aberto()) {
        this.fecha();
        return;
      }
      if (e.key === 'Enter' && !this.aberto()) {
        if (campo && campo !== document.body) return;
        e.preventDefault();
        this.abre(e);
        return;
      }
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const meio = innerHeight / 2;
      let i = secoes.findIndex((s) => {
        const r = s.getBoundingClientRect();
        return r.top <= meio && r.bottom > meio;
      });
      if (i < 0) i = 0;
      const prox = clamp(i + (e.key === 'ArrowRight' ? 1 : -1), 0, secoes.length - 1);
      this.vaiPara(secoes[prox].getBoundingClientRect().top + scrollY);
    });

    this.rt.td.on<PointerEvent>($('#veu'), 'pointerdown', (e) => {
      if (e.target === e.currentTarget) this.fecha();
    });
  }

  /* ------------------------------------------------------------ carga */

  private abertura(): void {
    const linhasHero = $$('.hero [data-titulo] .linha > i');

    if (!this.anima) {
      this.cargaFora.set(true);
      ScrollTrigger.refresh();
      return;
    }

    gsap.set('.nav', { y: -24, opacity: 0 });
    const tl = gsap.timeline();
    const some = (): void => this.cargaFora.set(true);

    this.rt.td.timeout(some, 5000);
    tl.set('.carga__marca > i', { y: '108%' })
      .to('.carga__marca > i', { y: 0, duration: 1, ease: 'aq-sy' }, 0.12)
      .to('.carga__barra > i', { scaleX: 1, duration: 1.5, ease: 'aq-sy' }, 0.12)
      .to('.carga__marca > i', { y: '-110%', duration: 0.7, ease: 'aq-sy' }, 1.6)
      .to('.carga__barra', { opacity: 0, duration: 0.4, ease: 'aq-sy' }, 1.6)
      .to(
        '#carga .faixa',
        { yPercent: -101, duration: 0.95, ease: 'aq-pe', stagger: 0.06, onComplete: some },
        2.1,
      );

    tl.to('.nav', { y: 0, opacity: 1, duration: 1, ease: 'aq-sy' }, 2.35);
    if (linhasHero.length) {
      tl.to(linhasHero, { y: 0, duration: 1.15, ease: 'aq-sy', stagger: 0.085 }, 2.45);
    }

    ScrollTrigger.refresh();
    this.rt.whenLoaded(() => ScrollTrigger.refresh());
  }
}
