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
import { Teardown } from '../../../../core/teardown';
import { countTo, killMotion, prefersReducedMotion, reveal, scramble } from '../../../core';
import {
  HubButton,
  HubCard,
  HubDateTimePipe,
  HubMetric,
  HubPage,
  HubRelativePipe,
  HubState,
  HubStatusPill,
  HubToolbar,
} from '../../../shared';
import {
  AQUILES_ACTOR_LABELS,
  AQUILES_INTEGRATION_LABELS,
  AquilesCounts,
  AquilesOverview,
  AquilesTimelineEvent,
} from '../aquiles.model';
import { AquilesService } from '../aquiles.service';

@Component({
  selector: 'hub-aquiles-visao-geral',
  imports: [
    HubPage,
    HubToolbar,
    HubState,
    HubCard,
    HubMetric,
    HubStatusPill,
    HubButton,
    HubDateTimePipe,
    HubRelativePipe,
  ],
  template: `
    <hub-page
      eyebrow="AquilesCRM"
      title="Visão geral"
      subtitle="Estado da integração com o CRM e o volume real de registros que ele responde."
    >
      <ng-container hub-page-actions>
        <button hub-button variant="line" size="sm" type="button" (click)="res.reload()">
          Atualizar
        </button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <hub-status-pill
            [state]="integrationState()"
            [label]="integrationLabel()"
            [detail]="integrationDetail()"
            [latencyMs]="latency()"
          />
        </ng-container>
        <ng-container hub-toolbar-end>
          <span class="vg__stamp" #stamp>{{ stampText() }}</span>
        </ng-container>
      </hub-toolbar>

      <hub-state
        [state]="res.state()"
        [error]="res.error()"
        [empty]="empty()"
        emptyTitle="Sem resumo do AquilesCRM"
        emptyDetail="A API respondeu sem contagens. Verifique a integração do produto."
        label="resumo do AquilesCRM"
        [skeletonRows]="4"
        (retry)="res.reload()"
      >
        <div class="vg">
          @if (counts(); as c) {
            <div class="vg__metrics" #metrics>
              <hub-metric label="Contatos" [value]="c.contatos" hint="Pessoas cadastradas" />
              <hub-metric label="Empresas" [value]="c.empresas" hint="Contas do CRM" />
              <hub-metric
                label="Negócios abertos"
                [value]="c.negociosAbertos"
                hint="Em funil, sem fechamento"
              />
              <hub-metric label="Negócios ganhos" [value]="c.negociosGanhos" hint="Fechados com ganho" />
              <hub-metric label="Negócios perdidos" [value]="c.negociosPerdidos" hint="Fechados com perda" />
              <hub-metric
                label="Atividades pendentes"
                [value]="c.atividadesPendentes"
                hint="Tarefas, ligações, reuniões"
              />
              <hub-metric label="Funis ativos" [value]="c.funisAtivos" />
              <hub-metric label="Usuários ativos" [value]="c.usuariosAtivos" />
            </div>
          }

          <div class="vg__grid">
            <hub-card title="Integração" subtitle="O que a API do hub informou do produto">
              <dl class="vg__facts">
                <div class="vg__fact">
                  <dt>Situação</dt>
                  <dd>{{ situationLabel() }}</dd>
                </div>
                <div class="vg__fact">
                  <dt>Instância</dt>
                  <dd class="vg__mono" #instance></dd>
                </div>
                <div class="vg__fact">
                  <dt>Versão</dt>
                  <dd class="vg__mono">{{ data()?.versao ?? '—' }}</dd>
                </div>
                <div class="vg__fact">
                  <dt>Última sincronização</dt>
                  <dd>
                    @if (data()?.ultimaSincronizacaoEm; as em) {
                      <span class="vg__mono">{{ em | hubDateTime }}</span>
                      <span class="vg__rel">{{ em | hubRelative }}</span>
                    } @else {
                      —
                    }
                  </dd>
                </div>
                <div class="vg__fact">
                  <dt>Verificado em</dt>
                  <dd>
                    @if (data()?.integracao?.checkedAt; as em) {
                      <span class="vg__mono">{{ em | hubDateTime }}</span>
                    } @else {
                      —
                    }
                  </dd>
                </div>
              </dl>
            </hub-card>

            <hub-card title="Carteira" subtitle="Total de registros sob gestão">
              <p class="vg__total" #total aria-live="polite"></p>
              <p class="vg__total-label">contatos, empresas e negócios</p>
            </hub-card>
          </div>

          <hub-card title="Atividade recente" subtitle="Últimos eventos registrados pelo CRM">
            @if (recent().length === 0) {
              <p class="vg__none">
                Nenhum evento recente foi devolvido pela API para este produto.
              </p>
            } @else {
              <ul class="vg__feed" #feed>
                @for (event of recent(); track event.id) {
                  <li class="vg__event">
                    <span class="vg__event-actor">{{ actorLabel(event) }}</span>
                    <span class="vg__event-summary">{{ event.resumo }}</span>
                    <span class="vg__event-action vg__mono">{{ event.acao }}</span>
                    <time class="vg__event-time vg__mono" [attr.datetime]="event.criadoEm">
                      {{ event.criadoEm | hubRelative }}
                    </time>
                  </li>
                }
              </ul>
            }
          </hub-card>
        </div>
      </hub-state>
    </hub-page>
  `,
  styleUrl: './visao-geral.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AquilesVisaoGeral implements OnDestroy {
  private readonly service = inject(AquilesService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  private readonly metrics = viewChild<ElementRef<HTMLElement>>('metrics');
  private readonly feed = viewChild<ElementRef<HTMLElement>>('feed');
  private readonly total = viewChild<ElementRef<HTMLElement>>('total');
  private readonly instance = viewChild<ElementRef<HTMLElement>>('instance');

  readonly res = this.service.overviewResource();

  readonly data = computed<AquilesOverview | null>(() => this.res.data());
  readonly counts = computed<AquilesCounts | null>(() => this.res.data()?.contagens ?? null);
  readonly recent = computed<readonly AquilesTimelineEvent[]>(
    () => this.res.data()?.recentes ?? [],
  );

  readonly empty = computed(() => {
    const value = this.res.data();
    return value === null || (value.contagens === null && value.recentes.length === 0);
  });

  readonly integrationState = computed(() => this.res.data()?.integracao.state ?? 'unconfigured');
  readonly latency = computed(() => this.res.data()?.integracao.latencyMs ?? null);
  readonly integrationDetail = computed(() => this.res.data()?.integracao.detail ?? '');
  readonly integrationLabel = computed(() => 'AquilesCRM');

  readonly situationLabel = computed(() => {
    const situation = this.res.data()?.situacao ?? null;
    return situation === null ? '—' : AQUILES_INTEGRATION_LABELS[situation];
  });

  readonly stampText = computed(() => {
    const loaded = this.res.loadedAt();
    if (loaded === null) return 'sem leitura';
    return new Date(loaded).toISOString();
  });

  readonly totalRecords = computed(() => {
    const c = this.counts();
    if (c === null) return 0;
    return (
      c.contatos + c.empresas + c.negociosAbertos + c.negociosGanhos + c.negociosPerdidos
    );
  });

  constructor() {
    effect(() => {
      const value = this.res.data();
      if (value === null) return;
      const total = this.totalRecords();
      const instance = value.instancia;
      this.teardown.raf(() => this.play(total, instance));
    });
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
    killMotion(this.host.nativeElement);
  }

  actorLabel(event: AquilesTimelineEvent): string {
    const actor = AQUILES_ACTOR_LABELS[event.tipoAtor];
    return event.atorDescricao === null ? actor : `${actor} · ${event.atorDescricao}`;
  }

  private play(total: number, instance: string | null): void {
    const reduced = prefersReducedMotion();
    const text = instance ?? '—';

    const totalEl = this.total();
    if (totalEl !== undefined) {
      if (reduced || total === 0) totalEl.nativeElement.textContent = String(total);
      else countTo(totalEl.nativeElement, total, { duration: 900 });
    }

    const instanceEl = this.instance();
    if (instanceEl !== undefined) {
      if (reduced) instanceEl.nativeElement.textContent = text;
      else scramble(instanceEl.nativeElement, text, { duration: 700 });
    }

    if (reduced) return;

    const metricsHost = this.metrics();
    if (metricsHost !== undefined) {
      reveal(Array.from(metricsHost.nativeElement.children), { y: 12, stagger: 0.05 });
    }

    const feed = this.feed();
    if (feed !== undefined) {
      reveal(Array.from(feed.nativeElement.children), { y: 10, stagger: 0.04, delay: 0.1 });
    }
  }
}
