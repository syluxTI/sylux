import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Teardown } from '../../../../../core/teardown';
import { countTo, killMotion, reveal, scramble } from '../../../../core';
import {
  HubButton,
  HubCard,
  HubCopy,
  HubMetric,
  HubNumberPipe,
  HubPage,
  HubRelativePipe,
  HubSparkline,
  HubState,
  HubStatusPill,
  HubToolbar,
} from '../../../../shared';
import {
  LOOPGATE_TRAILER_STATUS_LABELS,
  LoopgatePlatform,
  LoopgateTrailerStatus,
  clickSeriesValues,
  platformLabel,
} from '../../loopgate.model';
import { LoopgateService } from '../../loopgate.service';

const TRAILER_ORDER: readonly LoopgateTrailerStatus[] = ['READY', 'PENDING', 'FAILED'];

@Component({
  selector: 'hub-loopgate-visao-geral',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HubPage,
    HubToolbar,
    HubState,
    HubCard,
    HubMetric,
    HubSparkline,
    HubStatusPill,
    HubCopy,
    HubButton,
    HubNumberPipe,
    HubRelativePipe,
  ],
  styleUrl: './visao-geral.scss',
  template: `
    <hub-page
      eyebrow="Loopgate"
      title="Visão geral"
      subtitle="Estado da integração e os números reais de perfis, links e cliques."
    >
      <ng-container hub-page-actions>
        <button hub-button variant="line" size="sm" (click)="resource.reload()">Recarregar</button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          @if (status(); as service) {
            <hub-status-pill
              [state]="service.state"
              label="API Loopgate"
              [detail]="service.detail ?? ''"
              [latencyMs]="service.latencyMs"
            />
          }
        </ng-container>
        <ng-container hub-toolbar-end>
          @if (loadedAt(); as moment) {
            <span class="vg__stamp">Leitura {{ moment | hubRelative }}</span>
          }
        </ng-container>
      </hub-toolbar>

      <hub-state
        [state]="resource.state()"
        [error]="resource.error()"
        [empty]="empty()"
        emptyTitle="Nenhum perfil publicado"
        emptyDetail="O Loopgate está conectado, mas ainda não existe perfil, link ou clique registrado."
        label="Resumo do Loopgate"
        [skeletonRows]="4"
        (retry)="resource.reload()"
      >
        @if (data(); as overview) {
          <div class="vg" #scope>
            <section class="vg__headline" data-card>
              <p class="vg__headlineLabel">Cliques registrados</p>
              <p class="vg__headlineValue" #clicksFigure>0</p>
              <p class="vg__headlineHint">
                Eventos da tabela de cliques do Loopgate, um registro por toque em telinha ativa.
              </p>
            </section>

            <div class="vg__metrics">
              <hub-metric
                data-card
                label="Perfis"
                [value]="overview.profiles.total"
                hint="Endereços únicos cadastrados"
              />
              <hub-metric
                data-card
                label="Perfis publicados"
                [value]="overview.profiles.published"
                hint="Visíveis no endereço público"
              />
              <hub-metric
                data-card
                label="Links"
                [value]="overview.links.total"
                hint="Telinhas de rede social"
              />
              <hub-metric
                data-card
                label="Links ativos"
                [value]="overview.links.active"
                hint="Entregues na página pública"
              />
              <hub-metric
                data-card
                label="Visualizações"
                [value]="overview.views"
                hint="Aberturas de página pública"
              />
              <hub-metric
                data-card
                label="Capas automáticas"
                [value]="overview.links.withCover"
                hint="Telinhas com capa ou preview"
              />
            </div>

            <hub-card
              data-card
              title="Cliques por dia"
              subtitle="Série devolvida pela API, sem preenchimento local."
            >
              @if (series().length > 0) {
                <hub-sparkline [points]="series()" [height]="72" tone="cold" />
                <dl class="vg__range">
                  <div>
                    <dt>Primeiro dia</dt>
                    <dd>{{ firstBucket() }}</dd>
                  </div>
                  <div>
                    <dt>Último dia</dt>
                    <dd>{{ lastBucket() }}</dd>
                  </div>
                  <div>
                    <dt>Pico</dt>
                    <dd>{{ peak() | hubNumber }}</dd>
                  </div>
                </dl>
              } @else {
                <p class="vg__none">A API não devolveu série de cliques para este período.</p>
              }
            </hub-card>

            <div class="vg__split">
              <hub-card data-card title="Endereço público" subtitle="Onde os perfis são servidos.">
                @if (overview.publicUrl; as url) {
                  <p class="vg__url" #publicUrl>{{ url }}</p>
                  <hub-copy [value]="url" label="Copiar endereço" />
                } @else {
                  <p class="vg__none">A API não informou o endereço público do Loopgate.</p>
                }
                <div hub-card-footer>
                  <a hub-button variant="ghost" size="sm" routerLink="../dominios">Ver domínios</a>
                </div>
              </hub-card>

              <hub-card data-card title="Trailers" subtitle="Roteiros gerados para as telinhas.">
                @if (trailers().length > 0) {
                  <ul class="vg__list">
                    @for (row of trailers(); track row.status) {
                      <li>
                        <span class="vg__listLabel">{{ row.label }}</span>
                        <span class="vg__listValue">{{ row.total | hubNumber }}</span>
                      </li>
                    }
                  </ul>
                } @else {
                  <p class="vg__none">Nenhum trailer registrado.</p>
                }
                <ng-container hub-card-footer>
                  @if (overview.claudeEnabled !== null) {
                    <span class="vg__stamp">
                      Geração por modelo: {{ overview.claudeEnabled ? 'configurada' : 'não configurada' }}
                    </span>
                  }
                </ng-container>
              </hub-card>
            </div>

            @if (overview.topPlatforms.length > 0) {
              <hub-card
                data-card
                title="Plataformas com mais links"
                subtitle="Agregação por plataforma devolvida pela API."
              >
                <ul class="vg__list">
                  @for (usage of overview.topPlatforms; track usage.platform) {
                    <li>
                      <span class="vg__listLabel">{{ label(usage.platform) }}</span>
                      <span class="vg__listValue">
                        {{ usage.links | hubNumber }} · {{ usage.clicks | hubNumber }} cliques
                      </span>
                    </li>
                  }
                </ul>
                <div hub-card-footer>
                  <a hub-button variant="ghost" size="sm" routerLink="../links">Abrir links</a>
                </div>
              </hub-card>
            }
          </div>
        }
      </hub-state>
    </hub-page>
  `,
})
export class LoopgateVisaoGeral implements OnDestroy {
  private readonly service = inject(LoopgateService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  protected readonly resource = this.service.overviewResource();

  private readonly scope = viewChild<ElementRef<HTMLElement>>('scope');
  private readonly clicksFigure = viewChild<ElementRef<HTMLElement>>('clicksFigure');
  private readonly publicUrl = viewChild<ElementRef<HTMLElement>>('publicUrl');

  protected readonly data = this.resource.data;
  protected readonly loadedAt = this.resource.loadedAt;

  protected readonly status = computed(() => this.data()?.status ?? null);

  protected readonly series = computed(() => {
    const overview = this.data();
    if (overview === null) return [] as readonly number[];
    return clickSeriesValues(overview.clicksSeries);
  });

  protected readonly firstBucket = computed(() => {
    const overview = this.data();
    if (overview === null || overview.clicksSeries.length === 0) return '—';
    return overview.clicksSeries[0].date;
  });

  protected readonly lastBucket = computed(() => {
    const overview = this.data();
    if (overview === null || overview.clicksSeries.length === 0) return '—';
    return overview.clicksSeries[overview.clicksSeries.length - 1].date;
  });

  protected readonly peak = computed(() => {
    const points = this.series();
    if (points.length === 0) return 0;
    return points.reduce((max, value) => (value > max ? value : max), points[0]);
  });

  protected readonly trailers = computed(() => {
    const overview = this.data();
    if (overview === null) return [];
    const rows: { status: LoopgateTrailerStatus; label: string; total: number }[] = [];
    for (const status of TRAILER_ORDER) {
      const total = overview.trailersByStatus[status];
      if (total === undefined) continue;
      rows.push({ status, label: LOOPGATE_TRAILER_STATUS_LABELS[status], total });
    }
    return rows;
  });

  protected readonly empty = computed(() => {
    const overview = this.data();
    if (overview === null) return false;
    return (
      overview.profiles.total === 0 && overview.links.total === 0 && overview.clicks.total === 0
    );
  });

  constructor() {
    effect(() => {
      if (this.resource.state() !== 'ready') return;
      const overview = this.data();
      if (overview === null) return;
      this.teardown.raf(() => this.animate(overview.clicks.total, overview.publicUrl));
    });
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
    killMotion(this.host.nativeElement);
  }

  protected label(platform: LoopgatePlatform): string {
    return platformLabel(platform);
  }

  private animate(clicks: number, url: string | null): void {
    const scope = this.scope()?.nativeElement;
    if (scope !== undefined) {
      const cards = Array.from(scope.querySelectorAll<HTMLElement>('[data-card]'));
      reveal(cards, { stagger: 0.055, y: 22 });
    }

    const figure = this.clicksFigure()?.nativeElement;
    if (figure !== undefined) countTo(figure, clicks);

    const urlEl = this.publicUrl()?.nativeElement;
    if (urlEl !== undefined && url !== null) scramble(urlEl, url);
  }
}
