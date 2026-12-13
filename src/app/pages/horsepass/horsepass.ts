import { AfterViewInit, Component, OnDestroy, ViewEncapsulation, signal } from '@angular/core';
import anime from 'animejs';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import * as THREE from 'three';
import { $, $$ } from '../../core/dom';
import { PageRuntime } from '../../core/page-runtime';

gsap.registerPlugin(ScrollTrigger);

interface Numero {
  alvo: number;
  rotulo: string;
  texto: string;
}

interface Recurso {
  titulo: string;
  texto: string;
  traco: string[];
  circulo?: [number, number, number];
  retangulo?: [number, number, number, number, number];
}

interface Segmento {
  altura: string;
  atraso: string;
  cheio: boolean;
  ponta: boolean;
}

interface Marco {
  rotulo: string;
  valor: string;
  alvo: number;
  atingido: boolean;
}

interface Hora {
  altura: number;
  agora: boolean;
  titulo: string;
}

interface Linha {
  pos: number;
  ordem: string;
  nome: string;
  valor: string;
  voce: boolean;
}

interface Perfil {
  titulo: string;
  texto: string;
  itens: string[];
}

interface Cena {
  uniforms: Record<string, { value: number }>;
  alfaTeto: number;
  tema: (claro: boolean) => void;
}

const MARCA = '/assets/img/horsepass-mark.png';
const PAGO = 184000;
const META = 250000;
const TOTAL_SEG = 40;

@Component({
  selector: 'page-horsepass',
  templateUrl: './horsepass.html',
  styleUrl: './horsepass.css',
  encapsulation: ViewEncapsulation.None,
})
export class HorsePass implements AfterViewInit, OnDestroy {
  protected readonly url = 'https://horsepass.sylux.com.br';

  protected readonly cargaFora = signal(false);
  protected readonly cargaRotulo = signal('Preparando o evento');
  protected readonly claro = signal(false);
  protected readonly perfil = signal(0);
  protected readonly virado = signal(false);

  protected readonly marqueeDuplo: string[];
  protected readonly segmentos: Segmento[] = [];
  protected readonly horas: Hora[] = [];
  protected readonly qr: number[] = [];

  protected readonly numeros: Numero[] = [
    {
      alvo: 5,
      rotulo: 'Perfis de acesso',
      texto: 'Admin, líder, caixa, vendedor e credenciador, cada rota com o seu papel declarado.',
    },
    {
      alvo: 4,
      rotulo: 'Resultados de validação',
      texto: 'Válido, já utilizado, inválido e não verificado. Nunca uma dúvida na porta.',
    },
    {
      alvo: 3,
      rotulo: 'Plataformas',
      texto: 'Instala como aplicativo em Android, iOS e desktop, sem loja e sem download pesado.',
    },
    {
      alvo: 1,
      rotulo: 'QR por ingresso',
      texto:
        'Assinado, de uso único e auditado. A decisão é sempre do servidor, nunca do aparelho.',
    },
  ];

  protected readonly recursos: Recurso[] = [
    {
      titulo: 'Leitor de QR',
      texto:
        'Câmera traseira, foco contínuo e resposta em sólido. O conteúdo do QR nunca aparece em log.',
      traco: [
        'M3 8V5a2 2 0 012-2h3M21 8V5a2 2 0 00-2-2h-3M3 16v3a2 2 0 002 2h3M21 16v3a2 2 0 01-2 2h-3',
        'M3 12h18',
      ],
    },
    {
      titulo: 'Busca manual',
      texto: 'QR perdido não trava a fila: achou pelo nome ou documento, credenciou e seguiu.',
      traco: ['M20 20l-3.5-3.5'],
      circulo: [11, 11, 7],
    },
    {
      titulo: 'Caixa e vendas',
      texto:
        'Vendedor lança, caixa recebe, líder aprova. Cada pagamento muda o estado do pedido na hora.',
      traco: ['M16 12h3M2.5 10h19'],
      retangulo: [2.5, 6, 19, 13, 3],
    },
    {
      titulo: 'Papel em toda rota',
      texto:
        'Nenhum endpoint autenticado sem perfil declarado. O documento completo nunca sai da API.',
      traco: ['M12 3l7 3v5c0 4.2-2.9 8-7 10-4.1-2-7-5.8-7-10V6l7-3z', 'M9.5 12l1.8 1.8 3.4-3.6'],
    },
    {
      titulo: 'Avisos no celular',
      texto:
        'Instalado na tela inicial, o app avisa venda nova e marco de meta batido sem abrir o painel.',
      traco: ['M18 8a6 6 0 10-12 0c0 7-2.5 8-2.5 8h17S18 15 18 8z', 'M10.3 20a2 2 0 003.4 0'],
    },
    {
      titulo: 'Auditoria',
      texto: 'Importação, aprovação, check-in e estorno viram registro com autor, hora e motivo.',
      traco: ['M5 4h11l4 4v12H5z', 'M9 10h7M9 14h7M9 18h4'],
    },
  ];

  protected readonly marcos: Marco[] = [
    { rotulo: 'Primeiro lote fechado', valor: 'R$ 50 mil', alvo: 50000, atingido: true },
    { rotulo: 'Equipe no azul', valor: 'R$ 120 mil', alvo: 120000, atingido: true },
    { rotulo: 'Meta do dia', valor: 'R$ 180 mil', alvo: 180000, atingido: true },
    { rotulo: 'Meta do evento', valor: 'R$ 250 mil', alvo: 250000, atingido: false },
  ];

  protected readonly ranking: Linha[] = [
    { pos: 1, ordem: '01', nome: 'Marina Alves', valor: 'R$ 48.200', voce: false },
    { pos: 2, ordem: '02', nome: 'Você', valor: 'R$ 41.750', voce: true },
    { pos: 3, ordem: '03', nome: 'Caio Fontes', valor: 'R$ 33.900', voce: false },
    { pos: 4, ordem: '04', nome: 'Rafa Lima', valor: 'R$ 26.400', voce: false },
  ];

  protected readonly garantias = [
    'Uso único, verificado no servidor a cada leitura.',
    'Funciona com QR externo de parceiros, sem reemissão.',
    'Documento mascarado na tela e em qualquer resposta da API.',
  ];

  protected readonly perfis: Perfil[] = [
    {
      titulo: 'Admin',
      texto:
        'Enxerga o evento inteiro: importações, equipe, produtos, ingressos e os registros de auditoria.',
      itens: [
        'Visão geral',
        'Credenciamento',
        'Vendas',
        'Equipe',
        'Produtos',
        'Evento',
        'Importações',
        'Ingressos',
        'Logs',
      ],
    },
    {
      titulo: 'Líder',
      texto:
        'Acompanha o ritmo da equipe, aprova os pagamentos que quitaram saldo e cobra o ranking.',
      itens: ['Visão geral', 'Vendas', 'Ranking', 'Aprovações', 'Clientes', 'Credenciar'],
    },
    {
      titulo: 'Caixa',
      texto:
        'Recebe o pagamento no balcão, confere o saldo do pedido e devolve o comprovante na hora.',
      itens: ['Caixa', 'Clientes', 'Ranking', 'Início'],
    },
    {
      titulo: 'Vendedor',
      texto:
        'Lança a venda, vê a própria comissão e disputa o ranking com a meta da equipe à vista.',
      itens: ['Clientes', 'Vendas', 'Minhas vendas', 'Ranking'],
    },
    {
      titulo: 'Credenciador',
      texto:
        'Fica na porta: lê o QR, resolve pela busca manual quando falta o código e imprime a pulseira.',
      itens: ['Credenciar', 'Clientes', 'Ranking', 'Início'],
    },
  ];

  private readonly rt = new PageRuntime();
  private readonly lento = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly fino = matchMedia('(pointer: fine)').matches;

  private cena: Cena | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private giro = 0;
  private abriu = false;

  constructor() {
    const termos = [
      'Credenciamento',
      'Validação de QR',
      'Busca por documento',
      'Caixa',
      'Ranking da equipe',
      'Meta ao vivo',
      'Auditoria',
      'PWA instalável',
      'Importação de planilha',
    ];
    this.marqueeDuplo = [...termos, ...termos];

    const cheios = Math.floor((PAGO / META) * TOTAL_SEG);
    const marcos = this.marcos.map((m) =>
      Math.min(TOTAL_SEG - 1, Math.round((m.alvo / META) * TOTAL_SEG) - 1),
    );
    for (let i = 0; i < TOTAL_SEG; i += 1) {
      this.segmentos.push({
        altura: marcos.includes(i) ? '34px' : '22px',
        atraso: `${(i * 0.06).toFixed(2)}s`,
        cheio: i < cheios,
        ponta: i === cheios,
      });
    }

    const valores = [6, 11, 19, 32, 48, 66, 92, 118, 97, 74, 51, 28];
    const topo = Math.max(...valores);
    valores.forEach((v, i) => {
      this.horas.push({
        altura: Math.max(8, Math.round((v / topo) * 100)),
        agora: i === 7,
        titulo: `${String(14 + i).padStart(2, '0')}h, ${v} check-ins`,
      });
    });

    this.montaQr();
  }

  ngAfterViewInit(): void {
    document.documentElement.dataset['theme'] = 'dark';
    this.rt.td.onDispose(() => {
      delete document.documentElement.dataset['theme'];
      document.body.style.removeProperty('overflow');
      this.pintaMeta('#070708');
    });

    this.ligaIndicador();
    this.ligaTilt();
    this.ligaMagnetico();
    this.ligaCursor();
    this.cena = this.montaCena();
    this.ligaScroll();
    this.pintaPerfil();

    this.rt.whenLoaded(() => this.abertura());
    this.rt.td.timeout(() => this.abertura(), 3500);
  }

  ngOnDestroy(): void {
    window.clearInterval(this.giro);
    this.rt.destroy();
    this.renderer?.dispose();
    this.renderer = null;
    this.cena = null;
  }

  protected trocaTema(): void {
    const claro = !this.claro();
    this.claro.set(claro);
    document.documentElement.dataset['theme'] = claro ? 'light' : 'dark';
    this.pintaMeta(claro ? '#F0EEE6' : '#08080A');
    if (!this.lento) {
      anime({
        targets: '#icone-tema',
        rotate: [0, 180],
        scale: [0.6, 1],
        duration: 520,
        easing: 'cubicBezier(0.16, 1, 0.3, 1)',
      });
    }
    this.cena?.tema(claro);
  }

  protected trocaPerfil(i: number, e: Event): void {
    this.perfil.set(i);
    this.moveIndicador(e.currentTarget as HTMLElement);
    this.pintaPerfil();
  }

  protected vira(): void {
    this.virado.set(!this.virado());
  }

  protected viraTecla(e: KeyboardEvent): void {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    this.vira();
  }

  protected desce(): void {
    $('#numeros').scrollIntoView({ behavior: this.lento ? 'auto' : 'smooth', block: 'start' });
  }

  private pintaMeta(cor: string): void {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', cor);
  }

  private montaQr(): void {
    const n = 21;
    const fixo = (lin: number, col: number): boolean => {
      const padroes: Array<[number, number]> = [
        [0, 0],
        [0, n - 7],
        [n - 7, 0],
      ];
      return padroes.some(([ol, oc]) => {
        const dl = lin - ol;
        const dc = col - oc;
        if (dl < 0 || dl > 6 || dc < 0 || dc > 6) return false;
        const borda = dl === 0 || dl === 6 || dc === 0 || dc === 6;
        const miolo = dl >= 2 && dl <= 4 && dc >= 2 && dc <= 4;
        return borda || miolo;
      });
    };
    let semente = 20261213;
    const sorteia = (): number => {
      semente = (semente * 1103515245 + 12345) % 2147483648;
      return semente / 2147483648;
    };
    for (let lin = 0; lin < n; lin += 1) {
      for (let col = 0; col < n; col += 1) {
        this.qr.push(fixo(lin, col) ? 1 : sorteia() > 0.52 ? 1 : 0);
      }
    }
  }

  private pintaPerfil(): void {
    if (this.lento) return;
    anime({
      targets: '#painel-perfil > *',
      opacity: [0, 1],
      translateY: [14, 0],
      delay: anime.stagger(45),
      duration: 520,
      easing: 'cubicBezier(0.16, 1, 0.3, 1)',
    });
    anime({
      targets: '#painel-perfil li',
      opacity: [0, 1],
      scale: [0.92, 1],
      delay: anime.stagger(28, { start: 160 }),
      duration: 460,
      easing: 'cubicBezier(0.16, 1, 0.3, 1)',
    });
  }

  private moveIndicador(btn: HTMLElement): void {
    const ind = $('#indicador-perfil');
    ind.style.width = `${btn.offsetWidth}px`;
    if (this.lento) {
      ind.style.transform = `translateX(${btn.offsetLeft}px)`;
      return;
    }
    gsap.to(ind, { x: btn.offsetLeft, duration: 0.55, ease: 'power3.out' });
  }

  private ligaIndicador(): void {
    const botoes = $$<HTMLElement>('#trilho-perfis button');
    this.rt.td.raf(() => this.moveIndicador(botoes[this.perfil()]));
    this.rt.td.on(window, 'resize', () => this.moveIndicador(botoes[this.perfil()]));
  }

  private ligaTilt(): void {
    if (!this.fino || this.lento) return;
    $$('[data-tilt]').forEach((cartao) => {
      const rx = gsap.quickTo(cartao, 'rotationX', { duration: 0.6, ease: 'power3.out' });
      const ry = gsap.quickTo(cartao, 'rotationY', { duration: 0.6, ease: 'power3.out' });
      const z = gsap.quickTo(cartao, 'z', { duration: 0.6, ease: 'power3.out' });
      this.rt.td.on<PointerEvent>(cartao, 'pointermove', (e) => {
        const r = cartao.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        cartao.style.setProperty('--mx', `${px * 100}%`);
        cartao.style.setProperty('--my', `${py * 100}%`);
        rx((0.5 - py) * 9);
        ry((px - 0.5) * 11);
        z(26);
      });
      this.rt.td.on(cartao, 'pointerleave', () => {
        rx(0);
        ry(0);
        z(0);
      });
    });
  }

  private ligaMagnetico(): void {
    if (!this.fino || this.lento) return;
    $$('[data-magnetico]').forEach((btn) => {
      const x = gsap.quickTo(btn, 'x', { duration: 0.5, ease: 'power3.out' });
      const y = gsap.quickTo(btn, 'y', { duration: 0.5, ease: 'power3.out' });
      this.rt.td.on<PointerEvent>(btn, 'pointermove', (e) => {
        const r = btn.getBoundingClientRect();
        x((e.clientX - r.left - r.width / 2) * 0.22);
        y((e.clientY - r.top - r.height / 2) * 0.3);
      });
      this.rt.td.on(btn, 'pointerleave', () => {
        x(0);
        y(0);
      });
    });
  }

  private ligaCursor(): void {
    const cursor = $('#cursor');
    if (!this.fino || this.lento) {
      cursor.style.display = 'none';
      return;
    }
    const x = gsap.quickTo(cursor, 'x', { duration: 0.35, ease: 'power3.out' });
    const y = gsap.quickTo(cursor, 'y', { duration: 0.35, ease: 'power3.out' });
    this.rt.td.on<PointerEvent>(window, 'pointermove', (e) => {
      gsap.to(cursor, { opacity: 1, duration: 0.3, overwrite: 'auto' });
      x(e.clientX - 14);
      y(e.clientY - 14);
    });
    $$('a, button, [data-tilt], .ingresso').forEach((el) => {
      this.rt.td.on(el, 'pointerenter', () =>
        gsap.to(cursor, { scale: 2.1, opacity: 0.55, duration: 0.4, ease: 'power3.out' }),
      );
      this.rt.td.on(el, 'pointerleave', () =>
        gsap.to(cursor, { scale: 1, opacity: 1, duration: 0.4, ease: 'power3.out' }),
      );
    });
  }

  private montaCena(): Cena | null {
    const canvas = $<HTMLCanvasElement>('#cena');
    const renderer = (this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
    }));
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.z = 11;
    const scene = new THREE.Scene();

    const uniforms = {
      uProgresso: { value: 0 },
      uTempo: { value: 0 },
      uDispersa: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uCor: { value: new THREE.Color(0xf0eee6) },
      uTamanho: { value: 2.6 },
      uAlfa: { value: 0 },
    };

    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms,
      vertexShader: `
        attribute vec3 aCaos;
        attribute float aSemente;
        uniform float uProgresso;
        uniform float uTempo;
        uniform float uDispersa;
        uniform vec2 uMouse;
        uniform float uTamanho;
        varying float vFade;
        void main() {
          float t = clamp(uProgresso * 1.35 - aSemente * 0.35, 0.0, 1.0);
          float suave = t * t * (3.0 - 2.0 * t);
          vec3 p = mix(aCaos, position, suave);
          float onda = sin(p.x * 1.4 + uTempo * 0.8 + aSemente * 6.2) * 0.12;
          p.z += onda * suave;
          vec3 fuga = normalize(p + vec3(0.001)) * uDispersa * (2.2 + aSemente * 5.0);
          p += fuga;
          p.x += uMouse.x * (0.5 + aSemente * 0.7);
          p.y += uMouse.y * (0.5 + aSemente * 0.7);
          vFade = suave;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = uTamanho * (9.0 / -mv.z) * (0.7 + aSemente * 0.8);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uCor;
        uniform float uAlfa;
        varying float vFade;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          if (d > 0.5) discard;
          float borda = smoothstep(0.5, 0.18, d);
          gl_FragColor = vec4(uCor, borda * uAlfa * (0.35 + vFade * 0.65));
        }
      `,
    });

    let pontos: THREE.Points | null = null;
    const grupo = new THREE.Group();
    scene.add(grupo);

    let alfaTeto = 0.85;

    const posiciona = (): void => {
      const largo = innerWidth >= 1024;
      grupo.position.x = largo ? 3.4 : 0;
      grupo.position.y = largo ? 0.2 : 1.1;
      grupo.scale.setScalar(largo ? 1 : 0.72);
      alfaTeto = largo ? 0.85 : 0.34;
      saida.alfaTeto = alfaTeto;
    };

    const img = new Image();
    img.onload = (): void => {
      if (this.rt.td.destroyed) return;
      const L = 230;
      const A = Math.round(L / (388 / 512));
      const off = document.createElement('canvas');
      off.width = L;
      off.height = A;
      const ctx = off.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
      ctx.drawImage(img, 0, 0, L, A);
      const dados = ctx.getImageData(0, 0, L, A).data;

      const alvo: number[] = [];
      const caos: number[] = [];
      const sementes: number[] = [];
      const passo = innerWidth < 640 ? 3 : 2;
      const escala = 7.4 / A;

      for (let y = 0; y < A; y += passo) {
        for (let x = 0; x < L; x += passo) {
          const a = dados[(y * L + x) * 4 + 3];
          if (a < 110) continue;
          if (Math.random() > 0.82) continue;
          alvo.push((x - L / 2) * escala, (A / 2 - y) * escala, (Math.random() - 0.5) * 0.22);
          const raio = 7 + Math.random() * 9;
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          caos.push(
            raio * Math.sin(phi) * Math.cos(theta),
            raio * Math.sin(phi) * Math.sin(theta),
            raio * Math.cos(phi) - 4,
          );
          sementes.push(Math.random());
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(alvo, 3));
      geo.setAttribute('aCaos', new THREE.Float32BufferAttribute(caos, 3));
      geo.setAttribute('aSemente', new THREE.Float32BufferAttribute(sementes, 1));
      pontos = new THREE.Points(geo, material);
      grupo.add(pontos);
      this.rt.td.onDispose(() => geo.dispose());
      posiciona();
    };
    img.src = MARCA;

    const geoAnel = new THREE.BufferGeometry();
    const pos: number[] = [];
    const caosAnel: number[] = [];
    const sem: number[] = [];
    for (let i = 0; i < 900; i += 1) {
      const r = 5.6 + Math.random() * 3.4;
      const a = Math.random() * Math.PI * 2;
      pos.push(Math.cos(a) * r, Math.sin(a) * r * 0.42, (Math.random() - 0.5) * 3);
      caosAnel.push(Math.cos(a) * r * 2.4, Math.sin(a) * r * 1.6, (Math.random() - 0.5) * 8);
      sem.push(Math.random());
    }
    geoAnel.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geoAnel.setAttribute('aCaos', new THREE.Float32BufferAttribute(caosAnel, 3));
    geoAnel.setAttribute('aSemente', new THREE.Float32BufferAttribute(sem, 1));
    const anel = new THREE.Points(geoAnel, material);
    grupo.add(anel);

    const saida: Cena = {
      uniforms: uniforms as unknown as Record<string, { value: number }>,
      alfaTeto,
      tema: (claro: boolean) => uniforms.uCor.value.set(claro ? 0x08080a : 0xf0eee6),
    };

    posiciona();

    const alvoMouse = { x: 0, y: 0 };
    if (this.fino) {
      this.rt.td.on<PointerEvent>(window, 'pointermove', (e) => {
        alvoMouse.x = (e.clientX / innerWidth - 0.5) * 0.9;
        alvoMouse.y = -(e.clientY / innerHeight - 0.5) * 0.9;
      });
    }

    const dimensiona = (): void => {
      const r = canvas.getBoundingClientRect();
      const w = Math.max(1, r.width);
      const h = Math.max(1, r.height);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    dimensiona();
    this.rt.td.on(window, 'resize', () => {
      dimensiona();
      posiciona();
    });

    const relogio = new THREE.Clock();
    const quadro = (): void => {
      const t = relogio.getElapsedTime();
      uniforms.uTempo.value = t;
      uniforms.uMouse.value.x += (alvoMouse.x - uniforms.uMouse.value.x) * 0.045;
      uniforms.uMouse.value.y += (alvoMouse.y - uniforms.uMouse.value.y) * 0.045;
      if (pontos) pontos.rotation.y = Math.sin(t * 0.18) * 0.16 + uniforms.uMouse.value.x * 0.22;
      anel.rotation.z = t * 0.035;
      anel.rotation.x = 0.4 + Math.sin(t * 0.12) * 0.08;
      renderer.render(scene, camera);
      this.rt.td.raf(quadro);
    };
    quadro();

    this.rt.td.onDispose(() => {
      geoAnel.dispose();
      material.dispose();
    });

    return saida;
  }

  private abertura(): void {
    if (this.abriu) return;
    this.abriu = true;

    const etapas = ['Preparando o evento', 'Conferindo credenciais', 'Abrindo o portão'];
    let i = 0;
    this.giro = this.rt.td.interval(() => {
      i = (i + 1) % etapas.length;
      this.cargaRotulo.set(etapas[i]);
    }, 620);

    const fim = (): void => {
      window.clearInterval(this.giro);
      document.body.style.removeProperty('overflow');
      ScrollTrigger.refresh();
    };

    if (this.lento) {
      this.cargaFora.set(true);
      $$('[data-linha]').forEach((l) => (l.style.transform = 'none'));
      ['#hero-pilula', '#hero-lead', '#hero-acoes', '#hero-rodape'].forEach((id) => {
        $(id).style.opacity = '1';
      });
      if (this.cena) {
        this.cena.uniforms['uProgresso'].value = 1;
        this.cena.uniforms['uAlfa'].value = this.cena.alfaTeto;
      }
      fim();
      return;
    }

    document.body.style.overflow = 'hidden';

    gsap
      .timeline()
      .to('#carga-barra', { scaleX: 1, duration: 1.5, ease: 'power2.inOut' })
      .to('#carga > div', { opacity: 0, y: -12, duration: 0.45, ease: 'power3.in' }, '+=0.1')
      .to(
        '#carga',
        {
          clipPath: 'inset(0% 0% 100% 0%)',
          duration: 1,
          ease: 'expo.inOut',
          onComplete: () => this.cargaFora.set(true),
        },
        '-=0.1',
      )
      .add(() => {
        if (!this.cena) return;
        gsap.to(this.cena.uniforms['uAlfa'], {
          value: this.cena.alfaTeto,
          duration: 1.4,
          ease: 'power2.out',
        });
        gsap.to(this.cena.uniforms['uProgresso'], {
          value: 1,
          duration: 2.6,
          ease: 'power3.inOut',
        });
      }, '-=0.7')
      .fromTo(
        '[data-linha]',
        { yPercent: 106 },
        { yPercent: 0, duration: 1.05, ease: 'power4.out', stagger: 0.09 },
        '-=0.55',
      )
      .to('#hero-pilula', { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }, '-=0.85')
      .fromTo(
        '#hero-lead',
        { y: 16 },
        { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' },
        '-=0.6',
      )
      .fromTo(
        '#hero-acoes',
        { y: 16 },
        { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' },
        '-=0.5',
      )
      .fromTo(
        '#hero-rodape',
        { y: 10 },
        { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' },
        '-=0.45',
      )
      .fromTo(
        '#nav > div',
        { y: -24, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.8, ease: 'power3.out', onComplete: fim },
        '-=0.7',
      );
  }

  private ligaScroll(): void {
    gsap.to('#progresso', {
      scaleX: 1,
      ease: 'none',
      scrollTrigger: { trigger: document.body, start: 'top top', end: 'bottom bottom', scrub: 0.3 },
    });

    if (this.cena) {
      gsap.to(this.cena.uniforms['uDispersa'], {
        value: 1.1,
        ease: 'none',
        scrollTrigger: { trigger: '#inicio', start: 'top top', end: 'bottom top', scrub: 0.6 },
      });
      gsap.to(this.cena.uniforms['uAlfa'], {
        value: 0,
        ease: 'none',
        scrollTrigger: { trigger: '#inicio', start: 'center top', end: 'bottom top', scrub: 0.6 },
      });
    }

    gsap.to('#nav', {
      paddingBlock: '0.375rem',
      ease: 'none',
      scrollTrigger: { trigger: '#inicio', start: 'top+=80 top', end: 'top+=240 top', scrub: true },
    });

    if (!this.lento) {
      const largura = (): number => $('#fluxo-trilho').scrollWidth - innerWidth + 48;
      if (innerWidth >= 880) {
        gsap.to('#fluxo-trilho', {
          x: () => -largura(),
          ease: 'none',
          scrollTrigger: {
            trigger: '#fluxo-palco',
            start: 'top top',
            end: () => `+=${largura() + innerHeight * 0.6}`,
            pin: true,
            scrub: 0.7,
            invalidateOnRefresh: true,
            anticipatePin: 1,
          },
        });
      } else {
        const area = $('#fluxo-trilho-area');
        area.style.overflowX = 'auto';
        area.style.scrollSnapType = 'x mandatory';
        $$('[data-etapa]').forEach((e) => (e.style.scrollSnapAlign = 'start'));
      }
    }

    $$('[data-etapa]').forEach((el) => {
      gsap.from(el, {
        opacity: 0,
        y: 30,
        duration: 0.8,
        ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 92%' },
      });
    });

    $$('.reveal').forEach((el) => {
      gsap.to(el, {
        opacity: 1,
        y: 0,
        duration: 0.9,
        ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 88%' },
      });
    });

    gsap.to('#marquee', { xPercent: -50, duration: 38, ease: 'none', repeat: -1 });

    $$('[data-contador]').forEach((el) => {
      const alvo = Number(el.dataset['alvo']);
      const escala = Number(el.dataset['escala'] ?? 1);
      ScrollTrigger.create({
        trigger: el,
        start: 'top 90%',
        once: true,
        onEnter: () => {
          const estado = { v: 0 };
          anime({
            targets: estado,
            v: alvo,
            duration: 1700,
            easing: 'cubicBezier(0.16, 1, 0.3, 1)',
            update: () => {
              el.textContent = Math.round(estado.v * escala).toLocaleString('pt-BR');
            },
          });
        },
      });
    });

    const segs = $$<HTMLElement>('#energia .segmento');
    segs.forEach((s) => {
      s.style.opacity = '0';
      s.style.transform = 'scaleY(0.2)';
    });
    ScrollTrigger.create({
      trigger: '#energia',
      start: 'top 85%',
      once: true,
      onEnter: () => {
        anime({
          targets: segs,
          opacity: [0, 1],
          scaleY: [0.2, 1],
          delay: anime.stagger(32),
          duration: 620,
          easing: 'cubicBezier(0.16, 1, 0.3, 1)',
          complete: () => {
            segs.forEach((s) => {
              s.style.removeProperty('transform');
              if (s.dataset['alvoCheio']) s.dataset['cheio'] = '1';
              if (s.dataset['alvoPonta']) s.dataset['ponta'] = '1';
            });
          },
        });
      },
    });

    ScrollTrigger.create({
      trigger: '#horas',
      start: 'top 85%',
      once: true,
      onEnter: () => {
        anime({
          targets: '#horas .barra-hora',
          height: (el: HTMLElement) => `${el.dataset['altura']}%`,
          delay: anime.stagger(55),
          duration: 900,
          easing: 'cubicBezier(0.16, 1, 0.3, 1)',
        });
        anime({
          targets: '#ranking li',
          opacity: [0, 1],
          translateX: [-14, 0],
          delay: anime.stagger(70, { start: 320 }),
          duration: 620,
          easing: 'cubicBezier(0.16, 1, 0.3, 1)',
        });
      },
    });

    ScrollTrigger.create({
      trigger: '#grade-recursos',
      start: 'top 82%',
      once: true,
      onEnter: () => {
        $$<SVGGeometryElement>('[data-traco] path, [data-traco] circle, [data-traco] rect').forEach(
          (f) => {
            const tamanho = f.getTotalLength ? f.getTotalLength() : 0;
            if (!tamanho) return;
            f.style.strokeDasharray = String(tamanho);
            f.style.strokeDashoffset = String(tamanho);
          },
        );
        anime({
          targets: '[data-traco] path, [data-traco] circle, [data-traco] rect',
          strokeDashoffset: [anime.setDashoffset, 0],
          delay: anime.stagger(40),
          duration: 900,
          easing: 'cubicBezier(0.16, 1, 0.3, 1)',
        });
      },
    });

    ScrollTrigger.create({
      trigger: '#qr',
      start: 'top 85%',
      once: true,
      onEnter: () => {
        anime({
          targets: '#qr i',
          opacity: [0, 1],
          scale: [0.3, 1],
          delay: anime.stagger(3, { grid: [21, 21], from: 'center' }),
          duration: 480,
          easing: 'cubicBezier(0.16, 1, 0.3, 1)',
        });
      },
    });
  }
}
