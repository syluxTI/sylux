import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Teardown } from '../../../../core/teardown';
import { killMotion, prefersReducedMotion, reveal, scramble } from '../../../core';
import {
  HubButton,
  HubCard,
  HubMetric,
  HubPage,
  HubState,
  HubTable,
  HubToolbar,
  formatCurrencyBRL,
} from '../../../shared';
import {
  AQUILES_STAGE_KIND_LABELS,
  AQUILES_VISIBILITY_LABELS,
  AquilesPipeline,
  AquilesStage,
  pipelineDealCount,
} from '../aquiles.model';
import { AquilesService } from '../aquiles.service';

@Component({
  selector: 'hub-aquiles-pipelines',
  imports: [
    HubPage,
    HubToolbar,
    HubState,
    HubCard,
    HubTable,
    HubMetric,
    HubButton,
  ],
  template: `
    <hub-page
      eyebrow="AquilesCRM"
      title="Pipelines"
      subtitle="Funis por setor e as etapas que compõem a jornada: Marketing, Comercial e Customer Success."
    >
      <ng-container hub-page-actions>
        <button hub-button variant="line" size="sm" type="button" (click)="res.reload()">
          Atualizar
        </button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <label class="pipes__filter">
            <input type="checkbox" [checked]="onlyActive()" (change)="toggleActive($event)" />
            <span>Só funis ativos</span>
          </label>
          <label class="pipes__filter">
            <input type="checkbox" [checked]="onlyBase()" (change)="toggleBase($event)" />
            <span>Só funis-base</span>
          </label>
        </ng-container>
        <ng-container hub-toolbar-end>
          <span class="pipes__count">{{ visible().length }} de {{ all().length }} funis</span>
        </ng-container>
      </hub-toolbar>

      <hub-state
        [state]="res.state()"
        [error]="res.error()"
        [empty]="empty()"
        emptyTitle="Nenhum pipeline encontrado"
        emptyDetail="O AquilesCRM não devolveu funis para os filtros atuais."
        label="pipelines do AquilesCRM"
        [skeletonRows]="5"
        (retry)="res.reload()"
      >
        <div class="pipes" #list>
          @for (pipeline of visible(); track pipeline.id) {
            <hub-card [title]="pipeline.nome" [subtitle]="sectorLine(pipeline)">
              <ng-container hub-card-actions>
                <span class="pipes__tag">{{ visibilityLabel(pipeline) }}</span>
                @if (pipeline.base) {
                  <span class="pipes__tag pipes__tag--base">Funil-base</span>
                }
                @if (!pipeline.ativo) {
                  <span class="pipes__tag pipes__tag--off">Arquivado</span>
                }
              </ng-container>

              @if (pipeline.metricas; as m) {
                <div class="pipes__metrics">
                  <hub-metric label="Criados" [value]="m.negociosCriados" />
                  <hub-metric label="Abertos" [value]="m.negociosAbertos" />
                  <hub-metric label="Ganhos" [value]="m.negociosGanhos" />
                  <hub-metric label="Perdidos" [value]="m.negociosPerdidos" />
                  @if (m.taxaDeGanho !== null) {
                    <hub-metric
                      label="Taxa de ganho"
                      [value]="m.taxaDeGanho"
                      unit="%"
                      [decimals]="1"
                    />
                  }
                  @if (m.cicloMedioDias !== null) {
                    <hub-metric
                      label="Ciclo médio"
                      [value]="m.cicloMedioDias"
                      unit="dias"
                      [decimals]="1"
                    />
                  }
                  <hub-metric label="Parados" [value]="m.parados" hint="Acima do prazo da etapa" />
                </div>
              }

              <hub-table [dense]="true">
                <table>
                  <caption class="pipes__caption">
                    Etapas de
                    {{
                      pipeline.nome
                    }}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col" class="pipes__num">#</th>
                      <th scope="col">Etapa</th>
                      <th scope="col">Tipo</th>
                      <th scope="col">Chave</th>
                      <th scope="col" class="pipes__num">Prazo</th>
                      <th scope="col" class="pipes__num">Probabilidade</th>
                      <th scope="col" class="pipes__num">Negócios</th>
                      <th scope="col" class="pipes__num">Valor</th>
                      <th scope="col" class="pipes__num">Parados</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (stage of pipeline.etapas; track stage.id) {
                      <tr>
                        <td class="pipes__num pipes__mono">{{ stage.ordem }}</td>
                        <th scope="row">{{ stage.nome }}</th>
                        <td>{{ stageKind(stage) }}</td>
                        <td class="pipes__mono pipes__key">{{ stage.chave ?? '—' }}</td>
                        <td class="pipes__num pipes__mono">{{ deadline(stage) }}</td>
                        <td class="pipes__num pipes__mono">{{ probability(stage) }}</td>
                        <td class="pipes__num pipes__mono">{{ stage.negociosAtuais ?? '—' }}</td>
                        <td class="pipes__num pipes__mono">{{ money(stage) }}</td>
                        <td class="pipes__num pipes__mono">{{ stage.parados ?? '—' }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </hub-table>

              <ng-container hub-card-footer>
                <span class="pipes__foot">
                  {{ pipeline.etapas.length }} etapas
                  @if (dealCount(pipeline); as count) {
                    · {{ count }} negócios na foto atual
                  }
                </span>
              </ng-container>
            </hub-card>
          }
        </div>
      </hub-state>
    </hub-page>
  `,
  styleUrl: './pipelines.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AquilesPipelines implements OnDestroy {
  private readonly service = inject(AquilesService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  private readonly list = viewChild<ElementRef<HTMLElement>>('list');

  readonly res = this.service.pipelinesResource();

  readonly onlyActive = signal(true);
  readonly onlyBase = signal(false);

  readonly all = computed<readonly AquilesPipeline[]>(() => this.res.data() ?? []);

  readonly visible = computed<readonly AquilesPipeline[]>(() => {
    const active = this.onlyActive();
    const base = this.onlyBase();
    return this.all()
      .filter((pipeline) => (active ? pipeline.ativo : true))
      .filter((pipeline) => (base ? pipeline.base : true))
      .slice()
      .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR'));
  });

  readonly empty = computed(() => this.res.data() !== null && this.visible().length === 0);

  constructor() {
    effect(() => {
      const pipelines = this.visible();
      if (pipelines.length === 0) return;
      this.teardown.raf(() => this.play());
    });
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
    killMotion(this.host.nativeElement);
  }

  sectorLine(pipeline: AquilesPipeline): string {
    const sector = pipeline.nomeSetor ?? pipeline.area;
    return pipeline.descricao === null ? sector : `${sector} · ${pipeline.descricao}`;
  }

  visibilityLabel(pipeline: AquilesPipeline): string {
    return AQUILES_VISIBILITY_LABELS[pipeline.visibilidade];
  }

  stageKind(stage: AquilesStage): string {
    return AQUILES_STAGE_KIND_LABELS[stage.tipo];
  }

  deadline(stage: AquilesStage): string {
    return stage.prazoDias === null ? '—' : `${stage.prazoDias} d`;
  }

  probability(stage: AquilesStage): string {
    return stage.probabilidade === null ? '—' : `${stage.probabilidade}%`;
  }

  money(stage: AquilesStage): string {
    if (stage.valorAtual === null) return '—';
    const value = Number(stage.valorAtual);
    return Number.isFinite(value) ? formatCurrencyBRL(value) : '—';
  }

  dealCount(pipeline: AquilesPipeline): number | null {
    return pipelineDealCount(pipeline);
  }

  toggleActive(event: Event): void {
    this.onlyActive.set((event.target as HTMLInputElement).checked);
  }

  toggleBase(event: Event): void {
    this.onlyBase.set((event.target as HTMLInputElement).checked);
  }

  private play(): void {
    if (prefersReducedMotion()) return;

    const list = this.list();
    if (list === undefined) return;

    reveal(Array.from(list.nativeElement.children), { y: 14, stagger: 0.06 });

    const keys = Array.from(list.nativeElement.querySelectorAll<HTMLElement>('.pipes__key'));
    for (const key of keys) {
      const text = key.textContent ?? '';
      if (text === '' || text === '—') continue;
      scramble(key, text, { duration: 520 });
    }
  }
}
