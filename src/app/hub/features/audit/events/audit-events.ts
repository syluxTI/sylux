import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { Subject, from } from 'rxjs';
import { debounceTime, distinctUntilChanged, map, switchMap } from 'rxjs/operators';
import { gsap } from 'gsap';
import { Teardown } from '../../../../core/teardown';
import {
  DEFAULT_PAGE_SIZE,
  Page,
  apiResource,
  countTo,
  killMotion,
  prefersReducedMotion,
} from '../../../core';
import {
  HubButton,
  HubCopy,
  HubDateTimePipe,
  HubField,
  HubInput,
  HubPage,
  HubPagination,
  HubRelativePipe,
  HubSelect,
  HubShortIdPipe,
  HubState,
  HubTable,
  HubToolbar,
  formatNumber,
} from '../../../shared';
import {
  AUDIT_PRODUCTS,
  AUDIT_PRODUCT_LABELS,
  AUDIT_RESULTS,
  AUDIT_RESULT_LABELS,
  AUDIT_RESULT_TONES,
  AuditEvent,
  AuditEventsQuery,
  AuditFilters,
  AuditProduct,
  AuditResult,
  hasActiveFilters,
  parseAuditProduct,
  parseAuditResult,
  toIsoInstant,
} from '../audit.model';
import { AuditService } from '../audit.service';
import { revealRows, scrambleIdentifiers } from '../motion/row-reveal';

export const TEXT_DEBOUNCE_MS = 320;

type TextField = 'eventType' | 'actor' | 'entityId' | 'correlationId';
type DateField = 'from' | 'to';

interface TextDraft {
  eventType: string;
  actor: string;
  entityId: string;
  correlationId: string;
}

type QueryPatch = Record<string, string | number | null>;

function readText(params: ParamMap, key: string): string {
  return params.get(key) ?? '';
}

function readPositive(params: ParamMap, key: string, fallback: number): number {
  const raw = params.get(key);
  if (raw === null) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function pickText(filters: AuditFilters): TextDraft {
  return {
    eventType: filters.eventType,
    actor: filters.actor,
    entityId: filters.entityId,
    correlationId: filters.correlationId,
  };
}

function sameText(a: TextDraft, b: TextDraft): boolean {
  return (
    a.eventType === b.eventType &&
    a.actor === b.actor &&
    a.entityId === b.entityId &&
    a.correlationId === b.correlationId
  );
}

@Component({
  selector: 'hub-audit-events',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HubPage,
    HubToolbar,
    HubState,
    HubTable,
    HubPagination,
    HubField,
    HubInput,
    HubSelect,
    HubButton,
    HubCopy,
    HubDateTimePipe,
    HubRelativePipe,
    HubShortIdPipe,
  ],
  styleUrl: './audit-events.scss',
  template: `
    <hub-page
      eyebrow="Auditoria"
      title="Eventos"
      subtitle="Trilha imutável de tudo que acontece no ecossistema, persistida no PostgreSQL."
    >
      <ng-container hub-page-actions>
        @if (filtersActive()) {
          <button hub-button variant="ghost" size="sm" type="button" (click)="clearFilters()">
            Limpar filtros
          </button>
        }
        <button hub-button variant="line" size="sm" type="button" (click)="events.reload()">
          Recarregar
        </button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <hub-field label="Produto" for="audit-product">
            <select hubSelect id="audit-product" (change)="onProduct($event)">
              <option value="" [selected]="filters().product === null">Todos</option>
              @for (item of products; track item) {
                <option [value]="item" [selected]="filters().product === item">
                  {{ productLabels[item] }}
                </option>
              }
            </select>
          </hub-field>

          <hub-field label="Resultado" for="audit-result">
            <select hubSelect id="audit-result" (change)="onResult($event)">
              <option value="" [selected]="filters().result === null">Todos</option>
              @for (item of results; track item) {
                <option [value]="item" [selected]="filters().result === item">
                  {{ resultLabels[item] }}
                </option>
              }
            </select>
          </hub-field>

          <hub-field label="Tipo de evento" for="audit-event-type">
            <input
              hubInput
              id="audit-event-type"
              type="search"
              autocomplete="off"
              spellcheck="false"
              placeholder="ex.: contact.updated"
              [value]="draft().eventType"
              (input)="onText('eventType', $event)"
            />
          </hub-field>

          <hub-field label="Responsável" for="audit-actor">
            <input
              hubInput
              id="audit-actor"
              type="search"
              autocomplete="off"
              spellcheck="false"
              [value]="draft().actor"
              (input)="onText('actor', $event)"
            />
          </hub-field>

          <hub-field label="Entidade" for="audit-entity">
            <input
              hubInput
              id="audit-entity"
              type="search"
              autocomplete="off"
              spellcheck="false"
              [value]="draft().entityId"
              (input)="onText('entityId', $event)"
            />
          </hub-field>

          <hub-field label="Correlation ID" for="audit-correlation">
            <input
              hubInput
              id="audit-correlation"
              type="search"
              autocomplete="off"
              spellcheck="false"
              [value]="draft().correlationId"
              (input)="onText('correlationId', $event)"
            />
          </hub-field>

          <hub-field label="De" for="audit-from">
            <input
              hubInput
              id="audit-from"
              type="datetime-local"
              [value]="filters().from"
              (change)="onDate('from', $event)"
            />
          </hub-field>

          <hub-field label="Até" for="audit-to">
            <input
              hubInput
              id="audit-to"
              type="datetime-local"
              [value]="filters().to"
              (change)="onDate('to', $event)"
            />
          </hub-field>
        </ng-container>

        <ng-container hub-toolbar-end>
          @if (events.state() === 'ready') {
            <p class="audit-total">
              <span class="audit-total__value" #totalRef></span>
              <span class="audit-total__label">eventos</span>
            </p>
          }
        </ng-container>
      </hub-toolbar>

      <hub-state
        [state]="events.state()"
        [error]="events.error()"
        [empty]="empty()"
        emptyTitle="Nenhum evento para estes filtros"
        emptyDetail="Ajuste produto, período ou identificadores e consulte novamente."
        [skeletonRows]="8"
        label="eventos de auditoria"
        (retry)="events.reload()"
      >
        <hub-table>
          <table>
            <thead>
              <tr>
                <th scope="col">Produto</th>
                <th scope="col">Tipo</th>
                <th scope="col">Entidade</th>
                <th scope="col">Responsável</th>
                <th scope="col">Resultado</th>
                <th scope="col">Horário</th>
                <th scope="col">Correlation ID</th>
              </tr>
            </thead>
            <tbody>
              @for (event of items(); track event.id) {
                <tr>
                  <td>
                    <span class="audit-product">{{ productLabels[event.product] }}</span>
                  </td>
                  <td>
                    <a
                      class="audit-link"
                      [routerLink]="[event.id]"
                      queryParamsHandling="preserve"
                      >{{ event.eventType }}</a
                    >
                  </td>
                  <td>
                    <span class="audit-entity">
                      <span class="audit-entity__type">{{ event.entityType }}</span>
                      <span class="audit-entity__id" data-scramble>{{
                        event.entityId | hubShortId
                      }}</span>
                    </span>
                  </td>
                  <td class="audit-actor">{{ event.actor }}</td>
                  <td>
                    <span class="audit-result" [attr.data-tone]="resultTones[event.result]">
                      {{ resultLabels[event.result] }}
                    </span>
                  </td>
                  <td>
                    <span class="audit-time" [title]="event.occurredAt">
                      <span class="audit-time__abs">{{ event.occurredAt | hubDateTime: true }}</span>
                      <span class="audit-time__rel">{{ event.occurredAt | hubRelative }}</span>
                    </span>
                  </td>
                  <td>
                    <hub-copy
                      [value]="event.correlationId"
                      [label]="event.correlationId | hubShortId"
                    />
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </hub-table>

        <hub-pagination
          [page]="page()"
          [pageSize]="pageSize()"
          [total]="total()"
          (pageChange)="goToPage($event)"
          (pageSizeChange)="setPageSize($event)"
        />
      </hub-state>
    </hub-page>
  `,
})
export class AuditEvents implements AfterViewInit, OnDestroy {
  private readonly audit = inject(AuditService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly td = new Teardown();

  private readonly totalRef = viewChild<ElementRef<HTMLElement>>('totalRef');
  private readonly queryMap = toSignal(this.route.queryParamMap, { requireSync: true });
  private readonly textInput = new Subject<void>();
  private readonly ready = signal(false);

  private rowsContext: gsap.Context | null = null;
  private enterContext: gsap.Context | null = null;
  private dispatched: TextDraft | null = null;

  protected readonly products: readonly AuditProduct[] = AUDIT_PRODUCTS;
  protected readonly results: readonly AuditResult[] = AUDIT_RESULTS;
  protected readonly productLabels = AUDIT_PRODUCT_LABELS;
  protected readonly resultLabels = AUDIT_RESULT_LABELS;
  protected readonly resultTones = AUDIT_RESULT_TONES;

  protected readonly filters = computed<AuditFilters>(() => {
    const params = this.queryMap();
    return {
      product: parseAuditProduct(params.get('product')),
      result: parseAuditResult(params.get('result')),
      eventType: readText(params, 'eventType'),
      actor: readText(params, 'actor'),
      entityId: readText(params, 'entityId'),
      correlationId: readText(params, 'correlationId'),
      from: readText(params, 'from'),
      to: readText(params, 'to'),
    };
  });

  protected readonly page = computed(() => readPositive(this.queryMap(), 'page', 1));
  protected readonly pageSize = computed(() =>
    readPositive(this.queryMap(), 'pageSize', DEFAULT_PAGE_SIZE),
  );
  protected readonly filtersActive = computed(() => hasActiveFilters(this.filters()));

  protected readonly draft = linkedSignal<AuditFilters, TextDraft>({
    source: this.filters,
    computation: (filters, previous) => {
      const next = pickText(filters);
      if (previous !== undefined && this.dispatched !== null && sameText(next, this.dispatched)) {
        return previous.value;
      }
      return next;
    },
  });

  private readonly request = computed<AuditEventsQuery>(() => {
    const filters = this.filters();
    return {
      ...filters,
      from: toIsoInstant(filters.from),
      to: toIsoInstant(filters.to),
      page: this.page(),
      pageSize: this.pageSize(),
    };
  });

  protected readonly events = apiResource<Page<AuditEvent>>(
    () => this.audit.events(this.request()),
    { auto: false },
  );

  protected readonly items = computed<readonly AuditEvent[]>(() => this.events.data()?.items ?? []);
  protected readonly total = computed(() => this.events.data()?.total ?? 0);
  protected readonly empty = computed(
    () => this.events.state() === 'ready' && this.items().length === 0,
  );

  constructor() {
    this.textInput
      .pipe(
        debounceTime(TEXT_DEBOUNCE_MS),
        map(() => this.draft()),
        distinctUntilChanged(sameText),
        switchMap((text) => {
          this.dispatched = text;
          return from(
            this.navigate(
              {
                eventType: blank(text.eventType),
                actor: blank(text.actor),
                entityId: blank(text.entityId),
                correlationId: blank(text.correlationId),
                page: null,
              },
              true,
            ),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();

    effect(() => {
      this.request();
      this.events.reload();
    });

    effect(() => {
      const data = this.events.data();
      if (data === null || !this.ready()) return;
      this.td.raf(() => this.animateRows());
    });

    effect(() => {
      const target = this.totalRef();
      const value = this.total();
      if (target === undefined) return;
      if (prefersReducedMotion()) {
        target.nativeElement.textContent = formatNumber(value);
        return;
      }
      countTo(target.nativeElement, value);
    });
  }

  ngAfterViewInit(): void {
    this.ready.set(true);
    if (!prefersReducedMotion()) {
      this.enterContext = gsap.context(() => {
        gsap.from('hub-toolbar', { opacity: 0, y: 12, duration: 0.5, ease: 'power3.out' });
      }, this.host.nativeElement);
    }
    this.td.raf(() => this.animateRows());
  }

  ngOnDestroy(): void {
    this.rowsContext?.revert();
    this.enterContext?.revert();
    this.rowsContext = null;
    this.enterContext = null;
    killMotion(this.host.nativeElement);
    this.td.dispose();
  }

  protected onProduct(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    void this.navigate({ product: parseAuditProduct(target.value), page: null }, true);
  }

  protected onResult(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    void this.navigate({ result: parseAuditResult(target.value), page: null }, true);
  }

  protected onDate(field: DateField, event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    void this.navigate({ [field]: blank(target.value), page: null }, true);
  }

  protected onText(field: TextField, event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const value = target.value;
    this.draft.update((current) => {
      const next: TextDraft = { ...current };
      next[field] = value;
      return next;
    });
    this.textInput.next();
  }

  protected clearFilters(): void {
    this.dispatched = null;
    void this.navigate(
      {
        product: null,
        result: null,
        eventType: null,
        actor: null,
        entityId: null,
        correlationId: null,
        from: null,
        to: null,
        page: null,
      },
      true,
    );
  }

  protected goToPage(page: number): void {
    void this.navigate({ page: page <= 1 ? null : page }, false);
  }

  protected setPageSize(size: number): void {
    void this.navigate({ pageSize: size === DEFAULT_PAGE_SIZE ? null : size, page: null }, true);
  }

  private navigate(patch: QueryPatch, replaceUrl: boolean): Promise<boolean> {
    return this.router.navigate([], {
      relativeTo: this.route,
      queryParams: patch,
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }

  private animateRows(): void {
    this.rowsContext?.revert();
    this.rowsContext = revealRows(this.host.nativeElement, 'tbody tr');
    scrambleIdentifiers(this.host.nativeElement);
  }
}

function blank(value: string): string | null {
  const text = value.trim();
  return text.length === 0 ? null : text;
}
