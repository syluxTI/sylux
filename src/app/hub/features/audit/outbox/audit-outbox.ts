import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { gsap } from 'gsap';
import { Teardown } from '../../../../core/teardown';
import { DEFAULT_PAGE_SIZE, Page, apiResource, killMotion, prefersReducedMotion } from '../../../core';
import {
  HubButton,
  HubCard,
  HubCopy,
  HubDateTimePipe,
  HubField,
  HubPage,
  HubPagination,
  HubRelativePipe,
  HubSelect,
  HubShortIdPipe,
  HubState,
  HubTable,
  HubToolbar,
} from '../../../shared';
import {
  AUDIT_PRODUCT_LABELS,
  OUTBOX_STATUSES,
  OUTBOX_STATUS_DETAILS,
  OUTBOX_STATUS_LABELS,
  OUTBOX_STATUS_TONES,
  OutboxEntry,
  OutboxQuery,
  OutboxStatus,
  parseOutboxStatus,
} from '../audit.model';
import { AuditService } from '../audit.service';
import { animateCounters, revealRows, scrambleIdentifiers } from '../motion/row-reveal';

function readPositive(params: ParamMap, key: string, fallback: number): number {
  const raw = params.get(key);
  if (raw === null) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

@Component({
  selector: 'hub-audit-outbox',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HubPage,
    HubCard,
    HubToolbar,
    HubState,
    HubTable,
    HubPagination,
    HubField,
    HubSelect,
    HubButton,
    HubCopy,
    HubDateTimePipe,
    HubRelativePipe,
    HubShortIdPipe,
  ],
  styleUrl: './audit-outbox.scss',
  template: `
    <hub-page
      eyebrow="Auditoria"
      title="Transactional Outbox"
      subtitle="Cada evento é gravado no PostgreSQL junto da transação que o originou; a publicação acontece depois, a partir desta fila."
    >
      <ng-container hub-page-actions>
        <a hub-button variant="ghost" size="sm" routerLink="../eventos">Ver eventos</a>
        <button hub-button variant="line" size="sm" type="button" (click)="outbox.reload()">
          Recarregar
        </button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <hub-field label="Estado" for="outbox-status">
            <select hubSelect id="outbox-status" (change)="onStatus($event)">
              <option value="" [selected]="status() === null">Todos</option>
              @for (item of statuses; track item) {
                <option [value]="item" [selected]="status() === item">
                  {{ statusLabels[item] }}
                </option>
              }
            </select>
          </hub-field>
        </ng-container>

        <ng-container hub-toolbar-end>
          @if (outbox.state() === 'ready') {
            <p class="outbox-total">
              <span class="outbox-total__value" [attr.data-count]="total()"></span>
              <span class="outbox-total__label">registros na fila</span>
            </p>
          }
        </ng-container>
      </hub-toolbar>

      <hub-card
        title="Persistido não é publicado"
        subtitle="A garantia do outbox está exatamente nesta separação"
        [dense]="true"
      >
        <div class="outbox-explain">
          <div class="outbox-explain__side">
            <span class="outbox-explain__title">Persistido</span>
            <p>
              O evento e sua entrada no outbox são gravados na mesma transação do PostgreSQL. Se a
              transação falha, nenhum dos dois existe.
            </p>
          </div>
          <div class="outbox-explain__side">
            <span class="outbox-explain__title">Publicado</span>
            <p>
              A distribuição pelo Redis acontece em seguida, com tentativas e idempotência. Enquanto
              o estado não for <strong>Publicado</strong>, o evento já está auditado mas ainda não
              foi entregue.
            </p>
          </div>
        </div>
        <dl class="outbox-legend">
          @for (item of statuses; track item) {
            <div class="outbox-legend__row">
              <dt>
                <span class="outbox-status" [attr.data-tone]="statusTones[item]">
                  {{ statusLabels[item] }}
                </span>
              </dt>
              <dd>{{ statusDetails[item] }}</dd>
            </div>
          }
        </dl>
      </hub-card>

      <hub-state
        [state]="outbox.state()"
        [error]="outbox.error()"
        [empty]="empty()"
        emptyTitle="Fila vazia"
        emptyDetail="Nenhuma entrada do outbox corresponde ao estado selecionado."
        [skeletonRows]="6"
        label="fila do outbox"
        (retry)="outbox.reload()"
      >
        <hub-table>
          <table>
            <thead>
              <tr>
                <th scope="col">Evento</th>
                <th scope="col">Produto</th>
                <th scope="col">Tipo</th>
                <th scope="col">Estado</th>
                <th scope="col">Tentativas</th>
                <th scope="col">Criado em</th>
                <th scope="col">Última tentativa</th>
                <th scope="col">Último erro</th>
              </tr>
            </thead>
            <tbody>
              @for (entry of items(); track entry.id) {
                <tr>
                  <td>
                    <span class="outbox-event">
                      <a
                        class="outbox-link"
                        data-scramble
                        [routerLink]="['../eventos', entry.eventId]"
                        >{{ entry.eventId | hubShortId }}</a
                      >
                      <hub-copy [value]="entry.eventId" label="Copiar ID do evento" />
                    </span>
                  </td>
                  <td>{{ productLabels[entry.product] }}</td>
                  <td><span class="outbox-mono">{{ entry.eventType }}</span></td>
                  <td>
                    <span class="outbox-status" [attr.data-tone]="statusTones[entry.status]">
                      {{ statusLabels[entry.status] }}
                    </span>
                  </td>
                  <td><span class="outbox-mono">{{ entry.attempts }}</span></td>
                  <td>
                    <span class="outbox-mono">{{ entry.createdAt | hubDateTime: true }}</span>
                  </td>
                  <td>
                    @if (entry.lastAttemptAt === null) {
                      <span class="outbox-none">nunca tentado</span>
                    } @else {
                      <span class="outbox-mono">{{ entry.lastAttemptAt | hubRelative }}</span>
                    }
                  </td>
                  <td>
                    @if (entry.lastError === null) {
                      <span class="outbox-none">—</span>
                    } @else {
                      <span class="outbox-error" [title]="entry.lastError">{{
                        entry.lastError
                      }}</span>
                    }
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
export class AuditOutbox implements AfterViewInit, OnDestroy {
  private readonly audit = inject(AuditService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly td = new Teardown();

  private readonly queryMap = toSignal(this.route.queryParamMap, { requireSync: true });
  private readonly ready = signal(false);

  private rowsContext: gsap.Context | null = null;
  private enterContext: gsap.Context | null = null;

  protected readonly statuses: readonly OutboxStatus[] = OUTBOX_STATUSES;
  protected readonly statusLabels = OUTBOX_STATUS_LABELS;
  protected readonly statusTones = OUTBOX_STATUS_TONES;
  protected readonly statusDetails = OUTBOX_STATUS_DETAILS;
  protected readonly productLabels = AUDIT_PRODUCT_LABELS;

  protected readonly status = computed(() => parseOutboxStatus(this.queryMap().get('status')));
  protected readonly page = computed(() => readPositive(this.queryMap(), 'page', 1));
  protected readonly pageSize = computed(() =>
    readPositive(this.queryMap(), 'pageSize', DEFAULT_PAGE_SIZE),
  );

  private readonly request = computed<OutboxQuery>(() => ({
    status: this.status(),
    page: this.page(),
    pageSize: this.pageSize(),
  }));

  protected readonly outbox = apiResource<Page<OutboxEntry>>(
    () => this.audit.outbox(this.request()),
    { auto: false },
  );

  protected readonly items = computed<readonly OutboxEntry[]>(() => this.outbox.data()?.items ?? []);
  protected readonly total = computed(() => this.outbox.data()?.total ?? 0);
  protected readonly empty = computed(
    () => this.outbox.state() === 'ready' && this.items().length === 0,
  );

  constructor() {
    effect(() => {
      this.request();
      this.outbox.reload();
    });

    effect(() => {
      const data = this.outbox.data();
      if (data === null || !this.ready()) return;
      this.td.raf(() => this.animate());
    });
  }

  ngAfterViewInit(): void {
    this.ready.set(true);
    if (!prefersReducedMotion()) {
      this.enterContext = gsap.context(() => {
        gsap.from(['hub-toolbar', 'hub-card'], {
          opacity: 0,
          y: 14,
          duration: 0.5,
          ease: 'power3.out',
          stagger: 0.07,
        });
      }, this.host.nativeElement);
    }
    this.td.raf(() => this.animate());
  }

  ngOnDestroy(): void {
    this.rowsContext?.revert();
    this.enterContext?.revert();
    this.rowsContext = null;
    this.enterContext = null;
    killMotion(this.host.nativeElement);
    this.td.dispose();
  }

  protected onStatus(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    void this.navigate({ status: parseOutboxStatus(target.value), page: null }, true);
  }

  protected goToPage(page: number): void {
    void this.navigate({ page: page <= 1 ? null : page }, false);
  }

  protected setPageSize(size: number): void {
    void this.navigate({ pageSize: size === DEFAULT_PAGE_SIZE ? null : size, page: null }, true);
  }

  private navigate(
    patch: Record<string, string | number | null>,
    replaceUrl: boolean,
  ): Promise<boolean> {
    return this.router.navigate([], {
      relativeTo: this.route,
      queryParams: patch,
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }

  private animate(): void {
    this.rowsContext?.revert();
    this.rowsContext = revealRows(this.host.nativeElement, 'tbody tr');
    scrambleIdentifiers(this.host.nativeElement);
    animateCounters(this.host.nativeElement);
  }
}
