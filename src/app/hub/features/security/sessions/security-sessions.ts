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
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  HubButton,
  HubCopy,
  HubPage,
  HubState,
  HubTable,
  HubToolbar,
  formatDateTime,
  formatRelative,
  shortId,
} from '../../../shared';
import { NotificationStore, killMotion, reveal, scramble } from '../../../core';
import { Teardown } from '../../../../core/teardown';
import { confirmRequest } from '../confirm/confirm.model';
import { SecurityConfirmService } from '../confirm/security-confirm.service';
import { reportSecurityFailure } from '../security.feedback';
import {
  AdminSessionInfo,
  BACKEND_IS_THE_ONLY_AUTHORITY,
  NOTHING_SECRET_IS_RENDERED,
  SECURITY_NO_DATA,
} from '../security.model';
import { SecurityService } from '../security.service';

interface SessionRow {
  readonly id: string;
  readonly current: boolean;
  readonly short: string;
  readonly createdAt: string;
  readonly lastSeenAt: string;
  readonly lastSeenRelative: string;
  readonly expiresAt: string;
  readonly expiresRelative: string;
  readonly ip: string;
  readonly device: string;
  readonly location: string;
}

function toRow(session: AdminSessionInfo): SessionRow {
  return {
    id: session.id,
    current: session.current,
    short: shortId(session.id, 10),
    createdAt: formatDateTime(session.createdAt),
    lastSeenAt: formatDateTime(session.lastSeenAt),
    lastSeenRelative: formatRelative(session.lastSeenAt),
    expiresAt: formatDateTime(session.expiresAt),
    expiresRelative: formatRelative(session.expiresAt),
    ip: session.ip ?? SECURITY_NO_DATA,
    device: session.userAgent ?? SECURITY_NO_DATA,
    location: session.location ?? SECURITY_NO_DATA,
  };
}

@Component({
  selector: 'hub-security-sessions',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HubPage, HubToolbar, HubState, HubTable, HubButton, HubCopy],
  styleUrl: './security-sessions.scss',
  template: `
    <hub-page
      eyebrow="Segurança"
      title="Sessões administrativas"
      subtitle="Sessões ativas do administrador único, exatamente como o backend as informa."
    >
      <ng-container hub-page-actions>
        <button hub-button variant="ghost" size="sm" type="button" (click)="reload()">
          Recarregar
        </button>
        <button
          hub-button
          variant="danger"
          size="sm"
          type="button"
          [loading]="bulkBusy()"
          [disabled]="revocableIds().length === 0 || bulkBusy()"
          (click)="askRevokeOthers()"
        >
          Revogar todas as outras
        </button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <span class="sessions__tally">
            {{ rows().length }} sessão(ões) informada(s) · {{ revocableIds().length }} revogável(is)
          </span>
        </ng-container>
        <ng-container hub-toolbar-end>
          <span class="sessions__note">{{ secrecyNotice }}</span>
        </ng-container>
      </hub-toolbar>

      <hub-state
        label="Sessões administrativas"
        [state]="resource.state()"
        [error]="resource.error()"
        [empty]="isEmpty()"
        emptyTitle="Nenhuma sessão informada"
        emptyDetail="O backend respondeu sem nenhuma sessão administrativa ativa."
        [skeletonRows]="5"
        (retry)="reload()"
      >
        <hub-table>
          <table>
            <caption class="sessions__caption">
              A revogação só se confirma quando o backend responde. A lista é sempre relida do
              servidor depois de cada revogação.
            </caption>
            <thead>
              <tr>
                <th scope="col">Sessão</th>
                <th scope="col">Situação</th>
                <th scope="col">Criada</th>
                <th scope="col">Último acesso</th>
                <th scope="col">Expira</th>
                <th scope="col">Origem</th>
                <th scope="col">Dispositivo</th>
                <th scope="col" class="sessions__colAction">Ação</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.id) {
                <tr [attr.data-current]="row.current ? '' : null">
                  <td>
                    <div class="sessions__idCell">
                      <span class="sessions__id" [attr.data-short]="row.short">{{ row.short }}</span>
                      <hub-copy [value]="row.id" label="Copiar" />
                    </div>
                  </td>
                  <td>
                    @if (row.current) {
                      <span class="sessions__flag sessions__flag--current">Sessão atual</span>
                    } @else {
                      <span class="sessions__flag">Outra sessão</span>
                    }
                  </td>
                  <td class="sessions__time">{{ row.createdAt }}</td>
                  <td class="sessions__time">
                    {{ row.lastSeenAt }}
                    <span class="sessions__rel">{{ row.lastSeenRelative }}</span>
                  </td>
                  <td class="sessions__time">
                    {{ row.expiresAt }}
                    <span class="sessions__rel">{{ row.expiresRelative }}</span>
                  </td>
                  <td>
                    <span class="sessions__mono">{{ row.ip }}</span>
                    <span class="sessions__rel">{{ row.location }}</span>
                  </td>
                  <td class="sessions__device">{{ row.device }}</td>
                  <td class="sessions__colAction">
                    @if (row.current) {
                      <span class="sessions__hold">Encerre pela saída da plataforma</span>
                    } @else {
                      <button
                        hub-button
                        variant="danger"
                        size="sm"
                        type="button"
                        [loading]="busyId() === row.id"
                        [disabled]="busyId() !== null || bulkBusy()"
                        (click)="askRevoke(row)"
                      >
                        Revogar
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </hub-table>
      </hub-state>

      <p class="sessions__authority">{{ authorityNotice }}</p>
    </hub-page>
  `,
})
export class SecuritySessions implements OnDestroy {
  private readonly service = inject(SecurityService);
  private readonly confirm = inject(SecurityConfirmService);
  private readonly notifications = inject(NotificationStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  protected readonly resource = this.service.sessionsResource();
  protected readonly busyId = signal<string | null>(null);
  protected readonly bulkBusy = signal(false);

  protected readonly authorityNotice = BACKEND_IS_THE_ONLY_AUTHORITY;
  protected readonly secrecyNotice = NOTHING_SECRET_IS_RENDERED;

  protected readonly rows = computed<readonly SessionRow[]>(() =>
    (this.resource.data() ?? []).map(toRow),
  );

  protected readonly revocableIds = computed<readonly string[]>(() =>
    this.rows()
      .filter((row) => !row.current)
      .map((row) => row.id),
  );

  protected readonly isEmpty = computed(() => this.rows().length === 0);

  constructor() {
    effect(() => {
      const rows = this.rows();
      if (rows.length === 0) return;
      this.teardown.raf(() => {
        const host = this.host.nativeElement;
        reveal(Array.from(host.querySelectorAll('tbody tr')), { y: 10, stagger: 0.04 });
        for (const element of Array.from(host.querySelectorAll<HTMLElement>('[data-short]'))) {
          const text = element.dataset['short'];
          if (text === undefined) continue;
          scramble(element, text, { duration: 620 });
        }
      });
    });

    this.teardown.onDispose(() => killMotion(this.host.nativeElement));
  }

  protected reload(): void {
    this.resource.reload();
  }

  protected askRevoke(row: SessionRow): void {
    if (row.current) return;
    this.confirm
      .ask(
        confirmRequest({
          title: 'Revogar esta sessão?',
          message:
            'A sessão deixa de ser aceita assim que o backend confirmar a revogação. Esta ação não pode ser desfeita.',
          detail: `Sessão ${row.short} · último acesso ${row.lastSeenAt} · origem ${row.ip}`,
          confirmLabel: 'Revogar sessão',
        }),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((accepted) => {
        if (!accepted) return;
        this.revokeOne(row);
      });
  }

  protected askRevokeOthers(): void {
    const ids = this.revocableIds();
    if (ids.length === 0) return;
    this.confirm
      .ask(
        confirmRequest({
          title: 'Revogar todas as outras sessões?',
          message:
            'Todas as sessões administrativas, exceto a que você está usando agora, deixam de ser aceitas assim que o backend confirmar cada revogação.',
          detail: `${ids.length} sessão(ões) serão revogadas. A sessão atual permanece ativa.`,
          confirmLabel: `Revogar ${ids.length} sessão(ões)`,
        }),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((accepted) => {
        if (!accepted) return;
        this.revokeMany(ids);
      });
  }

  private revokeOne(row: SessionRow): void {
    this.busyId.set(row.id);
    this.service
      .revokeSession(row.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busyId.set(null);
          this.notifications.push({
            tone: 'success',
            title: 'Sessão revogada pelo backend',
            detail: `Sessão ${row.short}. A lista foi relida do servidor.`,
          });
          this.resource.reload();
        },
        error: (error: unknown) => {
          this.busyId.set(null);
          this.report(error);
          this.resource.reload();
        },
      });
  }

  private revokeMany(ids: readonly string[]): void {
    this.bulkBusy.set(true);
    this.service
      .revokeSessions(ids)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (count) => {
          this.bulkBusy.set(false);
          this.notifications.push({
            tone: 'success',
            title: 'Revogação concluída pelo backend',
            detail: `${count} sessão(ões) revogada(s). A lista foi relida do servidor.`,
          });
          this.resource.reload();
        },
        error: (error: unknown) => {
          this.bulkBusy.set(false);
          this.report(error);
          this.resource.reload();
        },
      });
  }

  private report(error: unknown): void {
    reportSecurityFailure(
      this.notifications,
      error,
      'Falha ao revogar sessão',
      'O backend não confirmou a operação. A lista permanece como o servidor informa.',
    );
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
  }
}
