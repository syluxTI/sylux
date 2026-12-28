import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Teardown } from '../../../../../core/teardown';
import { killMotion, reveal } from '../../../../core';
import {
  HubButton,
  HubCard,
  HubMetric,
  HubNumberPipe,
  HubPage,
  HubState,
  HubToolbar,
} from '../../../../shared';
import { LoopgateAvatar } from '../../components/lg-avatar';
import { LoopgateSeriesChart, SeriesChartLine } from '../../components/series-chart';
import { formatSeconds } from '../../loopgate.format';
import {
  LOOPGATE_ANALYTICS_RANGES,
  LoopgatePlatform,
  platformLabel,
} from '../../loopgate.model';
import { LoopgateService } from '../../loopgate.service';

interface Bar {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly note: string;
  readonly ratio: number;
}

const COUNTRY_NAMES =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['pt-BR'], { type: 'region' })
    : null;

function countryName(code: string): string {
  if (COUNTRY_NAMES === null || !/^[A-Za-z]{2}$/.test(code)) return code;
  try {
    return COUNTRY_NAMES.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

function bars<T>(
  rows: readonly T[],
  pick: (row: T) => { key: string; label: string; value: number; note: string },
): readonly Bar[] {
  const mapped = rows.map(pick);
  let max = 0;
  for (const row of mapped) if (row.value > max) max = row.value;
  return mapped.map((row) => ({ ...row, ratio: max > 0 ? row.value / max : 0 }));
}

@Component({
  selector: 'hub-loopgate-analytics',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HubPage,
    HubToolbar,
    HubState,
    HubCard,
    HubMetric,
    HubButton,
    HubNumberPipe,
    LoopgateSeriesChart,
    LoopgateAvatar,
  ],
  styleUrl: './analytics.scss',
  template: `
    <hub-page
      eyebrow="Loopgate"
      title="Analytics"
      subtitle="Visitas na landing page e nas páginas públicas, cliques nas redes e novas contas."
    >
      <ng-container hub-page-actions>
        <button hub-button variant="line" size="sm" (click)="resource.reload()">Recarregar</button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <div class="an__ranges" role="group" aria-label="Período">
            @for (range of ranges; track range.value) {
              <button
                hub-button
                size="sm"
                type="button"
                [variant]="range.value === days() ? 'solid' : 'ghost'"
                [attr.aria-pressed]="range.value === days()"
                (click)="days.set(range.value)"
              >
                {{ range.label }}
              </button>
            }
          </div>
        </ng-container>
        <ng-container hub-toolbar-end>
          <span class="lg-count">Últimos {{ days() }} dias</span>
        </ng-container>
      </hub-toolbar>

      <hub-state
        [state]="resource.state()"
        [error]="resource.error()"
        label="Analytics do Loopgate"
        [skeletonRows]="8"
        (retry)="resource.reload()"
      >
        @if (data(); as info) {
          <div class="an" #scope>
            <div class="an__tiles">
              <hub-metric data-card label="Visitas na landing" [value]="info.totals.landingVisits" />
              <hub-metric data-card label="Visitas nas páginas" [value]="info.totals.profileVisits" />
              <hub-metric data-card label="Cliques nas redes" [value]="info.totals.clicks" />
              <hub-metric data-card label="Novas contas" [value]="info.totals.signups" />
              <hub-metric data-card label="Visitantes únicos" [value]="info.totals.uniqueVisitors" />
              <hub-metric data-card label="Contas ativas" [value]="info.totals.activeUsers" />
              <hub-metric
                data-card
                label="Tempo de uso"
                [value]="seconds(info.totals.activeSeconds)"
                hint="Somado entre todas as contas"
              />
            </div>

            <hub-card data-card title="Evolução diária" subtitle="Passe o cursor para ler um dia; sem cursor, os totais do período.">
              @if (info.series.length > 0) {
                <lg-series-chart [labels]="labels()" [lines]="lines()" [height]="260" [fill]="false" />
              } @else {
                <p class="lg-none">Sem dados no período.</p>
              }
            </hub-card>

            <div class="an__pair">
              <hub-card data-card title="Páginas mais visitadas" subtitle="Visitas e cliques por perfil.">
                @if (info.topProfiles.length > 0) {
                  <ol class="an__profiles">
                    @for (profile of info.topProfiles; track profile.profileId) {
                      <li>
                        <a class="lg-who" [routerLink]="['..', 'usuarios', profile.userId]">
                          <lg-avatar [url]="profile.avatarUrl" [label]="profile.displayName" />
                          <span class="lg-who__text">
                            <span class="lg-who__name">{{ profile.displayName }}</span>
                            <span class="lg-who__sub">{{ '@' + profile.username }}</span>
                          </span>
                        </a>
                        <span class="an__pv">
                          <span class="mono">{{ profile.visits | hubNumber }}</span> visitas ·
                          <span class="mono">{{ profile.clicks | hubNumber }}</span> cliques
                        </span>
                      </li>
                    }
                  </ol>
                } @else {
                  <p class="lg-none">Sem visitas no período.</p>
                }
              </hub-card>

              <hub-card data-card title="Origens" subtitle="De onde vieram as visitas.">
                @if (referrers().length > 0) {
                  <ul class="an__bars">
                    @for (bar of referrers(); track bar.key) {
                      <li>
                        <span class="an__barLabel">{{ bar.label }}</span>
                        <span class="an__barTrack"><i [style.width.%]="bar.ratio * 100"></i></span>
                        <span class="an__barValue">{{ bar.note }}</span>
                      </li>
                    }
                  </ul>
                } @else {
                  <p class="lg-none">Sem origem registrada no período.</p>
                }
              </hub-card>
            </div>

            <div class="an__pair">
              <hub-card data-card title="Países" subtitle="Visitas e contas por país.">
                @if (countries().length > 0) {
                  <ul class="an__bars">
                    @for (bar of countries(); track bar.key) {
                      <li>
                        <span class="an__barLabel">{{ bar.label }}</span>
                        <span class="an__barTrack"><i [style.width.%]="bar.ratio * 100"></i></span>
                        <span class="an__barValue">{{ bar.note }}</span>
                      </li>
                    }
                  </ul>
                } @else {
                  <p class="lg-none">Sem localização registrada no período.</p>
                }
              </hub-card>

              <hub-card data-card title="Redes" subtitle="Cliques por plataforma.">
                @if (platforms().length > 0) {
                  <ul class="an__bars">
                    @for (bar of platforms(); track bar.key) {
                      <li>
                        <span class="an__barLabel">{{ bar.label }}</span>
                        <span class="an__barTrack"><i [style.width.%]="bar.ratio * 100"></i></span>
                        <span class="an__barValue">{{ bar.note }}</span>
                      </li>
                    }
                  </ul>
                } @else {
                  <p class="lg-none">Sem cliques no período.</p>
                }
              </hub-card>
            </div>
          </div>
        }
      </hub-state>
    </hub-page>
  `,
})
export class LoopgateAnalyticsPage implements OnDestroy {
  private readonly service = inject(LoopgateService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();
  private animated = false;

  protected readonly ranges = LOOPGATE_ANALYTICS_RANGES;
  protected readonly days = signal(30);

  private readonly scope = viewChild<ElementRef<HTMLElement>>('scope');

  protected readonly resource = this.service.analyticsResource(() => untracked(this.days));
  protected readonly data = this.resource.data;

  protected readonly labels = computed(() => (this.data()?.series ?? []).map((b) => b.date));

  protected readonly lines = computed<readonly SeriesChartLine[]>(() => {
    const series = this.data()?.series ?? [];
    return [
      { key: 'landing', label: 'Visitas na landing', color: '#6fb6ff', values: series.map((b) => b.landingVisits) },
      { key: 'paginas', label: 'Visitas nas páginas', color: '#5fd3a0', values: series.map((b) => b.profileVisits) },
      { key: 'cliques', label: 'Cliques', color: '#f2c14e', values: series.map((b) => b.clicks) },
      { key: 'contas', label: 'Novas contas', color: '#f0786a', values: series.map((b) => b.signups) },
    ];
  });

  protected readonly referrers = computed(() =>
    bars(this.data()?.topReferrers ?? [], (row) => ({
      key: row.host,
      label: row.host.length > 0 ? row.host : 'Direto',
      value: row.visits,
      note: this.count(row.visits),
    })),
  );

  protected readonly countries = computed(() =>
    bars(this.data()?.countries ?? [], (row) => ({
      key: row.country,
      label: countryName(row.country),
      value: row.visits,
      note: `${this.count(row.visits)} · ${this.count(row.users)} contas`,
    })),
  );

  protected readonly platforms = computed(() =>
    bars(this.data()?.platforms ?? [], (row) => ({
      key: row.platform,
      label: platformLabel(row.platform as LoopgatePlatform),
      value: row.clicks,
      note: `${this.count(row.clicks)} · ${this.count(row.links)} links`,
    })),
  );

  constructor() {
    effect(() => {
      this.days();
      this.resource.reload();
    });

    effect(() => {
      if (this.resource.state() !== 'ready' || this.data() === null) return;
      if (this.animated) return;
      this.animated = true;
      this.teardown.raf(() => this.animate());
    });
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
    killMotion(this.host.nativeElement);
  }

  protected seconds(value: number): string {
    return formatSeconds(value);
  }

  private count(value: number): string {
    return new Intl.NumberFormat('pt-BR').format(value);
  }

  private animate(): void {
    const scope = this.scope()?.nativeElement;
    if (scope === undefined) return;
    const cards = Array.from(scope.querySelectorAll<HTMLElement>('[data-card]'));
    reveal(cards, { stagger: 0.04, y: 18 });
  }
}
