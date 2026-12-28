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
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, map } from 'rxjs/operators';
import { Teardown } from '../../../../../core/teardown';
import {
  DEFAULT_PAGE_SIZE,
  NotificationStore,
  killMotion,
  reveal,
  toApiError,
} from '../../../../core';
import {
  HubButton,
  HubDateTimePipe,
  HubInput,
  HubNumberPipe,
  HubPage,
  HubPagination,
  HubRelativePipe,
  HubSelect,
  HubState,
  HubTable,
  HubToolbar,
} from '../../../../shared';
import { LoopgateAvatar } from '../../components/lg-avatar';
import { accountTone, formatSeconds, placeLabel } from '../../loopgate.format';
import {
  LOOPGATE_ACCOUNT_STATE_LABELS,
  LOOPGATE_PLAN_LABELS,
  LOOPGATE_USER_FILTERS,
  LoopgateAccountState,
  LoopgateSortDirection,
  LoopgateUserFilter,
  LoopgateUserQuery,
  LoopgateUserRow,
  LoopgateUserSort,
  userTitle,
} from '../../loopgate.model';
import { LoopgateService } from '../../loopgate.service';

const SEARCH_DEBOUNCE_MS = 320;
const REASON_MIN = 5;
const REASON_MAX = 280;

const SORTS: readonly { readonly value: LoopgateUserSort; readonly label: string }[] = [
  { value: 'createdAt', label: 'Data de criação' },
  { value: 'lastSeenAt', label: 'Último acesso' },
  { value: 'totalSeconds', label: 'Tempo na plataforma' },
  { value: 'clicks', label: 'Cliques' },
  { value: 'views', label: 'Visitas' },
];

@Component({
  selector: 'hub-loopgate-usuarios',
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
    HubInput,
    HubSelect,
    HubNumberPipe,
    HubDateTimePipe,
    HubRelativePipe,
    LoopgateAvatar,
  ],
  styleUrl: './usuarios.scss',
  template: `
    <hub-page
      eyebrow="Loopgate"
      title="Usuários"
      subtitle="Contas cadastradas, com estado, uso da plataforma e alcance das páginas."
    >
      <ng-container hub-page-actions>
        <button hub-button variant="line" size="sm" (click)="resource.reload()">Recarregar</button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <label class="lg-field lg-field--grow">
            <span class="lg-label">Busca</span>
            <input
              hubInput
              type="search"
              name="busca"
              placeholder="nome, e-mail ou username"
              autocomplete="off"
              [value]="search()"
              (input)="onSearch($event)"
            />
          </label>

          <label class="lg-field">
            <span class="lg-label">Estado</span>
            <select hubSelect name="estado" (change)="onState($event)">
              @for (option of filters; track option.value) {
                <option [value]="option.value" [selected]="option.value === state()">
                  {{ option.label }}
                </option>
              }
            </select>
          </label>

          <label class="lg-field">
            <span class="lg-label">Ordenar por</span>
            <select hubSelect name="ordem" (change)="onSort($event)">
              @for (option of sorts; track option.value) {
                <option [value]="option.value" [selected]="option.value === sort()">
                  {{ option.label }}
                </option>
              }
            </select>
          </label>

          <div class="lg-field">
            <span class="lg-label">Direção</span>
            <button
              hub-button
              variant="line"
              size="sm"
              type="button"
              [attr.aria-label]="direction() === 'desc' ? 'Ordem decrescente' : 'Ordem crescente'"
              (click)="toggleDirection()"
            >
              {{ direction() === 'desc' ? 'Maior → menor' : 'Menor → maior' }}
            </button>
          </div>
        </ng-container>

        <ng-container hub-toolbar-end>
          <span class="lg-count">{{ total() | hubNumber }} contas</span>
        </ng-container>
      </hub-toolbar>

      <hub-state
        [state]="resource.state()"
        [error]="resource.error()"
        [empty]="empty()"
        emptyTitle="Nenhuma conta encontrada"
        emptyDetail="Ajuste a busca ou o filtro de estado."
        label="Usuários do Loopgate"
        [skeletonRows]="8"
        (retry)="resource.reload()"
      >
        <div #scope>
          <hub-table [sticky]="true">
            <table>
              <caption class="sr">Contas do Loopgate.</caption>
              <thead>
                <tr>
                  <th scope="col">Conta</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Plano</th>
                  <th scope="col">Criada em</th>
                  <th scope="col">Último acesso</th>
                  <th scope="col" class="num">Tempo</th>
                  <th scope="col" class="num">Redes</th>
                  <th scope="col" class="num">Cliques</th>
                  <th scope="col" class="num">Visitas</th>
                  <th scope="col">Local</th>
                  <th scope="col"><span class="sr">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                @for (user of items(); track user.id) {
                  <tr data-row [attr.data-state]="user.state">
                    <th scope="row">
                      <a class="lg-who" [routerLink]="['..', 'usuarios', user.id]">
                        <lg-avatar [url]="user.avatarUrl" [label]="title(user)" />
                        <span class="lg-who__text">
                          <span class="lg-who__name">{{ title(user) }}</span>
                          <span class="lg-who__sub">
                            {{ user.email }}{{ user.username ? ' · @' + user.username : '' }}
                          </span>
                        </span>
                      </a>
                    </th>
                    <td>
                      <span class="lg-badge" [attr.data-tone]="tone(user.state)">
                        {{ stateLabel(user.state) }}
                      </span>
                    </td>
                    <td>{{ planLabel(user) }}</td>
                    <td>{{ user.createdAt | hubDateTime }}</td>
                    <td>{{ user.lastSeenAt ?? user.lastLoginAt | hubRelative }}</td>
                    <td class="num">{{ seconds(user.totalSeconds) }}</td>
                    <td class="num">{{ user.linkCount | hubNumber }}</td>
                    <td class="num">{{ user.clicks | hubNumber }}</td>
                    <td class="num">{{ user.views | hubNumber }}</td>
                    <td>{{ place(user) }}</td>
                    <td class="actions">
                      @if (user.state === 'active') {
                        <button
                          hub-button
                          variant="ghost"
                          size="sm"
                          type="button"
                          [disabled]="busyId() !== null"
                          (click)="openSuspend(user)"
                        >
                          Desativar
                        </button>
                      } @else if (user.state === 'suspended') {
                        <button
                          hub-button
                          variant="ghost"
                          size="sm"
                          type="button"
                          [loading]="busyId() === user.id"
                          [disabled]="busyId() !== null"
                          (click)="reactivate(user)"
                        >
                          Reativar
                        </button>
                      }
                      <a hub-button variant="ghost" size="sm" [routerLink]="['..', 'usuarios', user.id]">
                        Detalhe
                      </a>
                    </td>
                  </tr>
                  @if (suspendingId() === user.id) {
                    <tr class="usuarios__confirmRow">
                      <td colspan="11">
                        <form class="lg-confirm" (submit)="confirmSuspend(user, $event)">
                          <p class="lg-confirm__title">
                            Desativar a conta de <strong>{{ title(user) }}</strong>? O acesso é bloqueado
                            e a página pública sai do ar até a reativação.
                          </p>
                          <label class="lg-field">
                            <span class="lg-label">Motivo</span>
                            <input
                              hubInput
                              type="text"
                              name="motivo"
                              autocomplete="off"
                              [attr.maxlength]="reasonMax"
                              [value]="reason()"
                              (input)="onReason($event)"
                              #reasonInput
                            />
                          </label>
                          <p class="lg-confirm__hint" [attr.data-error]="reasonError() ? '' : null">
                            {{ reasonError() ?? 'Mínimo de ' + reasonMin + ' caracteres. Fica registrado na auditoria.' }}
                          </p>
                          <div class="lg-confirm__row">
                            <button hub-button variant="ghost" size="sm" type="button" (click)="cancelSuspend()">
                              Cancelar
                            </button>
                            <button
                              hub-button
                              variant="danger"
                              size="sm"
                              type="submit"
                              [loading]="busyId() === user.id"
                            >
                              Desativar conta
                            </button>
                          </div>
                        </form>
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </hub-table>

          <hub-pagination
            [page]="page()"
            [pageSize]="pageSize()"
            [total]="total()"
            (pageChange)="page.set($event)"
            (pageSizeChange)="onPageSize($event)"
          />
        </div>
      </hub-state>
    </hub-page>
  `,
})
export class LoopgateUsuarios implements OnDestroy {
  private readonly service = inject(LoopgateService);
  private readonly notifications = inject(NotificationStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();
  private readonly searchInput = new Subject<string>();
  private animated = false;

  protected readonly filters = LOOPGATE_USER_FILTERS;
  protected readonly sorts = SORTS;
  protected readonly reasonMin = REASON_MIN;
  protected readonly reasonMax = REASON_MAX;

  protected readonly search = signal('');
  protected readonly state = signal<LoopgateUserFilter>('all');
  protected readonly sort = signal<LoopgateUserSort>('createdAt');
  protected readonly direction = signal<LoopgateSortDirection>('desc');
  protected readonly page = signal(1);
  protected readonly pageSize = signal(DEFAULT_PAGE_SIZE);

  protected readonly busyId = signal<string | null>(null);
  protected readonly suspendingId = signal<string | null>(null);
  protected readonly reason = signal('');
  protected readonly reasonError = signal<string | null>(null);

  private readonly scope = viewChild<ElementRef<HTMLElement>>('scope');
  private readonly reasonInput = viewChild<ElementRef<HTMLInputElement>>('reasonInput');

  protected readonly resource = this.service.usersResource(() => this.query());

  protected readonly items = computed(() => this.resource.data()?.items ?? []);
  protected readonly total = computed(() => this.resource.data()?.total ?? 0);
  protected readonly empty = computed(
    () => this.resource.state() === 'ready' && this.items().length === 0,
  );

  constructor() {
    this.searchInput
      .pipe(
        map((value) => value.trim()),
        debounceTime(SEARCH_DEBOUNCE_MS),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((value) => {
        this.search.set(value);
        this.page.set(1);
      });

    effect(() => {
      this.search();
      this.state();
      this.sort();
      this.direction();
      this.page();
      this.pageSize();
      this.animated = false;
      this.resource.reload();
    });

    effect(() => {
      if (this.resource.state() !== 'ready') return;
      this.items();
      if (this.animated) return;
      this.animated = true;
      this.teardown.raf(() => this.animateRows());
    });

    effect(() => {
      const input = this.reasonInput()?.nativeElement;
      if (input !== undefined) input.focus();
    });
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
    killMotion(this.host.nativeElement);
  }

  protected title(user: LoopgateUserRow): string {
    return userTitle(user);
  }

  protected tone(state: LoopgateAccountState): string {
    return accountTone(state);
  }

  protected stateLabel(state: LoopgateAccountState): string {
    return LOOPGATE_ACCOUNT_STATE_LABELS[state] ?? state;
  }

  protected planLabel(user: LoopgateUserRow): string {
    return user.plan === null ? '—' : (LOOPGATE_PLAN_LABELS[user.plan] ?? user.plan);
  }

  protected seconds(value: number): string {
    return formatSeconds(value);
  }

  protected place(user: LoopgateUserRow): string {
    return placeLabel(user);
  }

  protected onSearch(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    this.searchInput.next(target.value);
  }

  protected onState(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    const match = LOOPGATE_USER_FILTERS.find((option) => option.value === target.value);
    if (match === undefined) return;
    this.state.set(match.value);
    this.page.set(1);
  }

  protected onSort(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    const match = SORTS.find((option) => option.value === target.value);
    if (match === undefined) return;
    this.sort.set(match.value);
    this.page.set(1);
  }

  protected toggleDirection(): void {
    this.direction.update((current) => (current === 'desc' ? 'asc' : 'desc'));
    this.page.set(1);
  }

  protected onPageSize(size: number): void {
    this.pageSize.set(size);
    this.page.set(1);
  }

  protected openSuspend(user: LoopgateUserRow): void {
    this.suspendingId.set(user.id);
    this.reason.set('');
    this.reasonError.set(null);
  }

  protected cancelSuspend(): void {
    this.suspendingId.set(null);
    this.reason.set('');
    this.reasonError.set(null);
  }

  protected onReason(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    this.reason.set(target.value);
    if (this.reasonError() !== null) this.reasonError.set(null);
  }

  protected confirmSuspend(user: LoopgateUserRow, event: Event): void {
    event.preventDefault();
    if (this.busyId() !== null) return;
    const reason = this.reason().trim();
    if (reason.length < REASON_MIN) {
      this.reasonError.set(`Descreva o motivo com pelo menos ${REASON_MIN} caracteres.`);
      return;
    }
    this.busyId.set(user.id);
    this.service
      .suspendUser(user.id, reason)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyId.set(null);
          this.cancelSuspend();
          this.notifications.push({
            tone: 'success',
            title: 'Conta desativada',
            detail: userTitle(user),
          });
          this.resource.reload();
        },
        error: (cause: unknown) => {
          this.busyId.set(null);
          this.reasonError.set(toApiError(cause).message);
        },
      });
  }

  protected reactivate(user: LoopgateUserRow): void {
    if (this.busyId() !== null) return;
    this.busyId.set(user.id);
    this.service
      .reactivateUser(user.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyId.set(null);
          this.notifications.push({
            tone: 'success',
            title: 'Conta reativada',
            detail: userTitle(user),
          });
          this.resource.reload();
        },
        error: (cause: unknown) => {
          this.busyId.set(null);
          this.notifications.fromError(toApiError(cause));
        },
      });
  }

  private query(): LoopgateUserQuery {
    return untracked(() => ({
      page: this.page(),
      pageSize: this.pageSize(),
      search: this.search(),
      state: this.state(),
      sort: this.sort(),
      direction: this.direction(),
    }));
  }

  private animateRows(): void {
    const scope = this.scope()?.nativeElement;
    if (scope === undefined) return;
    const rows = Array.from(scope.querySelectorAll<HTMLElement>('[data-row]'));
    reveal(rows, { stagger: 0.03, y: 14, duration: 0.5 });
  }
}
