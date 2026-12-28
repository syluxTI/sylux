import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs/operators';
import { Teardown } from '../../../../../core/teardown';
import { countTo, killMotion, reveal, scramble } from '../../../../core';
import {
  HubButton,
  HubCard,
  HubCopy,
  HubDateTimePipe,
  HubNumberPipe,
  HubPage,
  HubRelativePipe,
  HubShortIdPipe,
  HubSparkline,
  HubState,
  HubTable,
  HubToolbar,
} from '../../../../shared';
import {
  LOOPGATE_BACKGROUND_STYLE_LABELS,
  LOOPGATE_COVER_TYPE_LABELS,
  LOOPGATE_PLAN_LABELS,
  LOOPGATE_SUBSCRIPTION_STATUS_LABELS,
  LOOPGATE_THEME_LABELS,
  LOOPGATE_TILE_SIZE_LABELS,
  LOOPGATE_TRAILER_STATUS_LABELS,
  LoopgateCoverType,
  LoopgatePlatform,
  LoopgateProfileLink,
  LoopgateTileSize,
  LoopgateTrailerStatus,
  clickSeriesValues,
  linkTitle,
  platformLabel,
} from '../../loopgate.model';
import { LoopgateService } from '../../loopgate.service';

@Component({
  selector: 'hub-loopgate-perfil-detalhe',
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
    HubSparkline,
    HubButton,
    HubNumberPipe,
    HubDateTimePipe,
    HubRelativePipe,
    HubShortIdPipe,
  ],
  styleUrl: './perfil-detalhe.scss',
  template: `
    <hub-page eyebrow="Loopgate · Perfil" [title]="heading()" [subtitle]="subheading()">
      <ng-container hub-page-actions>
        <a hub-button variant="ghost" size="sm" routerLink="../../perfis">Voltar</a>
        <button hub-button variant="line" size="sm" (click)="resource.reload()">Recarregar</button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <span class="pd__id" #idLabel>{{ profileId() | hubShortId }}</span>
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
        [empty]="empty()"
        emptyTitle="Perfil sem conteúdo"
        emptyDetail="A API respondeu, mas este perfil não possui telinhas nem histórico."
        label="Detalhe do perfil"
        [skeletonRows]="6"
        (retry)="resource.reload()"
      >
        @if (detail(); as info) {
          <div class="pd" #scope>
            <hub-card data-card title="Identidade" [subtitle]="info.profile.displayName">
              <dl class="pd__facts">
                <div>
                  <dt>Username</dt>
                  <dd class="mono" #slug>{{ '@' + info.profile.username }}</dd>
                </div>
                <div>
                  <dt>Estado</dt>
                  <dd>{{ info.profile.isPublished ? 'Publicado' : 'Não publicado' }}</dd>
                </div>
                <div>
                  <dt>Tema</dt>
                  <dd>{{ themeLabel(info.profile.theme) }}</dd>
                </div>
                <div>
                  <dt>Cor de destaque</dt>
                  <dd class="mono">
                    <span class="pd__swatch" [style.background]="info.profile.accentColor"></span>
                    {{ info.profile.accentColor }}
                  </dd>
                </div>
                <div>
                  <dt>Criado</dt>
                  <dd>{{ info.profile.createdAt | hubDateTime }}</dd>
                </div>
                <div>
                  <dt>Atualizado</dt>
                  <dd>{{ info.profile.updatedAt | hubRelative }}</dd>
                </div>
              </dl>

              @if (info.profile.headline; as headline) {
                <p class="pd__text">{{ headline }}</p>
              }
              @if (info.bio; as bio) {
                <p class="pd__text">{{ bio }}</p>
              }
              @if (info.tasteNotes; as notes) {
                <p class="pd__note">{{ notes }}</p>
              }
            </hub-card>

            <div class="pd__grid">
              <section class="pd__figure" data-card>
                <p class="pd__figureLabel">Cliques</p>
                <p class="pd__figureValue" #clicksFigure>0</p>
              </section>
              <section class="pd__figure" data-card>
                <p class="pd__figureLabel">Visualizações</p>
                <p class="pd__figureValue" #viewsFigure>0</p>
              </section>
              <section class="pd__figure" data-card>
                <p class="pd__figureLabel">Telinhas ativas</p>
                <p class="pd__figureValue">
                  {{ info.profile.activeLinkCount | hubNumber }}/{{ info.profile.linkCount | hubNumber }}
                </p>
              </section>
            </div>

            @if (info.background; as background) {
              <hub-card data-card title="Fundo" [subtitle]="backgroundLabel(background.style)">
                <dl class="pd__facts">
                  <div>
                    <dt>Cores</dt>
                    <dd class="mono">{{ background.colors.join(' · ') }}</dd>
                  </div>
                  <div>
                    <dt>Escurecimento</dt>
                    <dd class="mono">{{ background.overlay | hubNumber: 2 }}</dd>
                  </div>
                  @if (background.angle !== null) {
                    <div>
                      <dt>Ângulo</dt>
                      <dd class="mono">{{ background.angle | hubNumber }}°</dd>
                    </div>
                  }
                  @if (background.imageUrl; as image) {
                    <div>
                      <dt>Imagem</dt>
                      <dd class="mono pd__break">{{ image }}</dd>
                    </div>
                  }
                </dl>
              </hub-card>
            }

            <hub-card
              data-card
              title="Telinhas"
              subtitle="Na ordem de posição devolvida pela API."
              [flush]="true"
            >
              @if (info.links.length > 0) {
                <hub-table [dense]="true">
                  <table>
                    <caption class="sr">Telinhas do perfil em ordem de posição.</caption>
                    <thead>
                      <tr>
                        <th scope="col" class="num">#</th>
                        <th scope="col">Plataforma</th>
                        <th scope="col">Destino</th>
                        <th scope="col">Tile</th>
                        <th scope="col">Capa</th>
                        <th scope="col">Trailer</th>
                        <th scope="col" class="num">Cliques</th>
                        <th scope="col">Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (link of info.links; track link.id) {
                        <tr data-row>
                          <td class="num">{{ link.position }}</td>
                          <th scope="row">
                            <span class="pd__platform">{{ label(link.platform) }}</span>
                            <span class="pd__linkTitle">{{ title(link) }}</span>
                          </th>
                          <td class="pd__break">
                            <span class="mono">{{ link.url }}</span>
                            <hub-copy [value]="link.url" label="Copiar URL" />
                          </td>
                          <td>{{ tileLabel(link.tileSize) }}</td>
                          <td>{{ coverLabel(link) }}</td>
                          <td>{{ trailerLabel(link.trailerStatus) }}</td>
                          <td class="num">{{ link.clicks | hubNumber }}</td>
                          <td>{{ link.isActive ? 'Ativa' : 'Inativa' }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </hub-table>
              } @else {
                <p class="pd__none">Este perfil ainda não tem telinhas cadastradas.</p>
              }
            </hub-card>

            <hub-card data-card title="Histórico de cliques" subtitle="Série e eventos reais da API.">
              @if (series().length > 0) {
                <hub-sparkline [points]="series()" [height]="64" tone="cold" />
              } @else {
                <p class="pd__none">A API não devolveu série de cliques para este perfil.</p>
              }

              @if (info.recentClicks.length > 0) {
                <ul class="pd__events">
                  @for (event of info.recentClicks; track event.id) {
                    <li>
                      <span class="mono">{{ event.createdAt | hubDateTime: true }}</span>
                      <span class="pd__eventRef">{{ event.referrer ?? 'sem referrer' }}</span>
                      <span class="mono pd__eventId">{{ event.linkId | hubShortId }}</span>
                    </li>
                  }
                </ul>
              } @else {
                <p class="pd__none">Nenhum evento de clique disponível.</p>
              }
            </hub-card>

            @if (info.account; as account) {
              <hub-card data-card title="Conta" [subtitle]="account.email">
                <dl class="pd__facts">
                  <div>
                    <dt>Papel</dt>
                    <dd>{{ account.role === 'ADMIN' ? 'Administrador' : 'Usuário' }}</dd>
                  </div>
                  <div>
                    <dt>E-mail verificado</dt>
                    <dd>{{ account.emailVerified ? 'Sim' : 'Não' }}</dd>
                  </div>
                  <div>
                    <dt>Último acesso</dt>
                    <dd>{{ account.lastLoginAt | hubRelative }}</dd>
                  </div>
                  <div>
                    <dt>Conta criada</dt>
                    <dd>{{ account.createdAt | hubDateTime }}</dd>
                  </div>
                  @if (account.subscription; as subscription) {
                    <div>
                      <dt>Plano</dt>
                      <dd>{{ planLabel(subscription.plan) }}</dd>
                    </div>
                    <div>
                      <dt>Assinatura</dt>
                      <dd>{{ subscriptionLabel(subscription.status) }}</dd>
                    </div>
                    <div>
                      <dt>Período atual até</dt>
                      <dd>{{ subscription.currentPeriodEnd | hubDateTime }}</dd>
                    </div>
                  }
                </dl>
              </hub-card>
            }
          </div>
        }
      </hub-state>
    </hub-page>
  `,
})
export class LoopgatePerfilDetalhe implements OnDestroy {
  private readonly service = inject(LoopgateService);
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  protected readonly profileId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('id') ?? '' },
  );

  private readonly scope = viewChild<ElementRef<HTMLElement>>('scope');
  private readonly idLabel = viewChild<ElementRef<HTMLElement>>('idLabel');
  private readonly slug = viewChild<ElementRef<HTMLElement>>('slug');
  private readonly clicksFigure = viewChild<ElementRef<HTMLElement>>('clicksFigure');
  private readonly viewsFigure = viewChild<ElementRef<HTMLElement>>('viewsFigure');

  protected readonly resource = this.service.profileResource(() => untracked(this.profileId));

  protected readonly detail = this.resource.data;

  protected readonly heading = computed(() => {
    const info = this.detail();
    return info === null ? 'Perfil' : `@${info.profile.username}`;
  });

  protected readonly subheading = computed(() => {
    const info = this.detail();
    if (info === null) return 'Telinhas e histórico do perfil.';
    return `${info.profile.displayName} · ${info.links.length} telinhas na ordem real.`;
  });

  protected readonly series = computed(() => {
    const info = this.detail();
    if (info === null) return [] as readonly number[];
    return clickSeriesValues(info.clicksSeries);
  });

  protected readonly empty = computed(() => {
    const info = this.detail();
    if (info === null) return false;
    return info.links.length === 0 && info.recentClicks.length === 0 && info.clicksSeries.length === 0;
  });

  constructor() {
    effect(() => {
      this.profileId();
      this.resource.reload();
    });

    effect(() => {
      if (this.resource.state() !== 'ready') return;
      const info = this.detail();
      if (info === null) return;
      this.teardown.raf(() => this.animate(info.profile.clicks, info.profile.views, info.profile.username));
    });

    effect(() => {
      const id = this.profileId();
      if (id.length === 0) return;
      const el = this.idLabel()?.nativeElement;
      if (el === undefined) return;
      const text = el.textContent;
      if (text === null) return;
      this.teardown.raf(() => scramble(el, text.trim(), { duration: 620 }));
    });
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
    killMotion(this.host.nativeElement);
  }

  protected label(platform: LoopgatePlatform): string {
    return platformLabel(platform);
  }

  protected title(link: LoopgateProfileLink): string {
    return linkTitle(link);
  }

  protected themeLabel(theme: keyof typeof LOOPGATE_THEME_LABELS): string {
    return LOOPGATE_THEME_LABELS[theme];
  }

  protected tileLabel(size: LoopgateTileSize): string {
    return LOOPGATE_TILE_SIZE_LABELS[size];
  }

  protected backgroundLabel(style: keyof typeof LOOPGATE_BACKGROUND_STYLE_LABELS): string {
    return LOOPGATE_BACKGROUND_STYLE_LABELS[style];
  }

  protected planLabel(plan: keyof typeof LOOPGATE_PLAN_LABELS): string {
    return LOOPGATE_PLAN_LABELS[plan];
  }

  protected subscriptionLabel(status: keyof typeof LOOPGATE_SUBSCRIPTION_STATUS_LABELS): string {
    return LOOPGATE_SUBSCRIPTION_STATUS_LABELS[status];
  }

  protected trailerLabel(status: LoopgateTrailerStatus | null): string {
    return status === null ? '—' : LOOPGATE_TRAILER_STATUS_LABELS[status];
  }

  protected coverLabel(link: LoopgateProfileLink): string {
    if (link.coverUrl !== null) return this.coverTypeLabel(link.coverType);
    if (link.autoCoverUrl !== null) {
      const type = link.autoCoverType === null ? link.coverType : link.autoCoverType;
      const source = link.autoCoverSource === null ? 'automática' : link.autoCoverSource;
      return `${this.coverTypeLabel(type)} · ${source}`;
    }
    return '—';
  }

  private coverTypeLabel(type: LoopgateCoverType): string {
    return LOOPGATE_COVER_TYPE_LABELS[type];
  }

  private animate(clicks: number, views: number, username: string): void {
    const scope = this.scope()?.nativeElement;
    if (scope !== undefined) {
      const cards = Array.from(scope.querySelectorAll<HTMLElement>('[data-card]'));
      reveal(cards, { stagger: 0.06, y: 20 });
      const rows = Array.from(scope.querySelectorAll<HTMLElement>('[data-row]'));
      reveal(rows, { stagger: 0.03, y: 12, duration: 0.5, delay: 0.12 });
    }

    const clicksEl = this.clicksFigure()?.nativeElement;
    if (clicksEl !== undefined) countTo(clicksEl, clicks);

    const viewsEl = this.viewsFigure()?.nativeElement;
    if (viewsEl !== undefined) countTo(viewsEl, views);

    const slugEl = this.slug()?.nativeElement;
    if (slugEl !== undefined) scramble(slugEl, `@${username}`, { duration: 640 });
  }
}
