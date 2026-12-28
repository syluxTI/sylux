import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { gsap } from 'gsap';
import { Teardown } from '../../../../../core/teardown';
import { killMotion, prefersReducedMotion } from '../../../../core';
import {
  HubButton,
  HubDateTimePipe,
  HubNumberPipe,
  HubRelativePipe,
  HubState,
  HubToggle,
} from '../../../../shared';
import { LoopgateAvatar } from '../../components/lg-avatar';
import { accountTone, formatSeconds, placeLabel, safeHttpUrl } from '../../loopgate.format';
import {
  LOOPGATE_ACCOUNT_STATE_LABELS,
  LOOPGATE_REFERRAL_STATUS_LABELS,
  LoopgateMapEdge,
  LoopgateMapNode,
  LoopgateMapSocial,
  LoopgateReferralStatus,
  platformLabel,
  userTitle,
} from '../../loopgate.model';
import { LoopgateService } from '../../loopgate.service';
import { loadWorldGeometry } from './map-geo';
import { MapItem, MapRenderer, MapSettings } from './map-renderer';

interface Peer {
  readonly node: LoopgateMapNode;
  readonly status: LoopgateReferralStatus;
}

const CARD_GAP = 20;
const EDGE = 12;
const KEY_PAN = 80;

@Component({
  selector: 'hub-loopgate-mapa',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HubButton,
    HubState,
    HubToggle,
    HubNumberPipe,
    HubDateTimePipe,
    HubRelativePipe,
    LoopgateAvatar,
  ],
  styleUrl: './mapa.scss',
  template: `
    <section class="mapa" #stage [attr.data-full]="fullscreen() ? '' : null">
      <canvas
        #canvas
        class="mapa__canvas"
        tabindex="0"
        role="img"
        [attr.aria-label]="summary()"
        (keydown)="onCanvasKey($event)"
      ></canvas>
      <div class="mapa__vignette" aria-hidden="true"></div>

      <header class="mapa__head" data-enter>
        <p class="mapa__eyebrow">Loopgate · Mapa</p>
        <h2 class="mapa__title">Onde cada pessoa está</h2>
        <p class="mapa__stats">
          <span><b>{{ locatedCount() | hubNumber }}</b> no mapa</span>
          <span><b>{{ unlocatedCount() | hubNumber }}</b> sem localização</span>
          <span><b>{{ edgeCount() | hubNumber }}</b> ligações</span>
        </p>
      </header>

      <p class="mapa__hud" aria-hidden="true" #hud></p>

      <div class="mapa__zoom" role="group" aria-label="Controles do mapa" data-enter>
        <button type="button" aria-label="Aproximar" (click)="zoom(1.8)">+</button>
        <button type="button" aria-label="Afastar" (click)="zoom(1 / 1.8)">−</button>
        <button type="button" aria-label="Recentralizar" (click)="recenter()">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="3.2" />
            <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
          </svg>
        </button>
        <button
          type="button"
          [attr.aria-label]="fullscreen() ? 'Sair da tela cheia' : 'Tela cheia'"
          [attr.aria-pressed]="fullscreen()"
          (click)="toggleFullscreen()"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </svg>
        </button>
      </div>

      <aside class="mapa__panel" [attr.data-open]="panelOpen() ? '' : null" data-enter>
        <button
          type="button"
          class="mapa__panelHead"
          [attr.aria-expanded]="panelOpen()"
          aria-controls="mapa-config"
          (click)="panelOpen.set(!panelOpen())"
        >
          <span>Configurações</span>
          <span class="mapa__chev" aria-hidden="true"></span>
        </button>

        @if (panelOpen()) {
          <div class="mapa__panelBody" id="mapa-config">
            <hub-toggle label="Mostrar ligações" [(checked)]="showConnections" />
            <hub-toggle label="Mostrar nomes" [(checked)]="showLabels" />
            <hub-toggle label="Contas desativadas" [(checked)]="showInactive" />
            <hub-toggle label="Animar estrelas" [(checked)]="animate" />

            <ul class="mapa__legend" aria-label="Legenda">
              <li><i data-star="active"></i>Conta ativa</li>
              <li><i data-star="suspended"></i>Desativada</li>
              <li><i data-star="deleted"></i>Excluída</li>
              @if (showConnections()) {
                <li><i data-edge="CONVERTED"></i>Convite que assinou</li>
                <li><i data-edge="JOINED"></i>Entrou pelo convite</li>
                <li><i data-edge="VISITED"></i>Só visitou</li>
              }
            </ul>

            @if (unlocatedCount() > 0) {
              <p class="mapa__note">
                {{ unlocatedCount() | hubNumber }} contas ainda sem localização registrada não aparecem
                no mapa.
              </p>
            }
            @if (geometryError(); as message) {
              <p class="mapa__note" data-warn>{{ message }}</p>
            }

            <div class="mapa__panelActions">
              <button hub-button variant="line" size="sm" type="button" (click)="recenter()">
                Recentralizar
              </button>
              <button hub-button variant="ghost" size="sm" type="button" (click)="resource.reload()">
                Recarregar
              </button>
            </div>
          </div>
        }
      </aside>

      <div class="mapa__pin" #pin aria-hidden="true">
        @if (hovered(); as item) {
          <div class="mapa__pinBody" #pinBody>
            <span class="mapa__pinHead">
              @if (item.nodes.length === 1) {
                <lg-avatar size="md" [url]="item.nodes[0].avatarUrl" [label]="title(item.nodes[0])" />
              } @else {
                <span class="mapa__pinCount">{{ item.nodes.length | hubNumber }}</span>
              }
            </span>
            <span class="mapa__pinLabel">
              {{ item.nodes.length === 1 ? title(item.nodes[0]) : item.nodes.length + ' pessoas · clique para aproximar' }}
            </span>
          </div>
        }
      </div>

      <div class="mapa__cardAnchor" #cardAnchor>
        @if (selected(); as node) {
          <article
            class="mapa__card"
            #card
            role="dialog"
            aria-modal="false"
            aria-labelledby="mapa-card-title"
            tabindex="-1"
            (keydown.escape)="close(true)"
          >
            <header class="mapa__cardHead">
              <lg-avatar size="md" [url]="node.avatarUrl" [label]="title(node)" />
              <div class="mapa__cardWho">
                <h3 id="mapa-card-title">{{ title(node) }}</h3>
                <p class="mapa__cardMail">{{ node.email }}</p>
              </div>
              <button type="button" class="mapa__close" aria-label="Fechar" (click)="close(true)">×</button>
            </header>

            <p class="mapa__cardTags">
              <span class="mapa__badge" [attr.data-tone]="tone(node)">{{ stateLabel(node) }}</span>
              @if (node.username; as username) {
                <span class="mapa__mono">{{ '@' + username }}</span>
              }
            </p>

            <dl class="mapa__facts">
              <div>
                <dt>Local</dt>
                <dd>{{ place(node) }}</dd>
              </div>
              <div>
                <dt>Conta criada</dt>
                <dd>{{ node.createdAt | hubDateTime }}</dd>
              </div>
              <div>
                <dt>Último acesso</dt>
                <dd>{{ node.lastSeenAt | hubRelative }}</dd>
              </div>
              <div>
                <dt>Tempo na plataforma</dt>
                <dd>{{ seconds(node.totalSeconds) }}</dd>
              </div>
            </dl>

            <div class="mapa__section">
              <p class="mapa__sectionTitle">Redes sociais</p>
              @if (node.socials.length > 0) {
                <ul class="mapa__socials">
                  @for (social of node.socials; track social.platform + social.url) {
                    <li>
                      @if (href(social); as link) {
                        <a [href]="link" target="_blank" rel="noopener noreferrer">
                          <span class="mapa__platform">{{ platform(social) }}</span>
                          <span class="mapa__handle">{{ social.handle ?? hostOf(link) }}</span>
                        </a>
                      } @else {
                        <span class="mapa__socialOff">
                          <span class="mapa__platform">{{ platform(social) }}</span>
                          <span class="mapa__handle">{{ social.handle ?? social.url }}</span>
                        </span>
                      }
                    </li>
                  }
                </ul>
              } @else {
                <p class="mapa__empty">Nenhuma rede cadastrada.</p>
              }
            </div>

            @if (invitedBy(); as peer) {
              <div class="mapa__section">
                <p class="mapa__sectionTitle">Entrou por convite de</p>
                <button type="button" class="mapa__peer" (click)="select(peer.node.userId)">
                  <lg-avatar [url]="peer.node.avatarUrl" [label]="title(peer.node)" />
                  <span>{{ title(peer.node) }}</span>
                  <small>{{ referralLabel(peer.status) }}</small>
                </button>
              </div>
            }

            @if (invited().length > 0) {
              <div class="mapa__section">
                <p class="mapa__sectionTitle">Convidou ({{ invited().length | hubNumber }})</p>
                <ul class="mapa__peers">
                  @for (peer of invited(); track peer.node.userId) {
                    <li>
                      <button type="button" class="mapa__peer" (click)="select(peer.node.userId)">
                        <lg-avatar [url]="peer.node.avatarUrl" [label]="title(peer.node)" />
                        <span>{{ title(peer.node) }}</span>
                        <small>{{ referralLabel(peer.status) }}</small>
                      </button>
                    </li>
                  }
                </ul>
              </div>
            }

            <footer class="mapa__cardFoot">
              <a hub-button variant="solid" size="sm" [routerLink]="['..', 'usuarios', node.userId]">
                Abrir painel completo
              </a>
            </footer>
          </article>
        }
      </div>

      @if (resource.state() === 'loading' && resource.data() === null) {
        <p class="mapa__status" role="status">Carregando usuários…</p>
      } @else if (resource.state() === 'error' || resource.state() === 'unconfigured') {
        <div class="mapa__fail">
          <hub-state
            [state]="resource.state()"
            [error]="resource.error()"
            label="Mapa de usuários"
            (retry)="resource.reload()"
          />
        </div>
      } @else if (resource.state() === 'ready' && locatedCount() === 0) {
        <p class="mapa__status" role="status">
          Nenhuma conta com localização registrada ainda. As estrelas aparecem conforme as pessoas
          acessam o aplicativo.
        </p>
      }

      <nav class="sr" aria-label="Usuários no mapa">
        <ul>
          @for (node of keyboardNodes(); track node.userId) {
            <li>
              <button type="button" (focus)="peek(node.userId)" (click)="select(node.userId)">
                {{ title(node) }} — {{ place(node) }}
              </button>
            </li>
          }
        </ul>
      </nav>
    </section>
  `,
})
export class LoopgateMapa implements AfterViewInit, OnDestroy {
  private readonly service = inject(LoopgateService);
  private readonly zone = inject(NgZone);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();
  private readonly abort = new AbortController();

  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly hud = viewChild.required<ElementRef<HTMLElement>>('hud');
  private readonly pin = viewChild.required<ElementRef<HTMLElement>>('pin');
  private readonly cardAnchor = viewChild.required<ElementRef<HTMLElement>>('cardAnchor');
  private readonly pinBody = viewChild<ElementRef<HTMLElement>>('pinBody');
  private readonly card = viewChild<ElementRef<HTMLElement>>('card');

  private renderer: MapRenderer | null = null;
  private hudText = '';
  private animatedCardFor: string | null = null;

  protected readonly resource = this.service.mapResource();

  protected readonly showConnections = signal(true);
  protected readonly showLabels = signal(false);
  protected readonly showInactive = signal(true);
  protected readonly animate = signal(true);
  protected readonly panelOpen = signal(typeof window === 'undefined' || window.innerWidth > 640);
  protected readonly fullscreen = signal(false);
  protected readonly geometryError = signal<string | null>(null);

  protected readonly hovered = signal<MapItem | null>(null);
  protected readonly selectedId = signal<string | null>(null);

  private readonly nodes = computed(() => this.resource.data()?.nodes ?? []);
  private readonly edges = computed(() => this.resource.data()?.edges ?? []);
  private readonly nodeIndex = computed(
    () => new Map(this.nodes().map((node) => [node.userId, node])),
  );

  private readonly located = computed(() =>
    this.nodes().filter((node) => node.latitude !== null && node.longitude !== null),
  );

  protected readonly locatedCount = computed(() => this.located().length);
  protected readonly unlocatedCount = computed(() => this.nodes().length - this.located().length);
  protected readonly edgeCount = computed(() => this.edges().length);

  protected readonly keyboardNodes = computed(() =>
    this.located().filter((node) => this.showInactive() || node.state === 'active'),
  );

  protected readonly selected = computed(() => {
    const id = this.selectedId();
    return id === null ? null : (this.nodeIndex().get(id) ?? null);
  });

  protected readonly invitedBy = computed<Peer | null>(() => {
    const id = this.selectedId();
    if (id === null) return null;
    const edge = this.edges().find((entry) => entry.guestId === id);
    return edge === undefined ? null : this.peer(edge.hostId, edge);
  });

  protected readonly invited = computed<readonly Peer[]>(() => {
    const id = this.selectedId();
    if (id === null) return [];
    const peers: Peer[] = [];
    for (const edge of this.edges()) {
      if (edge.hostId !== id) continue;
      const peer = this.peer(edge.guestId, edge);
      if (peer !== null) peers.push(peer);
    }
    return peers;
  });

  protected readonly summary = computed(
    () =>
      `Mapa-múndi com ${this.locatedCount()} usuários localizados e ${this.edgeCount()} ligações por convite. Use as setas para mover, mais e menos para aproximar, e a lista a seguir para escolher uma pessoa.`,
  );

  constructor() {
    effect(() => {
      const nodes = this.nodes();
      const edges = this.edges();
      this.renderer?.setData(nodes, edges);
    });

    effect(() => {
      const settings: MapSettings = {
        connections: this.showConnections(),
        labels: this.showLabels(),
        inactive: this.showInactive(),
        animate: this.animate(),
      };
      this.renderer?.setSettings(settings);
      if (!settings.inactive) {
        const node = untracked(this.selected);
        if (node !== null && node.state !== 'active') untracked(() => this.close(false));
        untracked(() => this.hovered.set(null));
        this.renderer?.setHover(null);
      }
    });

    effect(() => {
      const id = this.selectedId();
      this.renderer?.setSelected(id);
    });

    effect(() => {
      const body = this.pinBody()?.nativeElement;
      if (body === undefined) return;
      this.hovered();
      if (prefersReducedMotion()) return;
      gsap.fromTo(
        body,
        { opacity: 0, y: 10, scale: 0.7 },
        { opacity: 1, y: 0, scale: 1, duration: 0.34, ease: 'back.out(2)', overwrite: 'auto' },
      );
    });

    effect(() => {
      const card = this.card()?.nativeElement;
      const id = this.selectedId();
      if (card === undefined || id === null) {
        if (id === null) this.animatedCardFor = null;
        return;
      }
      if (this.animatedCardFor === id) return;
      this.animatedCardFor = id;
      this.placeOverlays();
      card.focus({ preventScroll: true });
      if (prefersReducedMotion()) return;
      gsap.fromTo(
        card,
        { opacity: 0, y: 12, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.42, ease: 'power3.out', overwrite: 'auto' },
      );
    });
  }

  ngAfterViewInit(): void {
    const canvas = this.canvas().nativeElement;
    const stage = this.stage().nativeElement;

    this.zone.runOutsideAngular(() => {
      let renderer: MapRenderer;
      try {
        renderer = new MapRenderer(canvas, {
          frame: () => this.placeOverlays(),
          hover: (item) => this.zone.run(() => this.hovered.set(item)),
          pick: (item) => this.zone.run(() => this.onPick(item)),
        });
      } catch {
        this.zone.run(() => this.geometryError.set('Este navegador não oferece canvas 2D.'));
        return;
      }
      this.renderer = renderer;

      renderer.setReducedMotion(prefersReducedMotion());
      renderer.setSettings({
        connections: this.showConnections(),
        labels: this.showLabels(),
        inactive: this.showInactive(),
        animate: this.animate(),
      });
      renderer.resize(stage.clientWidth, stage.clientHeight);
      renderer.setData(this.nodes(), this.edges());
      renderer.start();

      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(() => {
          renderer.resize(stage.clientWidth, stage.clientHeight);
        });
        observer.observe(stage);
        this.teardown.onDispose(() => observer.disconnect());
      } else {
        this.teardown.on(window, 'resize', () =>
          renderer.resize(stage.clientWidth, stage.clientHeight),
        );
      }

      this.teardown.on(document, 'visibilitychange', () => {
        if (document.hidden) renderer.stop();
        else renderer.start();
      });

      if (typeof window.matchMedia === 'function') {
        const query = window.matchMedia('(prefers-reduced-motion: reduce)');
        this.teardown.on(query, 'change', () => renderer.setReducedMotion(query.matches));
      }

      this.teardown.on(document, 'fullscreenchange', () => {
        this.zone.run(() => this.fullscreen.set(document.fullscreenElement === stage));
      });

      this.teardown.on<KeyboardEvent>(document, 'keydown', (event) => {
        if (event.key !== 'Escape' || this.selectedId() === null) return;
        this.zone.run(() => this.close(true));
      });

      loadWorldGeometry(this.abort.signal).then(
        (geometry) => {
          if (!this.teardown.destroyed) renderer.setGeometry(geometry);
        },
        (cause: unknown) => {
          if (this.teardown.destroyed) return;
          const message =
            cause instanceof Error && cause.name !== 'AbortError'
              ? 'O contorno dos países não pôde ser carregado; as estrelas continuam nas posições corretas.'
              : null;
          if (message !== null) this.zone.run(() => this.geometryError.set(message));
        },
      );

      if (!prefersReducedMotion()) {
        const chrome = Array.from(stage.querySelectorAll<HTMLElement>('[data-enter]'));
        gsap.fromTo(
          chrome,
          { opacity: 0, y: 14 },
          { opacity: 1, y: 0, duration: 0.8, stagger: 0.09, delay: 0.25, ease: 'power3.out' },
        );
      }
    });
  }

  ngOnDestroy(): void {
    this.abort.abort();
    this.teardown.dispose();
    this.renderer?.destroy();
    this.renderer = null;
    killMotion(this.host.nativeElement);
  }

  protected title(node: LoopgateMapNode): string {
    return userTitle(node);
  }

  protected tone(node: LoopgateMapNode): string {
    return accountTone(node.state);
  }

  protected stateLabel(node: LoopgateMapNode): string {
    return LOOPGATE_ACCOUNT_STATE_LABELS[node.state] ?? node.state;
  }

  protected place(node: LoopgateMapNode): string {
    return placeLabel(node);
  }

  protected seconds(value: number): string {
    return formatSeconds(value);
  }

  protected platform(social: LoopgateMapSocial): string {
    return platformLabel(social.platform);
  }

  protected href(social: LoopgateMapSocial): string | null {
    return safeHttpUrl(social.url);
  }

  protected hostOf(link: string): string {
    try {
      return new URL(link).hostname.replace(/^www\./, '');
    } catch {
      return link;
    }
  }

  protected referralLabel(status: LoopgateReferralStatus): string {
    return LOOPGATE_REFERRAL_STATUS_LABELS[status] ?? status;
  }

  protected zoom(factor: number): void {
    this.renderer?.zoomBy(factor);
  }

  protected recenter(): void {
    this.renderer?.fitDefault(true);
  }

  protected toggleFullscreen(): void {
    const stage = this.stage().nativeElement;
    if (document.fullscreenElement === stage) {
      void document.exitFullscreen().catch(() => undefined);
      return;
    }
    if (typeof stage.requestFullscreen === 'function') {
      void stage.requestFullscreen().catch(() => undefined);
    }
  }

  protected onCanvasKey(event: KeyboardEvent): void {
    const renderer = this.renderer;
    if (renderer === null) return;
    switch (event.key) {
      case '+':
      case '=':
        renderer.zoomBy(1.6);
        break;
      case '-':
      case '_':
        renderer.zoomBy(1 / 1.6);
        break;
      case '0':
        renderer.fitDefault(true);
        break;
      case 'ArrowLeft':
        renderer.panBy(-KEY_PAN, 0);
        break;
      case 'ArrowRight':
        renderer.panBy(KEY_PAN, 0);
        break;
      case 'ArrowUp':
        renderer.panBy(0, -KEY_PAN);
        break;
      case 'ArrowDown':
        renderer.panBy(0, KEY_PAN);
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  protected peek(userId: string): void {
    const renderer = this.renderer;
    if (renderer === null) return;
    renderer.focusNode(userId);
    const node = this.nodeIndex().get(userId);
    if (node === undefined) return;
    renderer.setHover(`u:${userId}`);
    this.hovered.set({ key: `u:${userId}`, x: 0, y: 0, nodes: [node] });
  }

  protected select(userId: string): void {
    const node = this.nodeIndex().get(userId);
    if (node === undefined) return;
    if (node.state !== 'active' && !this.showInactive()) this.showInactive.set(true);
    this.hovered.set(null);
    this.renderer?.setHover(null);
    this.selectedId.set(userId);
    if (node.latitude !== null && node.longitude !== null) this.renderer?.revealNode(userId);
  }

  protected close(refocus: boolean): void {
    if (this.selectedId() === null) return;
    this.selectedId.set(null);
    if (refocus) this.canvas().nativeElement.focus({ preventScroll: true });
  }

  private onPick(item: MapItem | null): void {
    if (item === null || item.nodes.length !== 1) {
      this.close(false);
      return;
    }
    this.hovered.set(null);
    this.renderer?.setHover(null);
    this.selectedId.set(item.nodes[0].userId);
  }

  private peer(userId: string, edge: LoopgateMapEdge): Peer | null {
    const node = this.nodeIndex().get(userId);
    return node === undefined ? null : { node, status: edge.status };
  }

  private placeOverlays(): void {
    const renderer = this.renderer;
    if (renderer === null) return;
    const stage = this.stage().nativeElement;
    const width = stage.clientWidth;
    const height = stage.clientHeight;

    const view = renderer.view();
    const text = `LAT ${view.latitude.toFixed(2)}  LON ${view.longitude.toFixed(2)}  Z ${view.zoom.toFixed(1)}`;
    if (text !== this.hudText) {
      this.hudText = text;
      this.hud().nativeElement.textContent = text;
    }

    const pin = this.pin().nativeElement;
    const hovered = this.hovered();
    const hoverPoint = hovered === null ? null : this.pointOf(renderer, hovered);
    if (hoverPoint === null) {
      pin.style.visibility = 'hidden';
    } else {
      pin.style.visibility = 'visible';
      pin.style.transform = `translate3d(${hoverPoint.x.toFixed(1)}px, ${hoverPoint.y.toFixed(1)}px, 0)`;
    }

    const anchor = this.cardAnchor().nativeElement;
    const card = this.card()?.nativeElement;
    const id = this.selectedId();
    if (card === undefined || id === null) return;
    const point = renderer.screenOf(id);
    const cardWidth = card.offsetWidth;
    const cardHeight = card.offsetHeight;
    let x: number;
    let y: number;
    if (point === null) {
      x = width - cardWidth - EDGE;
      y = EDGE + 96;
    } else {
      x = point.x + CARD_GAP;
      if (x + cardWidth > width - EDGE) x = point.x - CARD_GAP - cardWidth;
      y = point.y - cardHeight / 2;
    }
    x = Math.max(EDGE, Math.min(x, width - cardWidth - EDGE));
    y = Math.max(EDGE, Math.min(y, height - cardHeight - EDGE));
    anchor.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  }

  private pointOf(renderer: MapRenderer, item: MapItem): { x: number; y: number } | null {
    if (item.nodes.length === 1) {
      const point = renderer.screenOf(item.nodes[0].userId);
      return point === null || !point.visible ? null : point;
    }
    return renderer.screenOfItem(item.key);
  }
}
