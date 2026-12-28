import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
} from '@angular/core';
import {
  HubButton,
  HubCard,
  HubMetric,
  HubPage,
  HubState,
  HubToolbar,
  formatDateTime,
  formatDuration,
  formatNumber,
  formatRelative,
} from '../../../shared';
import { countTo, killMotion, pulse, reveal } from '../../../core';
import { LoadState } from '../../../core/http/load-state';
import { Teardown } from '../../../../core/teardown';
import {
  BACKEND_IS_THE_ONLY_AUTHORITY,
  RATE_LIMIT_NEAR_THRESHOLD,
  RateLimitLevel,
  RateLimitRule,
  SECURITY_NO_DATA,
  rateLimitView,
} from '../security.model';
import { SecurityService } from '../security.service';

interface RateLimitRow {
  readonly route: string;
  readonly window: string;
  readonly limit: string;
  readonly used: string;
  readonly remaining: string;
  readonly blocked: string;
  readonly resetsAt: string;
  readonly resetsRelative: string;
  readonly percent: number | null;
  readonly level: RateLimitLevel;
  readonly measured: boolean;
}

const LEVEL_LABELS: Readonly<Record<RateLimitLevel, string>> = {
  unknown: 'Consumo não informado',
  calm: 'Dentro da janela',
  near: 'Próximo do teto',
  over: 'Teto atingido',
};

function toRow(rule: RateLimitRule): RateLimitRow {
  const view = rateLimitView(rule);
  return {
    route: rule.route,
    window: formatDuration(rule.windowSeconds * 1000),
    limit: formatNumber(rule.limit),
    used: rule.used === null ? SECURITY_NO_DATA : formatNumber(rule.used),
    remaining: view.remaining === null ? SECURITY_NO_DATA : formatNumber(view.remaining),
    blocked: rule.blocked === null ? SECURITY_NO_DATA : formatNumber(rule.blocked),
    resetsAt: rule.resetsAt === null ? SECURITY_NO_DATA : formatDateTime(rule.resetsAt, true),
    resetsRelative: rule.resetsAt === null ? '' : formatRelative(rule.resetsAt),
    percent: view.percent,
    level: view.level,
    measured: view.measured,
  };
}

@Component({
  selector: 'hub-security-rate-limits',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HubPage, HubToolbar, HubState, HubCard, HubMetric, HubButton],
  styleUrl: './security-rate-limits.scss',
  template: `
    <hub-page
      eyebrow="Segurança"
      title="Rate limiting"
      subtitle="Estado real do limitador por rota, conforme medido e informado pelo backend."
    >
      <ng-container hub-page-actions>
        <button hub-button variant="ghost" size="sm" type="button" (click)="reload()">
          Recarregar
        </button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <span class="limits__tally">
            {{ rows().length }} rota(s) · {{ measuredCount() }} com consumo medido
          </span>
        </ng-container>
        <ng-container hub-toolbar-end>
          <span class="limits__note">
            Barras são desenhadas apenas com consumo e limite reais. Sem consumo informado, nenhuma
            barra é exibida.
          </span>
        </ng-container>
      </hub-toolbar>

      <hub-state
        label="Rate limiting"
        [state]="resource.state()"
        [error]="resource.error()"
        [empty]="isEmpty()"
        emptyTitle="Nenhuma regra informada"
        emptyDetail="O backend respondeu sem nenhuma regra de rate limiting."
        [skeletonRows]="6"
        (retry)="reload()"
      >
        <div class="limits__metrics">
          <hub-metric label="Rotas monitoradas" [value]="rows().length" />
          <hub-metric
            label="Rotas com consumo medido"
            [value]="measuredCount()"
            hint="Regras em que o backend informou o campo de consumo"
          />
          <hub-metric
            label="Requisições bloqueadas"
            [value]="blockedTotal()"
            hint="Soma informada pelo backend nas rotas que reportam bloqueios"
          />
          <hub-metric
            label="Rotas próximas do teto"
            [value]="alertCount()"
            [state]="alertState()"
            [hint]="alertHint"
          />
        </div>

        <div class="limits__list">
          @for (row of rows(); track row.route) {
            <hub-card [title]="row.route" [subtitle]="levelLabels[row.level]" [dense]="true">
              <div class="limits__grid">
                <div class="limits__fact">
                  <span class="limits__factLabel">Janela</span>
                  <span class="limits__factValue">{{ row.window }}</span>
                </div>
                <div class="limits__fact">
                  <span class="limits__factLabel">Limite</span>
                  <span class="limits__factValue">{{ row.limit }}</span>
                </div>
                <div class="limits__fact">
                  <span class="limits__factLabel">Consumo</span>
                  <span class="limits__factValue">{{ row.used }}</span>
                </div>
                <div class="limits__fact">
                  <span class="limits__factLabel">Restante</span>
                  <span class="limits__factValue">{{ row.remaining }}</span>
                </div>
                <div class="limits__fact">
                  <span class="limits__factLabel">Bloqueios</span>
                  <span class="limits__factValue">{{ row.blocked }}</span>
                </div>
                <div class="limits__fact">
                  <span class="limits__factLabel">Reset</span>
                  <span class="limits__factValue">{{ row.resetsAt }}</span>
                  @if (row.resetsRelative.length > 0) {
                    <span class="limits__factHint">{{ row.resetsRelative }}</span>
                  }
                </div>
              </div>

              @if (row.measured && row.percent !== null) {
                <div class="limits__bar" [attr.data-level]="row.level">
                  <div
                    class="limits__barTrack"
                    role="meter"
                    aria-valuemin="0"
                    aria-valuemax="100"
                    [attr.aria-valuenow]="row.percent"
                    [attr.aria-label]="'Consumo da rota ' + row.route"
                  >
                    <span class="limits__barFill" [style.width.%]="row.percent"></span>
                  </div>
                  <span
                    class="limits__pct"
                    [attr.data-count]="row.percent"
                    [attr.data-pulse]="row.level === 'near' || row.level === 'over' ? '' : null"
                  ></span>
                </div>
              } @else {
                <p class="limits__absent">
                  O backend não informou o consumo desta rota. Nenhuma medição é apresentada.
                </p>
              }
            </hub-card>
          }
        </div>
      </hub-state>

      <p class="limits__authority">{{ authorityNotice }}</p>
    </hub-page>
  `,
})
export class SecurityRateLimits implements OnDestroy {
  private readonly service = inject(SecurityService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  protected readonly levelLabels = LEVEL_LABELS;
  protected readonly authorityNotice = BACKEND_IS_THE_ONLY_AUTHORITY;
  protected readonly alertHint = `Regras com consumo igual ou acima de ${Math.round(RATE_LIMIT_NEAR_THRESHOLD * 100)}% do limite informado`;

  protected readonly resource = this.service.rateLimitsResource();

  protected readonly rows = computed<readonly RateLimitRow[]>(() =>
    (this.resource.data() ?? []).map(toRow),
  );

  protected readonly isEmpty = computed(() => this.rows().length === 0);

  protected readonly measuredCount = computed(
    () => this.rows().filter((row) => row.measured).length,
  );

  protected readonly alertCount = computed(
    () => this.rows().filter((row) => row.level === 'near' || row.level === 'over').length,
  );

  protected readonly alertState = computed<LoadState>(() =>
    this.measuredCount() === 0 ? 'unconfigured' : 'ready',
  );

  protected readonly blockedTotal = computed<number | null>(() => {
    const rules = this.resource.data() ?? [];
    const reported = rules.filter((rule) => rule.blocked !== null);
    if (reported.length === 0) return null;
    return reported.reduce((sum, rule) => sum + (rule.blocked ?? 0), 0);
  });

  constructor() {
    effect(() => {
      const rows = this.rows();
      if (rows.length === 0) return;
      this.teardown.raf(() => {
        const host = this.host.nativeElement;
        reveal(Array.from(host.querySelectorAll('.limits__list > *')), { y: 14, stagger: 0.05 });

        for (const element of Array.from(host.querySelectorAll<HTMLElement>('[data-count]'))) {
          const raw = element.dataset['count'];
          if (raw === undefined) continue;
          const value = Number(raw);
          if (!Number.isFinite(value)) continue;
          countTo(element, value, { from: 0, duration: 980, decimals: 0, suffix: '%' });
          if (element.dataset['pulse'] !== undefined) pulse(element);
        }
      });
    });

    this.teardown.onDispose(() => killMotion(this.host.nativeElement));
  }

  protected reload(): void {
    this.resource.reload();
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
  }
}
