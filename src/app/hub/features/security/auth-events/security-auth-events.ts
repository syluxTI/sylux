import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  HubButton,
  HubCopy,
  HubField,
  HubInput,
  HubPage,
  HubPagination,
  HubSelect,
  HubState,
  HubTable,
  HubToolbar,
  formatDateTime,
  formatRelative,
  shortId,
} from '../../../shared';
import { killMotion, reveal } from '../../../core';
import { DEFAULT_PAGE_SIZE } from '../../../core/models/pagination';
import { Teardown } from '../../../../core/teardown';
import {
  AUTH_EVENT_KINDS,
  AUTH_EVENT_LABELS,
  AUTH_EVENT_TONES,
  AuthEvent,
  AuthEventKind,
  AuthEventQuery,
  AuthEventTone,
  BACKEND_IS_THE_ONLY_AUTHORITY,
  SECURITY_NO_DATA,
} from '../security.model';
import { SecurityService } from '../security.service';

interface AuthEventRow {
  readonly id: string;
  readonly kindLabel: string;
  readonly tone: AuthEventTone;
  readonly occurredAt: string;
  readonly occurredRelative: string;
  readonly ip: string;
  readonly device: string;
  readonly reason: string;
  readonly correlationId: string | null;
  readonly correlationShort: string;
}

const AUDIT_ROUTE = '/hub/auditoria';

function toRow(event: AuthEvent): AuthEventRow {
  return {
    id: event.id,
    kindLabel: AUTH_EVENT_LABELS[event.kind],
    tone: AUTH_EVENT_TONES[event.kind],
    occurredAt: formatDateTime(event.occurredAt, true),
    occurredRelative: formatRelative(event.occurredAt),
    ip: event.ip ?? SECURITY_NO_DATA,
    device: event.userAgent ?? SECURITY_NO_DATA,
    reason: event.reason ?? SECURITY_NO_DATA,
    correlationId: event.correlationId,
    correlationShort: event.correlationId === null ? SECURITY_NO_DATA : shortId(event.correlationId, 10),
  };
}

function startOfDayIso(value: string | null): string | null {
  if (value === null || value.length === 0) return null;
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function endOfDayIso(value: string | null): string | null {
  if (value === null || value.length === 0) return null;
  const parsed = new Date(`${value}T23:59:59.999`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

@Component({
  selector: 'hub-security-auth-events',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HubPage,
    HubToolbar,
    HubState,
    HubTable,
    HubPagination,
    HubButton,
    HubCopy,
    HubField,
    HubInput,
    HubSelect,
  ],
  styleUrl: './security-auth-events.scss',
  template: `
    <hub-page
      eyebrow="Segurança"
      title="Auditoria de autenticação"
      subtitle="Entradas, saídas, falhas, bloqueios, revogações e rotações registrados pelo backend."
    >
      <ng-container hub-page-actions>
        <button hub-button variant="ghost" size="sm" type="button" (click)="reload()">
          Recarregar
        </button>
        <button
          hub-button
          variant="line"
          size="sm"
          type="button"
          [disabled]="!hasFilters()"
          (click)="clearFilters()"
        >
          Limpar filtros
        </button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <hub-field label="Tipo de evento" for="auth-kind">
            <select
              hubSelect
              id="auth-kind"
              [value]="kind() ?? ''"
              (change)="onKind($event)"
            >
              <option value="">Todos os tipos</option>
              @for (option of kinds; track option) {
                <option [value]="option">{{ labels[option] }}</option>
              }
            </select>
          </hub-field>

          <hub-field label="De" for="auth-from" hint="Início do período, hora local">
            <input hubInput id="auth-from" type="date" [value]="from() ?? ''" (change)="onFrom($event)" />
          </hub-field>

          <hub-field label="Até" for="auth-to" hint="Fim do período, hora local">
            <input hubInput id="auth-to" type="date" [value]="to() ?? ''" (change)="onTo($event)" />
          </hub-field>
        </ng-container>

        <ng-container hub-toolbar-end>
          <span class="auth__tally">{{ total() }} evento(s) informado(s)</span>
        </ng-container>
      </hub-toolbar>

      <hub-state
        label="Eventos de autenticação"
        [state]="resource.state()"
        [error]="resource.error()"
        [empty]="isEmpty()"
        emptyTitle="Nenhum evento no período"
        emptyDetail="O backend não retornou eventos de autenticação para os filtros aplicados."
        [skeletonRows]="8"
        (retry)="reload()"
      >
        <hub-table>
          <table>
            <thead>
              <tr>
                <th scope="col">Evento</th>
                <th scope="col">Quando</th>
                <th scope="col">Origem</th>
                <th scope="col">Dispositivo</th>
                <th scope="col">Motivo</th>
                <th scope="col">Correlação</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.id) {
                <tr>
                  <td>
                    <span class="auth__kind" [attr.data-tone]="row.tone">{{ row.kindLabel }}</span>
                  </td>
                  <td class="auth__time">
                    {{ row.occurredAt }}
                    <span class="auth__rel">{{ row.occurredRelative }}</span>
                  </td>
                  <td class="auth__mono">{{ row.ip }}</td>
                  <td class="auth__device">{{ row.device }}</td>
                  <td class="auth__reason">{{ row.reason }}</td>
                  <td>
                    @if (row.correlationId !== null) {
                      <div class="auth__corr">
                        <span class="auth__mono">{{ row.correlationShort }}</span>
                        <hub-copy [value]="row.correlationId" label="Copiar" />
                        <a
                          hub-button
                          variant="ghost"
                          size="sm"
                          [routerLink]="auditRoute"
                          [queryParams]="{ correlationId: row.correlationId }"
                        >
                          Ver na auditoria
                        </a>
                      </div>
                    } @else {
                      <span class="auth__absent">Sem correlação informada</span>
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
          (pageChange)="onPage($event)"
          (pageSizeChange)="onPageSize($event)"
        />
      </hub-state>

      <p class="auth__authority">{{ authorityNotice }}</p>
    </hub-page>
  `,
})
export class SecurityAuthEvents implements OnDestroy {
  private readonly service = inject(SecurityService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  protected readonly kinds = AUTH_EVENT_KINDS;
  protected readonly labels = AUTH_EVENT_LABELS;
  protected readonly auditRoute = AUDIT_ROUTE;
  protected readonly authorityNotice = BACKEND_IS_THE_ONLY_AUTHORITY;

  protected readonly kind = signal<AuthEventKind | null>(null);
  protected readonly from = signal<string | null>(null);
  protected readonly to = signal<string | null>(null);
  protected readonly page = signal(1);
  protected readonly pageSize = signal(DEFAULT_PAGE_SIZE);

  private readonly query = computed<AuthEventQuery>(() => ({
    page: this.page(),
    pageSize: this.pageSize(),
    kind: this.kind(),
    from: startOfDayIso(this.from()),
    to: endOfDayIso(this.to()),
  }));

  protected readonly resource = this.service.authEventsResource(this.query, { auto: false });

  protected readonly rows = computed<readonly AuthEventRow[]>(() =>
    (this.resource.data()?.items ?? []).map(toRow),
  );

  protected readonly total = computed(() => this.resource.data()?.total ?? 0);
  protected readonly isEmpty = computed(() => this.rows().length === 0);
  protected readonly hasFilters = computed(
    () => this.kind() !== null || this.from() !== null || this.to() !== null,
  );

  constructor() {
    effect(() => {
      this.query();
      this.resource.reload();
    });

    effect(() => {
      const rows = this.rows();
      if (rows.length === 0) return;
      this.teardown.raf(() => {
        reveal(Array.from(this.host.nativeElement.querySelectorAll('tbody tr')), {
          y: 10,
          stagger: 0.035,
        });
      });
    });

    this.teardown.onDispose(() => killMotion(this.host.nativeElement));
  }

  protected reload(): void {
    this.resource.reload();
  }

  protected clearFilters(): void {
    this.kind.set(null);
    this.from.set(null);
    this.to.set(null);
    this.page.set(1);
  }

  protected onKind(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    const value = target.value;
    const next = AUTH_EVENT_KINDS.find((entry) => entry === value) ?? null;
    this.kind.set(next);
    this.page.set(1);
  }

  protected onFrom(event: Event): void {
    this.from.set(readDateInput(event));
    this.page.set(1);
  }

  protected onTo(event: Event): void {
    this.to.set(readDateInput(event));
    this.page.set(1);
  }

  protected onPage(page: number): void {
    this.page.set(Math.max(1, page));
  }

  protected onPageSize(pageSize: number): void {
    this.pageSize.set(pageSize > 0 ? pageSize : DEFAULT_PAGE_SIZE);
    this.page.set(1);
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
  }
}

function readDateInput(event: Event): string | null {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) return null;
  const value = target.value.trim();
  return value.length === 0 ? null : value;
}
