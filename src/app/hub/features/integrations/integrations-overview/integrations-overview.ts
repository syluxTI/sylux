import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { gsap } from 'gsap';
import { Teardown } from '../../../../core/teardown';
import { prefersReducedMotion } from '../../../core';
import {
  HubButton,
  HubCard,
  HubPage,
  HubSelect,
  HubState,
  HubToolbar,
} from '../../../shared';
import { IntegrationCard } from '../integration-card/integration-card';
import {
  INTEGRATION_KIND_LABELS,
  Integration,
  IntegrationId,
  IntegrationKind,
  IntegrationTestResult,
  missingRequiredSettings,
} from '../integrations.model';
import { IntegrationsService } from '../integrations.service';

type KindFilter = 'all' | IntegrationKind;

interface CardView {
  readonly id: IntegrationId;
  readonly integration: Integration;
  readonly testing: boolean;
  readonly result: IntegrationTestResult | null;
}

interface GroupView {
  readonly kind: IntegrationKind;
  readonly title: string;
  readonly meta: string;
  readonly items: readonly CardView[];
}

const GROUP_ORDER: readonly IntegrationKind[] = ['product', 'infrastructure'] as const;

@Component({
  selector: 'hub-integrations-overview',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HubPage,
    HubCard,
    HubState,
    HubToolbar,
    HubButton,
    HubSelect,
    IntegrationCard,
  ],
  styleUrl: './integrations-overview.scss',
  template: `
    <hub-page
      eyebrow="Plataforma"
      title="Integrações"
      subtitle="Estado real das conexões administradas pela SYLUX. Nada aqui é simulado: cada indicador vem de uma resposta do backend."
    >
      <ng-container hub-page-actions>
        <button hub-button variant="ghost" size="sm" (click)="reload()">Atualizar</button>
        <button
          hub-button
          variant="solid"
          size="sm"
          [loading]="batchRunning()"
          [disabled]="!canTest()"
          (click)="testAll()"
        >
          Testar todas
        </button>
      </ng-container>

      @if (apiMissing()) {
        <hub-card
          title="O backend Go da SYLUX ainda não foi apontado"
          subtitle="Sem URL base, nenhuma conexão pode ser lida ou testada."
        >
          <p class="notice">
            Este módulo lê o estado das integrações em
            <span class="mono">GET {{ listEndpoint }}</span>
            e só mostra o que a API responder. Enquanto a URL base da plataforma não estiver definida,
            todas as conexões permanecem em
            <span class="mono">não configurado</span>
            — nenhum produto é apresentado como conectado.
          </p>
          <p class="notice">
            Defina a URL base do backend em configurações. Depois volte aqui e execute o teste de
            conexão de cada serviço.
          </p>
          <ng-container hub-card-actions>
            <a hub-button variant="solid" size="sm" routerLink="/hub/configuracoes">
              Abrir configurações
            </a>
          </ng-container>
        </hub-card>
      }

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <span class="tally">{{ tally() }}</span>
        </ng-container>
        <ng-container hub-toolbar-end>
          <label class="filter">
            <span class="filter-label">Camada</span>
            <select hubSelect [value]="kindFilter()" (change)="onFilterChange($event)">
              <option value="all">Todas</option>
              <option value="product">Produtos</option>
              <option value="infrastructure">Infraestrutura</option>
            </select>
          </label>
        </ng-container>
      </hub-toolbar>

      <hub-state
        [state]="resource.state()"
        [error]="resource.error()"
        [empty]="isEmpty()"
        emptyTitle="Nenhuma conexão retornada"
        emptyDetail="A API respondeu sem nenhuma integração registrada."
        [skeletonRows]="4"
        label="conexões"
        (retry)="reload()"
      >
        <div class="groups">
          @for (group of groups(); track group.kind) {
            <section class="group">
              <header class="group-head">
                <h2 class="group-title">{{ group.title }}</h2>
                <span class="group-meta">{{ group.meta }}</span>
              </header>
              <div class="cards">
                @for (item of group.items; track item.id) {
                  <hub-integration-card
                    #card
                    [integration]="item.integration"
                    [testing]="item.testing"
                    [result]="item.result"
                    (requestTest)="testOne($event)"
                  />
                }
              </div>
            </section>
          }
        </div>
      </hub-state>
    </hub-page>
  `,
})
export class IntegrationsOverview implements OnDestroy {
  protected readonly listEndpoint = '/v1/integrations';

  private readonly service = inject(IntegrationsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly teardown = new Teardown();
  private readonly cardRefs = viewChildren<IntegrationCard, ElementRef<HTMLElement>>('card', {
    read: ElementRef,
  });
  private readonly revealed = new WeakSet<HTMLElement>();
  private tracked: HTMLElement[] = [];

  protected readonly resource = this.service.connections;

  private readonly pending = signal<readonly IntegrationId[]>([]);
  private readonly results = signal<ReadonlyMap<IntegrationId, IntegrationTestResult>>(new Map());
  private readonly batchActive = signal(false);

  protected readonly kindFilter = signal<KindFilter>('all');
  protected readonly batchRunning = computed(() => this.batchActive());

  private readonly list = computed<readonly Integration[]>(() => this.resource.data() ?? []);

  protected readonly isEmpty = computed(
    () => this.resource.state() === 'ready' && this.list().length === 0,
  );

  protected readonly apiMissing = computed(
    () => !this.service.apiConfigured() || this.resource.state() === 'unconfigured',
  );

  protected readonly canTest = computed(
    () => this.service.apiConfigured() && this.list().length > 0 && !this.batchActive(),
  );

  protected readonly tally = computed(() => {
    const list = this.list();
    if (list.length === 0) return 'Nenhuma conexão lida da API';
    const online = list.filter((entry) => entry.state === 'online').length;
    const unconfigured = list.filter((entry) => !entry.configured).length;
    const incomplete = list.filter((entry) => missingRequiredSettings(entry).length > 0).length;
    return `${list.length} conexões · ${online} operacionais · ${unconfigured} não configuradas · ${incomplete} com ajustes pendentes`;
  });

  protected readonly groups = computed<readonly GroupView[]>(() => {
    const filter = this.kindFilter();
    const pending = new Set(this.pending());
    const results = this.results();
    const list = this.list();

    const built: GroupView[] = [];
    for (const kind of GROUP_ORDER) {
      if (filter !== 'all' && filter !== kind) continue;
      const items = list
        .filter((entry) => entry.kind === kind)
        .map<CardView>((entry) => ({
          id: entry.id,
          integration: entry,
          testing: pending.has(entry.id),
          result: results.get(entry.id) ?? null,
        }));
      if (items.length === 0) continue;
      const online = items.filter((item) => item.integration.state === 'online').length;
      built.push({
        kind,
        title: INTEGRATION_KIND_LABELS[kind],
        meta: `${online}/${items.length} operacionais`,
        items,
      });
    }
    return built;
  });

  constructor() {
    effect(() => {
      const elements = this.cardRefs().map((ref) => ref.nativeElement);
      const fresh = elements.filter((element) => !this.revealed.has(element));
      if (fresh.length === 0) return;
      for (const element of fresh) this.revealed.add(element);
      this.tracked = elements;

      if (prefersReducedMotion()) {
        gsap.set(fresh, { clearProps: 'opacity,transform' });
        return;
      }

      this.teardown.raf(() => {
        if (this.teardown.destroyed) return;
        gsap.fromTo(
          fresh,
          { opacity: 0, y: 22 },
          {
            opacity: 1,
            y: 0,
            duration: 0.6,
            stagger: 0.07,
            ease: 'power3.out',
            overwrite: 'auto',
            clearProps: 'transform',
          },
        );
      });
    });
  }

  ngOnDestroy(): void {
    if (this.tracked.length > 0) gsap.killTweensOf(this.tracked);
    this.tracked = [];
    this.teardown.dispose();
  }

  protected reload(): void {
    this.resource.reload();
  }

  protected onFilterChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    const value = target.value;
    if (value === 'product' || value === 'infrastructure' || value === 'all') {
      this.kindFilter.set(value);
    }
  }

  protected testOne(id: IntegrationId): void {
    if (this.pending().includes(id)) return;
    const integration = this.list().find((entry) => entry.id === id);
    if (integration === undefined) return;

    this.markPending(id, true);
    this.service
      .test(id, integration.name)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.storeResult(id, result);
          this.markPending(id, false);
        },
        error: () => this.markPending(id, false),
      });
  }

  protected testAll(): void {
    if (this.batchActive()) return;
    const ids = this.list().map((entry) => entry.id);
    if (ids.length === 0) return;

    let passed = 0;
    let failed = 0;

    this.batchActive.set(true);
    this.pending.set(ids);
    this.results.set(new Map());

    this.service
      .testEach(ids)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (outcome) => {
          if (outcome.result !== null) {
            this.storeResult(outcome.id, outcome.result);
            if (outcome.result.ok) passed += 1;
            else failed += 1;
          } else {
            failed += 1;
          }
          this.markPending(outcome.id, false);
        },
        error: () => {
          this.batchActive.set(false);
          this.pending.set([]);
        },
        complete: () => {
          this.batchActive.set(false);
          this.pending.set([]);
          this.service.notifyBatch(passed, failed);
          this.service.reloadConnections();
        },
      });
  }

  private markPending(id: IntegrationId, active: boolean): void {
    this.pending.update((current) => {
      if (active) return current.includes(id) ? current : [...current, id];
      return current.filter((entry) => entry !== id);
    });
  }

  private storeResult(id: IntegrationId, result: IntegrationTestResult): void {
    this.results.update((current) => {
      const next = new Map(current);
      next.set(id, result);
      return next;
    });
  }
}
