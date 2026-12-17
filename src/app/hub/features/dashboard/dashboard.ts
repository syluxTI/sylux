import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  viewChild,
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Teardown } from '../../../core/teardown';
import {
  ApiConfigService,
  ApiResource,
  PlatformStatusService,
  SERVICE_STATE_LABELS,
  ServiceState,
  ServiceStatus,
  killMotion,
  prefersReducedMotion,
  pulse,
} from '../../core';
import {
  HubButton,
  HubCard,
  HubMetric,
  HubPage,
  HubRelativePipe,
  HubState,
  HubStatusPill,
  HubTable,
  formatDateTime,
} from '../../shared';
import { AmbientLayer } from './ambient-layer/ambient-layer';
import {
  DASHBOARD_PRODUCTS,
  DashboardAuditEvent,
  DashboardIndicator,
  DashboardServiceRow,
  NO_VALUE,
  ProductDescriptor,
  ProductSummary,
  RECENT_AUDIT_PAGE_SIZE,
  activityLevelFrom,
  healthScore,
  productName,
  volumeScore,
} from './dashboard.model';
import { DashboardService } from './dashboard.service';
import { ProductSummaryCard } from './product-summary-card/product-summary-card';

interface ProductCard {
  readonly descriptor: ProductDescriptor;
  readonly resource: ApiResource<ProductSummary>;
}

@Component({
  selector: 'hub-dashboard',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HubPage,
    HubCard,
    HubState,
    HubStatusPill,
    HubMetric,
    HubTable,
    HubButton,
    HubRelativePipe,
    ProductSummaryCard,
    AmbientLayer,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements AfterViewInit, OnDestroy {
  private readonly dashboard = inject(DashboardService);
  private readonly config = inject(ApiConfigService);
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly status = inject(PlatformStatusService);

  protected readonly overview = this.dashboard.createOverview();
  protected readonly audit = this.dashboard.createRecentAudit(RECENT_AUDIT_PAGE_SIZE);
  protected readonly products: readonly ProductCard[] = DASHBOARD_PRODUCTS.map((descriptor) => ({
    descriptor,
    resource: this.dashboard.createProductSummary(descriptor.key),
  }));

  protected readonly configured = this.config.configured;

  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');
  private readonly pillHosts = viewChildren<ElementRef<HTMLElement>>('pill');
  private readonly teardown = new Teardown();

  protected readonly services = computed<readonly DashboardServiceRow[]>(() => [
    { key: 'api', label: 'API', status: this.status.api() },
    { key: 'database', label: 'PostgreSQL', status: this.status.database() },
    { key: 'cache', label: 'Redis', status: this.status.cache() },
    { key: 'worker', label: 'Worker', status: this.status.worker() },
  ]);

  protected readonly checking = computed<boolean>(() =>
    this.services().some((service) => service.status.state === 'checking'),
  );

  protected readonly lastCheckedAt = computed<string | null>(() => {
    const stamps = this.services()
      .map((service) => service.status.checkedAt)
      .filter((value): value is string => typeof value === 'string' && value.length > 0);
    if (stamps.length === 0) return null;
    return stamps.reduce((latest, value) => (value > latest ? value : latest));
  });

  protected readonly overallLabel = computed<string>(
    () => `Plataforma · ${SERVICE_STATE_LABELS[this.status.overall()]}`,
  );

  protected readonly infraSubtitle = computed<string>(() => {
    const stamp = this.lastCheckedAt();
    if (stamp === null) return 'Nenhuma verificação concluída';
    return `Última verificação às ${formatDateTime(stamp, true)}`;
  });

  protected readonly periodHint = computed<string>(() => {
    const hours = this.overview.data()?.periodHours;
    if (typeof hours !== 'number' || !Number.isFinite(hours) || hours <= 0) return '';
    return `últimas ${hours} h`;
  });

  protected readonly indicators = computed<readonly DashboardIndicator[]>(() => {
    const data = this.overview.data();
    const records = data?.records ?? null;
    const total = data?.totalIntegrations;
    return [
      {
        key: 'records-aquiles',
        label: 'Registros · AquilesCRM',
        value: records?.aquiles ?? null,
        unit: '',
        hint: '',
        decimals: 0,
      },
      {
        key: 'records-loopgate',
        label: 'Registros · Loopgate',
        value: records?.loopgate ?? null,
        unit: '',
        hint: '',
        decimals: 0,
      },
      {
        key: 'records-horsepass',
        label: 'Registros · Horsepass',
        value: records?.horsepass ?? null,
        unit: '',
        hint: '',
        decimals: 0,
      },
      {
        key: 'audit-events',
        label: 'Eventos de auditoria',
        value: data?.auditEvents ?? null,
        unit: '',
        hint: this.periodHint(),
        decimals: 0,
      },
      {
        key: 'error-rate',
        label: 'Taxa de erro',
        value: data?.errorRatePercent ?? null,
        unit: '%',
        hint: this.periodHint(),
        decimals: 2,
      },
      {
        key: 'latency',
        label: 'Latência média',
        value: data?.averageLatencyMs ?? null,
        unit: 'ms',
        hint: this.periodHint(),
        decimals: 0,
      },
      {
        key: 'pending-async',
        label: 'Operações assíncronas pendentes',
        value: data?.pendingAsyncOperations ?? null,
        unit: '',
        hint: '',
        decimals: 0,
      },
      {
        key: 'integrations',
        label: 'Integrações conectadas',
        value: data?.connectedIntegrations ?? null,
        unit: '',
        hint: typeof total === 'number' && Number.isFinite(total) ? `de ${total}` : '',
        decimals: 0,
      },
    ];
  });

  protected readonly overviewEmpty = computed<boolean>(() => {
    if (this.overview.state() !== 'ready') return false;
    return this.indicators().every((indicator) => indicator.value === null);
  });

  protected readonly auditItems = computed<readonly DashboardAuditEvent[]>(
    () => this.audit.data()?.items ?? [],
  );

  protected readonly auditEmpty = computed<boolean>(
    () => this.audit.state() === 'ready' && this.auditItems().length === 0,
  );

  protected readonly auditTotal = computed<number | null>(() => {
    const total = this.audit.data()?.total;
    return typeof total === 'number' && Number.isFinite(total) ? total : null;
  });

  protected readonly auditSubtitle = computed<string>(() => {
    const total = this.auditTotal();
    if (total === null) return `Os ${RECENT_AUDIT_PAGE_SIZE} eventos mais recentes`;
    return `Os ${RECENT_AUDIT_PAGE_SIZE} eventos mais recentes de ${total} registrados`;
  });

  protected readonly anyReady = computed<boolean>(() => {
    if (this.overview.state() === 'ready') return true;
    if (this.audit.state() === 'ready') return true;
    return this.products.some((card) => card.resource.state() === 'ready');
  });

  protected readonly activityLevel = computed<number | null>(() => {
    const statuses: readonly ServiceStatus[] = this.services().map((service) => service.status);
    const health = healthScore(statuses);
    const volume = volumeScore(this.overview.data()?.auditEvents ?? null);
    return activityLevelFrom(health, volume);
  });

  protected readonly ambientDormant = computed<boolean>(() => {
    if (!this.configured()) return true;
    if (!this.anyReady()) return true;
    return this.activityLevel() === null;
  });

  constructor() {
    effect(() => {
      if (!this.checking()) return;
      if (prefersReducedMotion()) return;
      for (const ref of this.pillHosts()) pulse(ref.nativeElement);
    });
  }

  ngAfterViewInit(): void {
    if (prefersReducedMotion()) return;
    const host = this.root().nativeElement;
    this.teardown.raf(() => this.animate(host));
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
    killMotion(this.hostRef.nativeElement);
  }

  protected stateLabel(state: ServiceState): string {
    return SERVICE_STATE_LABELS[state];
  }

  protected recheck(): void {
    this.status.refresh();
  }

  protected reloadAll(): void {
    this.overview.reload();
    this.audit.reload();
    for (const card of this.products) card.resource.reload();
  }

  protected eventProduct(event: DashboardAuditEvent): string {
    return productName(event.product);
  }

  protected text(value: string | null | undefined): string {
    if (typeof value !== 'string') return NO_VALUE;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : NO_VALUE;
  }

  protected entityText(event: DashboardAuditEvent): string {
    const entity = this.text(event.entity);
    const id = typeof event.entityId === 'string' ? event.entityId.trim() : '';
    if (entity === NO_VALUE) return id.length > 0 ? id : NO_VALUE;
    return id.length > 0 ? `${entity} · ${id}` : entity;
  }

  protected eventKey(event: DashboardAuditEvent, index: number): string {
    const id = event.id;
    return typeof id === 'string' && id.trim().length > 0 ? id.trim() : `event-${index}`;
  }

  private animate(host: HTMLElement): void {
    const blocks = Array.from(host.querySelectorAll<HTMLElement>('[data-hub-block]'));
    if (blocks.length > 0) {
      const timeline = gsap.timeline({ defaults: { ease: 'power3.out' } });
      timeline.from(blocks, {
        autoAlpha: 0,
        y: 20,
        duration: 0.55,
        stagger: 0.08,
        clearProps: 'opacity,visibility,transform',
      });
      this.teardown.onDispose(() => timeline.kill());
    }

    gsap.registerPlugin(ScrollTrigger);
    const reveals = Array.from(host.querySelectorAll<HTMLElement>('[data-hub-reveal]'));
    const tweens: gsap.core.Tween[] = [];
    for (const element of reveals) {
      tweens.push(
        gsap.from(element, {
          autoAlpha: 0,
          y: 28,
          duration: 0.7,
          ease: 'power3.out',
          clearProps: 'opacity,visibility,transform',
          scrollTrigger: { trigger: element, start: 'top 90%', once: true },
        }),
      );
    }
    this.teardown.onDispose(() => {
      for (const tween of tweens) {
        tween.scrollTrigger?.kill();
        tween.kill();
      }
    });
  }
}
