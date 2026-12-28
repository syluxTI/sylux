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
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs/operators';
import { Teardown } from '../../../../../core/teardown';
import {
  NotificationStore,
  Page,
  apiResource,
  killMotion,
  reveal,
  toApiError,
} from '../../../../core';
import {
  HubButton,
  HubCard,
  HubCopy,
  HubDateTimePipe,
  HubInput,
  HubNumberPipe,
  HubPage,
  HubPagination,
  HubRelativePipe,
  HubShortIdPipe,
  HubState,
  HubTable,
  HubToolbar,
} from '../../../../shared';
import { LoopgateActivityTable } from '../../components/activity-table';
import { LoopgateAvatar } from '../../components/lg-avatar';
import { LoopgateSeriesChart, SeriesChartLine } from '../../components/series-chart';
import { accountTone, formatSeconds, placeLabel, safeHttpUrl } from '../../loopgate.format';
import {
  LOOPGATE_ACCOUNT_STATE_LABELS,
  LOOPGATE_PLAN_LABELS,
  LOOPGATE_REFERRAL_STATUS_LABELS,
  LOOPGATE_SOCIAL_KIND_LABELS,
  LOOPGATE_SUBSCRIPTION_STATUS_LABELS,
  LoopgateAccessLocation,
  LoopgateActivityEvent,
  LoopgateReferralPeer,
  LoopgateSocial,
  LoopgateUserDetail,
  linkTitle,
  platformLabel,
  userTitle,
} from '../../loopgate.model';
import { LoopgateService } from '../../loopgate.service';

const REASON_MIN = 5;
const REASON_MAX = 280;
const ACTIVITY_PAGE_SIZE = 25;

@Component({
  selector: 'hub-loopgate-usuario-detalhe',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HubPage,
    HubToolbar,
    HubState,
    HubCard,
    HubTable,
    HubCopy,
    HubButton,
    HubInput,
    HubPagination,
    HubNumberPipe,
    HubDateTimePipe,
    HubRelativePipe,
    HubShortIdPipe,
    LoopgateAvatar,
    LoopgateSeriesChart,
    LoopgateActivityTable,
  ],
  styleUrl: './usuario-detalhe.scss',
  template: `
    <hub-page eyebrow="Loopgate · Usuário" [title]="heading()" [subtitle]="subheading()">
      <ng-container hub-page-actions>
        <a hub-button variant="ghost" size="sm" routerLink="../../usuarios">Voltar</a>
        <button hub-button variant="line" size="sm" (click)="reloadAll()">Recarregar</button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <span class="lg-count">{{ userId() | hubShortId }}</span>
        </ng-container>
        <ng-container hub-toolbar-end>
          @if (detail()?.publicUrl; as url) {
            <hub-copy [value]="url" label="Copiar endereço público" />
          }
        </ng-container>
      </hub-toolbar>

      <hub-state
        [state]="resource.state()"
        [error]="resource.error()"
        label="Detalhe do usuário"
        [skeletonRows]="8"
        (retry)="resource.reload()"
      >
        @if (detail(); as info) {
          <div class="ud" #scope>
            <section class="ud__hero" data-card>
              <lg-avatar size="lg" [url]="info.user.avatarUrl" [label]="title()" />
              <div class="ud__heroText">
                <h2 class="ud__name">{{ title() }}</h2>
                <p class="ud__mail">
                  <span class="mono">{{ info.user.email }}</span>
                  <hub-copy [value]="info.user.email" label="Copiar e-mail" />
                </p>
                <p class="ud__tags">
                  <span class="lg-badge" [attr.data-tone]="tone()">{{ stateLabel() }}</span>
                  @if (info.user.username; as username) {
                    <span class="mono">{{ '@' + username }}</span>
                  }
                  @if (info.user.role === 'ADMIN') {
                    <span class="lg-badge">Administrador</span>
                  }
                  @if (info.isPublished === false) {
                    <span class="lg-badge">Página não publicada</span>
                  }
                </p>
                @if (info.suspendedAt) {
                  <p class="ud__suspended">
                    Desativada em {{ info.suspendedAt | hubDateTime }}
                    @if (info.suspendedReason) {
                      · {{ info.suspendedReason }}
                    }
                  </p>
                }
              </div>

              <div class="ud__heroActions">
                @if (info.user.state === 'active') {
                  @if (!suspending()) {
                    <button hub-button variant="danger" size="sm" type="button" (click)="openSuspend()">
                      Desativar conta
                    </button>
                  }
                } @else if (info.user.state === 'suspended') {
                  <button
                    hub-button
                    variant="solid"
                    size="sm"
                    type="button"
                    [loading]="busy()"
                    (click)="reactivate()"
                  >
                    Reativar conta
                  </button>
                }
              </div>

              @if (suspending()) {
                <form class="lg-confirm ud__confirm" (submit)="confirmSuspend($event)">
                  <p class="lg-confirm__title">
                    Desativar esta conta? O acesso é bloqueado e a página pública sai do ar até a
                    reativação.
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
                    <button hub-button variant="danger" size="sm" type="submit" [loading]="busy()">
                      Desativar conta
                    </button>
                  </div>
                </form>
              }
            </section>

            <div class="ud__grid">
              <section class="ud__figure" data-card>
                <p class="lg-label">Conta criada</p>
                <p class="ud__figureValue">{{ info.user.createdAt | hubDateTime }}</p>
                <p class="ud__figureHint">{{ info.user.createdAt | hubRelative }}</p>
              </section>
              <section class="ud__figure" data-card>
                <p class="lg-label">Último login</p>
                <p class="ud__figureValue">{{ info.user.lastLoginAt | hubDateTime }}</p>
                <p class="ud__figureHint">{{ info.user.lastLoginAt | hubRelative }}</p>
              </section>
              <section class="ud__figure" data-card>
                <p class="lg-label">Último acesso</p>
                <p class="ud__figureValue">{{ info.user.lastSeenAt | hubDateTime }}</p>
                <p class="ud__figureHint">{{ info.user.lastSeenAt | hubRelative }}</p>
              </section>
              <section class="ud__figure" data-card>
                <p class="lg-label">Tempo na plataforma</p>
                <p class="ud__figureValue ud__figureValue--big">{{ seconds(info.usage.totalSeconds) }}</p>
                <p class="ud__figureHint">
                  {{ seconds(info.usage.last7dSeconds) }} em 7 dias · {{ info.usage.activeDays | hubNumber }} dias ativos
                </p>
              </section>
            </div>

            <hub-card data-card title="Conta" [subtitle]="place(info.user)">
              <dl class="ud__facts">
                <div>
                  <dt>E-mail verificado</dt>
                  <dd>{{ info.emailVerified ? 'Sim' : 'Não' }}</dd>
                </div>
                <div>
                  <dt>Login por</dt>
                  <dd>{{ info.providers.length > 0 ? info.providers.join(', ') : '—' }}</dd>
                </div>
                <div>
                  <dt>Plano</dt>
                  <dd>{{ planLabel(info) }}</dd>
                </div>
                <div>
                  <dt>Assinatura</dt>
                  <dd>{{ subscriptionLabel(info) }}</dd>
                </div>
                <div>
                  <dt>Cliques recebidos</dt>
                  <dd class="mono">{{ info.user.clicks | hubNumber }}</dd>
                </div>
                <div>
                  <dt>Visitas à página</dt>
                  <dd class="mono">{{ info.user.views | hubNumber }}</dd>
                </div>
                @if (info.profileId; as profileId) {
                  <div>
                    <dt>Perfil público</dt>
                    <dd><a class="ud__link" [routerLink]="['../../perfis', profileId]">Abrir perfil</a></dd>
                  </div>
                }
                @if (info.deletedAt) {
                  <div>
                    <dt>Excluída em</dt>
                    <dd>{{ info.deletedAt | hubDateTime }}</dd>
                  </div>
                }
              </dl>
              @if (info.headline; as headline) {
                <p class="ud__text">{{ headline }}</p>
              }
              @if (info.bio; as bio) {
                <p class="ud__text">{{ bio }}</p>
              }
            </hub-card>

            <hub-card
              data-card
              title="Redes sociais"
              subtitle="Telinhas e ícones cadastrados pela pessoa. A remoção é definitiva."
              [flush]="true"
            >
              @if (info.socials.length > 0) {
                <hub-table [dense]="true" [sticky]="false">
                  <table>
                    <caption class="sr">Redes sociais do usuário.</caption>
                    <thead>
                      <tr>
                        <th scope="col">Rede</th>
                        <th scope="col">Tipo</th>
                        <th scope="col">Destino</th>
                        <th scope="col" class="num">Cliques</th>
                        <th scope="col">Estado</th>
                        <th scope="col">Criada</th>
                        <th scope="col"><span class="sr">Ações</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (social of info.socials; track social.kind + social.id) {
                        <tr data-row>
                          <th scope="row">
                            <span class="lg-label">{{ platform(social) }}</span>
                            <span class="ud__socialTitle">{{ socialTitle(social) }}</span>
                          </th>
                          <td>{{ kindLabel(social) }}</td>
                          <td class="ud__break">
                            @if (href(social.url); as link) {
                              <a class="ud__link mono" [href]="link" target="_blank" rel="noopener noreferrer">
                                {{ social.url }}
                              </a>
                            } @else {
                              <span class="mono">{{ social.url }}</span>
                            }
                          </td>
                          <td class="num">{{ social.kind === 'link' ? (social.clicks | hubNumber) : '—' }}</td>
                          <td>{{ social.isActive ? 'Ativa' : 'Inativa' }}</td>
                          <td>{{ social.createdAt | hubRelative }}</td>
                          <td class="actions">
                            @if (removingKey() === socialKey(social)) {
                              <span class="ud__inlineConfirm" role="group" aria-label="Confirmar remoção">
                                <span>Remover de vez?</span>
                                <button
                                  hub-button
                                  variant="danger"
                                  size="sm"
                                  type="button"
                                  [loading]="busy()"
                                  (click)="confirmRemove(social)"
                                >
                                  Remover
                                </button>
                                <button
                                  hub-button
                                  variant="ghost"
                                  size="sm"
                                  type="button"
                                  [disabled]="busy()"
                                  (click)="removingKey.set(null)"
                                >
                                  Cancelar
                                </button>
                              </span>
                            } @else {
                              <button
                                hub-button
                                variant="ghost"
                                size="sm"
                                type="button"
                                [disabled]="busy()"
                                (click)="removingKey.set(socialKey(social))"
                              >
                                Remover
                              </button>
                            }
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </hub-table>
              } @else {
                <p class="lg-none ud__pad">Nenhuma rede social cadastrada.</p>
              }
            </hub-card>

            <hub-card data-card title="Tempo na plataforma" subtitle="Tempo ativo por dia nos últimos 30 dias.">
              @if (usageLines().length > 0) {
                <lg-series-chart
                  [labels]="usageLabels()"
                  [lines]="usageLines()"
                  [height]="180"
                  [format]="secondsFormat"
                />
              } @else {
                <p class="lg-none">Ainda não há tempo de uso registrado.</p>
              }
            </hub-card>

            <div class="ud__pair">
              <hub-card data-card title="Cliques" subtitle="Cliques por dia nas redes desta pessoa.">
                @if (clickLines().length > 0) {
                  <lg-series-chart [labels]="clickLabels()" [lines]="clickLines()" [height]="150" />
                } @else {
                  <p class="lg-none">Sem cliques no período.</p>
                }
              </hub-card>
              <hub-card data-card title="Visitas" subtitle="Visitas por dia à página pública.">
                @if (visitLines().length > 0) {
                  <lg-series-chart [labels]="visitLabels()" [lines]="visitLines()" [height]="150" />
                } @else {
                  <p class="lg-none">Sem visitas no período.</p>
                }
              </hub-card>
            </div>

            <hub-card
              data-card
              title="Locais de acesso"
              subtitle="Do primeiro acesso até o mais recente, por localização aproximada do IP."
              [flush]="true"
            >
              @if (info.locations.length > 0) {
                <hub-table [dense]="true" [sticky]="false">
                  <table>
                    <caption class="sr">Locais de onde a conta foi acessada.</caption>
                    <thead>
                      <tr>
                        <th scope="col">Local</th>
                        <th scope="col">Primeiro acesso</th>
                        <th scope="col">Último acesso</th>
                        <th scope="col" class="num">Acessos</th>
                        <th scope="col" class="num">Coordenadas</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (location of info.locations; track location.id) {
                        <tr data-row>
                          <th scope="row">{{ place(location) }}</th>
                          <td>{{ location.firstSeenAt | hubDateTime }}</td>
                          <td>
                            {{ location.lastSeenAt | hubDateTime }}
                            <span class="ud__ago">{{ location.lastSeenAt | hubRelative }}</span>
                          </td>
                          <td class="num">{{ location.hits | hubNumber }}</td>
                          <td class="num">{{ coords(location) }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </hub-table>
              } @else {
                <p class="lg-none ud__pad">Nenhum local registrado ainda.</p>
              }
            </hub-card>

            <hub-card data-card title="Indicações" subtitle="Quem trouxe esta pessoa e quem ela trouxe.">
              <div class="ud__refs">
                <div>
                  <p class="lg-label">Entrou por convite de</p>
                  @if (info.invitedBy; as peer) {
                    <a class="lg-who ud__peer" [routerLink]="['../../usuarios', peer.userId]">
                      <lg-avatar [url]="peer.avatarUrl" [label]="peerTitle(peer)" />
                      <span class="lg-who__text">
                        <span class="lg-who__name">{{ peerTitle(peer) }}</span>
                        <span class="lg-who__sub">{{ referralLabel(peer) }} · {{ peer.at | hubRelative }}</span>
                      </span>
                    </a>
                  } @else {
                    <p class="lg-none">Entrou sem convite.</p>
                  }
                </div>
                <div>
                  <p class="lg-label">Convidou ({{ info.invited.length | hubNumber }})</p>
                  @if (info.invited.length > 0) {
                    <ul class="ud__peers">
                      @for (peer of info.invited; track peer.userId) {
                        <li>
                          <a class="lg-who ud__peer" [routerLink]="['../../usuarios', peer.userId]">
                            <lg-avatar [url]="peer.avatarUrl" [label]="peerTitle(peer)" />
                            <span class="lg-who__text">
                              <span class="lg-who__name">{{ peerTitle(peer) }}</span>
                              <span class="lg-who__sub">{{ referralLabel(peer) }} · {{ peer.at | hubRelative }}</span>
                            </span>
                          </a>
                        </li>
                      }
                    </ul>
                  } @else {
                    <p class="lg-none">Ainda não convidou ninguém.</p>
                  }
                </div>
              </div>
            </hub-card>

            <hub-card
              data-card
              title="Registro de atividade"
              subtitle="Ações feitas no aplicativo, da mais recente para a mais antiga."
              [flush]="true"
            >
              <hub-state
                [state]="activity.state()"
                [error]="activity.error()"
                [empty]="activityEmpty()"
                emptyTitle="Sem atividade registrada"
                emptyDetail="As ações desta conta aparecem aqui conforme forem acontecendo."
                label="Atividade do usuário"
                [skeletonRows]="5"
                (retry)="activity.reload()"
              >
                <lg-activity-table [events]="activityItems()" />
                <div class="ud__pad">
                  <hub-pagination
                    [page]="activityPage()"
                    [pageSize]="activityPageSize()"
                    [total]="activityTotal()"
                    (pageChange)="activityPage.set($event)"
                    (pageSizeChange)="onActivityPageSize($event)"
                  />
                </div>
              </hub-state>
            </hub-card>
          </div>
        }
      </hub-state>
    </hub-page>
  `,
})
export class LoopgateUsuarioDetalhe implements OnDestroy {
  private readonly service = inject(LoopgateService);
  private readonly route = inject(ActivatedRoute);
  private readonly notifications = inject(NotificationStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();
  private animatedFor: string | null = null;

  protected readonly reasonMin = REASON_MIN;
  protected readonly reasonMax = REASON_MAX;
  protected readonly secondsFormat = (value: number): string => formatSeconds(value);

  protected readonly userId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('id') ?? '' },
  );

  protected readonly busy = signal(false);
  protected readonly suspending = signal(false);
  protected readonly reason = signal('');
  protected readonly reasonError = signal<string | null>(null);
  protected readonly removingKey = signal<string | null>(null);

  protected readonly activityPage = signal(1);
  protected readonly activityPageSize = signal(ACTIVITY_PAGE_SIZE);

  private readonly scope = viewChild<ElementRef<HTMLElement>>('scope');
  private readonly reasonInput = viewChild<ElementRef<HTMLInputElement>>('reasonInput');

  protected readonly resource = this.service.userResource(() => untracked(this.userId));
  protected readonly activity = apiResource<Page<LoopgateActivityEvent>>(
    () =>
      this.service.fetchUserActivity(
        untracked(this.userId),
        untracked(() => ({
          page: this.activityPage(),
          pageSize: this.activityPageSize(),
          search: '',
        })),
      ),
    { auto: false },
  );

  protected readonly detail = this.resource.data;

  protected readonly title = computed(() => {
    const info = this.detail();
    return info === null ? 'Usuário' : userTitle(info.user);
  });

  protected readonly heading = computed(() => this.title());

  protected readonly subheading = computed(() => {
    const info = this.detail();
    if (info === null) return 'Conta, redes sociais, uso e registro de atividade.';
    return `${info.user.email} · ${info.socials.length} redes · ${info.locations.length} locais de acesso.`;
  });

  protected readonly tone = computed(() => accountTone(this.detail()?.user.state ?? 'active'));
  protected readonly stateLabel = computed(
    () => LOOPGATE_ACCOUNT_STATE_LABELS[this.detail()?.user.state ?? 'active'],
  );

  protected readonly usageLabels = computed(() => (this.detail()?.usage.series ?? []).map((b) => b.date));
  protected readonly usageLines = computed<readonly SeriesChartLine[]>(() => {
    const series = this.detail()?.usage.series ?? [];
    if (series.length === 0) return [];
    return [{ key: 'tempo', label: 'Tempo ativo', color: '#6fb6ff', values: series.map((b) => b.seconds) }];
  });

  protected readonly clickLabels = computed(() => (this.detail()?.clicksSeries ?? []).map((b) => b.date));
  protected readonly clickLines = computed<readonly SeriesChartLine[]>(() => {
    const series = this.detail()?.clicksSeries ?? [];
    if (series.length === 0) return [];
    return [{ key: 'cliques', label: 'Cliques', color: '#f2c14e', values: series.map((b) => b.clicks) }];
  });

  protected readonly visitLabels = computed(() => (this.detail()?.visitsSeries ?? []).map((b) => b.date));
  protected readonly visitLines = computed<readonly SeriesChartLine[]>(() => {
    const series = this.detail()?.visitsSeries ?? [];
    if (series.length === 0) return [];
    return [{ key: 'visitas', label: 'Visitas', color: '#5fd3a0', values: series.map((b) => b.visits) }];
  });

  protected readonly activityItems = computed(() => this.activity.data()?.items ?? []);
  protected readonly activityTotal = computed(() => this.activity.data()?.total ?? 0);
  protected readonly activityEmpty = computed(
    () => this.activity.state() === 'ready' && this.activityItems().length === 0,
  );

  constructor() {
    effect(() => {
      const id = this.userId();
      if (id.length === 0) return;
      untracked(() => {
        this.cancelSuspend();
        this.removingKey.set(null);
        this.activityPage.set(1);
      });
      this.resource.reload();
    });

    effect(() => {
      if (this.userId().length === 0) return;
      this.activityPage();
      this.activityPageSize();
      this.activity.reload();
    });

    effect(() => {
      if (this.resource.state() !== 'ready') return;
      const info = this.detail();
      if (info === null || this.animatedFor === info.user.id) return;
      this.animatedFor = info.user.id;
      this.teardown.raf(() => this.animate());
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

  protected reloadAll(): void {
    this.resource.reload();
    this.activity.reload();
  }

  protected seconds(value: number): string {
    return formatSeconds(value);
  }

  protected place(place: { city: string | null; region?: string | null; country: string | null }): string {
    return placeLabel(place);
  }

  protected coords(location: LoopgateAccessLocation): string {
    if (location.latitude === null || location.longitude === null) return '—';
    return `${location.latitude.toFixed(2)}, ${location.longitude.toFixed(2)}`;
  }

  protected planLabel(info: LoopgateUserDetail): string {
    return info.user.plan === null ? '—' : LOOPGATE_PLAN_LABELS[info.user.plan];
  }

  protected subscriptionLabel(info: LoopgateUserDetail): string {
    const status = info.user.subscriptionStatus;
    return status === null ? '—' : LOOPGATE_SUBSCRIPTION_STATUS_LABELS[status];
  }

  protected platform(social: LoopgateSocial): string {
    return platformLabel(social.platform);
  }

  protected socialTitle(social: LoopgateSocial): string {
    return linkTitle(social);
  }

  protected kindLabel(social: LoopgateSocial): string {
    return LOOPGATE_SOCIAL_KIND_LABELS[social.kind];
  }

  protected socialKey(social: LoopgateSocial): string {
    return `${social.kind}:${social.id}`;
  }

  protected href(url: string): string | null {
    return safeHttpUrl(url);
  }

  protected peerTitle(peer: LoopgateReferralPeer): string {
    if (peer.name !== null && peer.name.length > 0) return peer.name;
    if (peer.username !== null && peer.username.length > 0) return `@${peer.username}`;
    return peer.userId.slice(0, 8);
  }

  protected referralLabel(peer: LoopgateReferralPeer): string {
    return LOOPGATE_REFERRAL_STATUS_LABELS[peer.status] ?? peer.status;
  }

  protected onActivityPageSize(size: number): void {
    this.activityPageSize.set(size);
    this.activityPage.set(1);
  }

  protected openSuspend(): void {
    this.suspending.set(true);
    this.reason.set('');
    this.reasonError.set(null);
  }

  protected cancelSuspend(): void {
    this.suspending.set(false);
    this.reason.set('');
    this.reasonError.set(null);
  }

  protected onReason(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    this.reason.set(target.value);
    if (this.reasonError() !== null) this.reasonError.set(null);
  }

  protected confirmSuspend(event: Event): void {
    event.preventDefault();
    if (this.busy()) return;
    const reason = this.reason().trim();
    if (reason.length < REASON_MIN) {
      this.reasonError.set(`Descreva o motivo com pelo menos ${REASON_MIN} caracteres.`);
      return;
    }
    this.busy.set(true);
    this.service
      .suspendUser(this.userId(), reason)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.busy.set(false);
          this.cancelSuspend();
          this.resource.set(updated);
          this.activity.reload();
          this.notifications.push({ tone: 'success', title: 'Conta desativada' });
        },
        error: (cause: unknown) => {
          this.busy.set(false);
          this.reasonError.set(toApiError(cause).message);
        },
      });
  }

  protected reactivate(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.service
      .reactivateUser(this.userId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.busy.set(false);
          this.resource.set(updated);
          this.activity.reload();
          this.notifications.push({ tone: 'success', title: 'Conta reativada' });
        },
        error: (cause: unknown) => {
          this.busy.set(false);
          this.notifications.fromError(toApiError(cause));
        },
      });
  }

  protected confirmRemove(social: LoopgateSocial): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.service
      .removeSocial(this.userId(), social.kind, social.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.removingKey.set(null);
          this.notifications.push({
            tone: 'success',
            title: 'Rede social removida',
            detail: `${platformLabel(social.platform)} · ${linkTitle(social)}`,
          });
          this.reloadAll();
        },
        error: (cause: unknown) => {
          this.busy.set(false);
          this.notifications.fromError(toApiError(cause));
        },
      });
  }

  private animate(): void {
    const scope = this.scope()?.nativeElement;
    if (scope === undefined) return;
    const cards = Array.from(scope.querySelectorAll<HTMLElement>('[data-card]'));
    reveal(cards, { stagger: 0.05, y: 20 });
  }
}
