import { FocusKeyManager, LiveAnnouncer } from '@angular/cdk/a11y';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnDestroy,
  computed,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { gsap } from 'gsap';
import { Teardown } from '../../core/teardown';
import { ApiConfigService } from '../core/config/api-config.service';
import { AuthService } from '../core/auth/auth.service';
import { AUTH_STATE_LABELS } from '../core/auth/admin-session.model';
import { killMotion, prefersReducedMotion } from '../core/motion/motion';
import { SERVICE_STATE_LABELS, ServiceStatus } from '../core/models/service-status';
import { PlatformStatusService } from '../core/status/platform-status.service';
import { HubToasts } from '../shared/ui/hub-toasts/hub-toasts';
import { HubAmbientLayer } from './ambient-layer';
import { HUB_MODULES, HubModule } from './hub-modules';
import { HubNavItem } from './hub-nav-item';

const SIDEBAR_STORAGE_KEY = 'sylux.hub.sidebar.collapsed';

interface ServiceChip {
  readonly key: string;
  readonly code: string;
  readonly status: ServiceStatus;
}

function readCollapsed(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

@Component({
  selector: 'hub-shell',
  host: { class: 'hub' },
  imports: [RouterOutlet, RouterLink, RouterLinkActive, HubNavItem, HubAmbientLayer, HubToasts],
  templateUrl: './hub-shell.html',
  styleUrl: './hub-shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HubShell implements AfterViewInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly auth = inject(AuthService);
  protected readonly status = inject(PlatformStatusService);
  private readonly apiConfig = inject(ApiConfigService);

  private readonly td = new Teardown();
  private keyManager: FocusKeyManager<HubNavItem> | null = null;

  private readonly navItems = viewChildren(HubNavItem);
  private readonly outletHost = viewChild<ElementRef<HTMLElement>>('outletHost');
  private readonly brandHost = viewChild<ElementRef<HTMLElement>>('brandHost');
  private readonly topHost = viewChild<ElementRef<HTMLElement>>('topHost');

  protected readonly modules: readonly HubModule[] = HUB_MODULES;
  protected readonly collapsed = signal(readCollapsed());

  protected readonly unconfigured = computed(() => !this.apiConfig.configured());
  protected readonly baseUrl = computed(() => this.apiConfig.baseUrl());

  protected readonly sessionLabel = computed(() => {
    const session = this.auth.session();
    if (session !== null) return session.label;
    return AUTH_STATE_LABELS[this.auth.state()];
  });

  protected readonly services = computed<readonly ServiceChip[]>(() => [
    { key: 'API', code: 'api', status: this.status.api() },
    { key: 'Postgres', code: 'db', status: this.status.database() },
    { key: 'Redis', code: 'cache', status: this.status.cache() },
    { key: 'Worker', code: 'worker', status: this.status.worker() },
  ]);

  protected readonly overallLabel = computed(() => SERVICE_STATE_LABELS[this.status.overall()]);

  protected readonly ambientDormant = computed(() => this.status.overall() === 'unconfigured');

  protected readonly ambientActivity = computed(() => {
    const states = this.services()
      .map((chip) => chip.status.state)
      .filter((state) => state !== 'unconfigured');
    if (states.length === 0) return 0;
    const online = states.filter((state) => state === 'online').length;
    const degraded = states.filter((state) => state === 'degraded').length;
    return (online + degraded * 0.5) / states.length;
  });

  ngAfterViewInit(): void {
    this.keyManager = new FocusKeyManager<HubNavItem>(this.navItems, this.injector)
      .withVerticalOrientation()
      .withWrap()
      .withHomeAndEnd();

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.animateOutlet());

    this.td.on<KeyboardEvent>(window, 'keydown', (event) => this.onGlobalKeydown(event));

    this.td.raf(() => this.playEntrance());
  }

  ngOnDestroy(): void {
    this.td.dispose();
    this.keyManager?.destroy();
    this.keyManager = null;
    killMotion(this.host.nativeElement);
  }

  protected serviceLabel(status: ServiceStatus): string {
    return SERVICE_STATE_LABELS[status.state];
  }

  protected toggleSidebar(): void {
    const next = !this.collapsed();
    this.collapsed.set(next);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        this.announcer.announce(next ? 'Barra lateral recolhida' : 'Barra lateral expandida');
        return;
      }
    }
    this.announcer.announce(next ? 'Barra lateral recolhida' : 'Barra lateral expandida');
  }

  protected refreshStatus(): void {
    this.status.refresh();
    this.announcer.announce('Verificando estado dos serviços');
  }

  protected refreshSession(): void {
    this.auth.refresh().subscribe();
  }

  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => {
        void this.router.navigate(['/hub/entrar']);
      },
      error: () => {
        void this.router.navigate(['/hub/entrar']);
      },
    });
  }


  protected onNavKeydown(event: KeyboardEvent): void {
    this.keyManager?.onKeydown(event);
  }

  private onGlobalKeydown(event: KeyboardEvent): void {
    const target = event.target;
    const typing =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable);

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
      event.preventDefault();
      this.toggleSidebar();
      return;
    }

    if (typing || !event.altKey || event.ctrlKey || event.metaKey) return;

    const module = this.modules.find((entry) => entry.shortcut === event.key);
    if (module === undefined) return;
    event.preventDefault();
    void this.router.navigateByUrl(module.path);
  }

  private playEntrance(): void {
    const brand = this.brandHost()?.nativeElement ?? null;
    const top = this.topHost()?.nativeElement ?? null;
    const items = this.navItems().length;

    if (prefersReducedMotion()) {
      if (brand !== null) gsap.set(brand, { opacity: 1, y: 0 });
      if (top !== null) gsap.set(top, { opacity: 1, y: 0 });
      gsap.set(this.host.nativeElement.querySelectorAll('.nav'), { opacity: 1, x: 0 });
      this.animateOutlet();
      return;
    }

    const timeline = gsap.timeline({ defaults: { ease: 'power3.out' } });
    if (brand !== null) {
      timeline.fromTo(brand, { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 0.5 }, 0);
    }
    if (top !== null) {
      timeline.fromTo(top, { opacity: 0, y: -12 }, { opacity: 1, y: 0, duration: 0.5 }, 0.05);
    }
    if (items > 0) {
      timeline.fromTo(
        this.host.nativeElement.querySelectorAll('.nav'),
        { opacity: 0, x: -14 },
        { opacity: 1, x: 0, duration: 0.45, stagger: 0.035, clearProps: 'transform' },
        0.1,
      );
    }
    this.animateOutlet();
  }

  private animateOutlet(): void {
    const element = this.outletHost()?.nativeElement ?? null;
    if (element === null) return;
    if (prefersReducedMotion()) {
      gsap.set(element, { opacity: 1, y: 0 });
      return;
    }
    gsap.fromTo(
      element,
      { opacity: 0, y: 14 },
      {
        opacity: 1,
        y: 0,
        duration: 0.46,
        ease: 'power3.out',
        clearProps: 'transform',
        overwrite: 'auto',
      },
    );
  }
}
