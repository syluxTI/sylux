import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Teardown } from '../../../../core/teardown';
import { killMotion, reveal } from '../../../core';
import {
  HubButton,
  HubCard,
  HubField,
  HubInput,
  HubPage,
  HubSelect,
  HubState,
  HubToggle,
  HubToolbar,
  formatDateTime,
  formatTime,
} from '../../../shared';
import {
  BACKOFF_STRATEGIES,
  BACKOFF_STRATEGY_LABELS,
  BackoffStrategy,
  LOG_LEVELS,
  LOG_LEVEL_LABELS,
  LogLevel,
  ObservabilitySettings,
  ProcessingSettings,
  allAbsent,
} from '../settings.model';
import { SettingsService } from '../settings.service';
import {
  TextualField,
  absenceHint,
  choiceField,
  fieldGroup,
  numberField,
  readControlValue,
  toggleField,
} from '../settings-form';
import { confirmSave } from '../settings-motion';

@Component({
  selector: 'hub-settings-processamento',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HubPage,
    HubToolbar,
    HubState,
    HubCard,
    HubField,
    HubInput,
    HubSelect,
    HubToggle,
    HubButton,
  ],
  styleUrl: '../section.scss',
  template: `
    <hub-page
      eyebrow="Configurações"
      title="Processamento e observabilidade"
      subtitle="Concorrência do worker, tentativas e backoff do outbox transacional, nível de log e amostragem de rastros."
    >
      <ng-container hub-page-actions>
        <button hub-button variant="ghost" size="sm" type="button" (click)="recarregar()">
          Recarregar
        </button>
        <button
          hub-button
          variant="solid"
          size="sm"
          type="button"
          [loading]="saving()"
          [disabled]="!podeSalvar()"
          (click)="salvar()"
        >
          Salvar
        </button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <span class="sform__route">GET /v1/settings · PUT /v1/settings</span>
        </ng-container>
        <ng-container hub-toolbar-end>
          <span class="sform__stamp">{{ carimbo() }}</span>
          <span class="sform__saved" #saved>{{ marcaSalvo() }}</span>
        </ng-container>
      </hub-toolbar>

      <hub-state
        [state]="state()"
        [error]="error()"
        [empty]="vazio()"
        emptyTitle="A API respondeu sem corpo de configuração"
        emptyDetail="GET /v1/settings devolveu um corpo que não descreve configuração alguma. Nenhuma concorrência nem política de retentativa é presumida."
        label="processamento assíncrono"
        (retry)="recarregar()"
      >
        <form class="sform" (submit)="enviar($event)">
          @if (ausente()) {
            <p class="sform__absent">
              O backend respondeu, mas não informou os grupos de processamento e observabilidade. Os
              campos abaixo estão vazios porque a configuração não foi carregada.
            </p>
          }

          <div class="sform__group" #group>
            <hub-card title="Worker" subtitle="Consumo da fila do outbox transacional.">
              <div class="sform__fields">
                <hub-field
                  label="Concorrência"
                  for="proc-concorrencia"
                  [hint]="dica(concorrencia.loaded(), 'Goroutines simultâneas, de 1 a 512')"
                  [error]="concorrencia.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="proc-concorrencia"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="concorrencia.text()"
                    (input)="texto(concorrencia, $event)"
                    (blur)="concorrencia.touch()"
                  />
                </hub-field>

                <hub-field
                  label="Tamanho do lote"
                  for="proc-lote"
                  [hint]="dica(lote.loaded(), 'Mensagens lidas por ciclo, de 1 a 1000')"
                  [error]="lote.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="proc-lote"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="lote.text()"
                    (input)="texto(lote, $event)"
                    (blur)="lote.touch()"
                  />
                </hub-field>
              </div>
            </hub-card>
          </div>

          <div class="sform__group" #group>
            <hub-card
              title="Tentativas e backoff"
              subtitle="O que acontece quando a entrega falha."
            >
              <div class="sform__fields">
                <hub-field
                  label="Tentativas máximas"
                  for="proc-tentativas"
                  [hint]="dica(tentativas.loaded(), 'Inclui a primeira entrega, de 1 a 50')"
                  [error]="tentativas.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="proc-tentativas"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="tentativas.text()"
                    (input)="texto(tentativas, $event)"
                    (blur)="tentativas.touch()"
                  />
                </hub-field>

                <hub-field
                  label="Estratégia de backoff"
                  for="proc-backoff"
                  [hint]="dica(backoff.loaded(), 'Fixo, linear ou exponencial')"
                  [error]="backoff.visibleError() ?? ''"
                >
                  <select
                    hubSelect
                    id="proc-backoff"
                    (change)="texto(backoff, $event)"
                    (blur)="backoff.touch()"
                  >
                    <option value="" [selected]="backoff.text() === ''">não definida</option>
                    @for (opcao of estrategias; track opcao) {
                      <option [value]="opcao" [selected]="backoff.text() === opcao">
                        {{ rotuloBackoff(opcao) }}
                      </option>
                    }
                  </select>
                </hub-field>

                <hub-field
                  label="Intervalo base"
                  for="proc-backoff-base"
                  [hint]="dica(backoffBase.loaded(), 'Segundos, de 1 a 3600')"
                  [error]="backoffBase.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="proc-backoff-base"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="backoffBase.text()"
                    (input)="texto(backoffBase, $event)"
                    (blur)="backoffBase.touch()"
                  />
                </hub-field>

                <hub-field
                  label="Intervalo máximo"
                  for="proc-backoff-max"
                  [hint]="dica(backoffMax.loaded(), 'Segundos, de 1 a 86400')"
                  [error]="backoffMax.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="proc-backoff-max"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="backoffMax.text()"
                    (input)="texto(backoffMax, $event)"
                    (blur)="backoffMax.touch()"
                  />
                </hub-field>
              </div>

              <p class="sform__hint">{{ coerencia() }}</p>
            </hub-card>
          </div>

          <div class="sform__group" #group>
            <hub-card title="Observabilidade" subtitle="Nível de log e amostragem de rastros.">
              <div class="sform__fields">
                <hub-field
                  label="Nível de log"
                  for="proc-log"
                  [hint]="dica(nivelLog.loaded(), 'Vale para toda a API')"
                  [error]="nivelLog.visibleError() ?? ''"
                >
                  <select
                    hubSelect
                    id="proc-log"
                    (change)="texto(nivelLog, $event)"
                    (blur)="nivelLog.touch()"
                  >
                    <option value="" [selected]="nivelLog.text() === ''">não definido</option>
                    @for (opcao of niveis; track opcao) {
                      <option [value]="opcao" [selected]="nivelLog.text() === opcao">
                        {{ rotuloNivel(opcao) }}
                      </option>
                    }
                  </select>
                </hub-field>

                <hub-field
                  label="Amostragem de rastros"
                  for="proc-amostragem"
                  [hint]="dica(amostragem.loaded(), 'Fração entre 0 e 1, por exemplo 0.1')"
                  [error]="amostragem.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="proc-amostragem"
                    type="text"
                    inputmode="decimal"
                    autocomplete="off"
                    [value]="amostragem.text()"
                    (input)="texto(amostragem, $event)"
                    (blur)="amostragem.touch()"
                  />
                </hub-field>

                <hub-toggle [(checked)]="metricas.checked" label="Expor métricas do processo" />
              </div>
            </hub-card>
          </div>

          <p class="sform__note">
            A validação desta tela é conveniência do cliente: faixa numérica e coerência aparente
            entre intervalo base e máximo. A decisão é sempre do backend — concorrência,
            retentativas e amostragem só passam a valer quando PUT /settings confirma.
          </p>
        </form>
      </hub-state>
    </hub-page>
  `,
})
export class SettingsProcessamento implements AfterViewInit, OnDestroy {
  private readonly settings = inject(SettingsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  private readonly groups = viewChildren<ElementRef<HTMLElement>>('group');
  private readonly savedMark = viewChild<ElementRef<HTMLElement>>('saved');

  protected readonly estrategias = BACKOFF_STRATEGIES;
  protected readonly niveis = LOG_LEVELS;
  protected readonly dica = absenceHint;

  protected readonly concorrencia = numberField({ min: 1, max: 512 });
  protected readonly lote = numberField({ min: 1, max: 1000 });
  protected readonly tentativas = numberField({ min: 1, max: 50 });
  protected readonly backoff = choiceField<BackoffStrategy>(BACKOFF_STRATEGIES);
  protected readonly backoffBase = numberField({ min: 1, max: 3600 });
  protected readonly backoffMax = numberField({ min: 1, max: 86400 });
  protected readonly nivelLog = choiceField<LogLevel>(LOG_LEVELS);
  protected readonly amostragem = numberField({ min: 0, max: 1, integer: false });
  protected readonly metricas = toggleField();

  private readonly group = fieldGroup([
    this.concorrencia,
    this.lote,
    this.tentativas,
    this.backoff,
    this.backoffBase,
    this.backoffMax,
    this.nivelLog,
    this.amostragem,
    this.metricas,
  ]);

  protected readonly state = this.settings.resource.state;
  protected readonly error = this.settings.resource.error;
  protected readonly saving = this.settings.saving;

  protected readonly vazio = computed(
    () => this.settings.resource.state() === 'ready' && this.settings.resource.data() === null,
  );

  protected readonly ausente = computed(() => {
    const dados = this.settings.settings();
    if (dados === null) return false;
    const proc = dados.processing;
    const obs = dados.observability;
    if (proc === null && obs === null) return this.settings.resource.state() === 'ready';
    return allAbsent([
      proc?.workerConcurrency,
      proc?.maxAttempts,
      proc?.backoffStrategy,
      proc?.backoffBaseSeconds,
      proc?.backoffMaxSeconds,
      proc?.outboxBatchSize,
      obs?.logLevel,
      obs?.tracingSampleRate,
      obs?.metricsEnabled,
    ]);
  });

  protected readonly coerencia = computed<string>(() => {
    const base = this.backoffBase.value();
    const max = this.backoffMax.value();
    if (base === null || max === null) {
      return 'Informe intervalo base e máximo para que o cliente possa compará-los. Valor ausente não é comparado.';
    }
    if (base > max) {
      return `Intervalo base de ${base}s é maior que o máximo de ${max}s. O backend decide se aceita a combinação.`;
    }
    return `Intervalo base de ${base}s dentro do máximo de ${max}s.`;
  });

  protected readonly podeSalvar = computed(
    () => !this.settings.saving() && this.group.dirty() && this.group.valid(),
  );

  protected readonly carimbo = computed(() => {
    const updatedAt = this.settings.updatedAt();
    if (updatedAt === null) return 'sem data de alteração informada';
    const by = this.settings.updatedBy();
    return by === null
      ? `alterado em ${formatDateTime(updatedAt)}`
      : `alterado em ${formatDateTime(updatedAt)} por ${by}`;
  });

  protected readonly marcaSalvo = computed(() => {
    const savedAt = this.settings.savedAt();
    if (savedAt === null) return 'sem gravação nesta sessão';
    return `gravado às ${formatTime(savedAt, true)}`;
  });

  constructor() {
    effect(() => {
      const dados = this.settings.settings();
      untracked(() => this.aplicar(dados?.processing ?? null, dados?.observability ?? null));
    });
  }

  ngAfterViewInit(): void {
    const elements = this.groups().map((ref) => ref.nativeElement);
    if (elements.length > 0) reveal(elements, { y: 16, stagger: 0.08 });
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
    killMotion(this.host.nativeElement);
  }

  protected rotuloBackoff(value: BackoffStrategy): string {
    return BACKOFF_STRATEGY_LABELS[value];
  }

  protected rotuloNivel(value: LogLevel): string {
    return LOG_LEVEL_LABELS[value];
  }

  protected texto(field: TextualField, event: Event): void {
    field.text.set(readControlValue(event));
  }

  protected recarregar(): void {
    this.settings.reload();
  }

  protected enviar(event: Event): void {
    event.preventDefault();
    this.salvar();
  }

  protected salvar(): void {
    this.group.touchAll();
    if (!this.group.valid() || this.settings.saving()) return;

    const processing: ProcessingSettings = {
      workerConcurrency: this.concorrencia.value(),
      maxAttempts: this.tentativas.value(),
      backoffStrategy: this.backoff.value(),
      backoffBaseSeconds: this.backoffBase.value(),
      backoffMaxSeconds: this.backoffMax.value(),
      outboxBatchSize: this.lote.value(),
    };

    const observability: ObservabilitySettings = {
      logLevel: this.nivelLog.value(),
      tracingSampleRate: this.amostragem.value(),
      metricsEnabled: this.metricas.value(),
    };

    this.settings
      .save({ processing, observability })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const mark = this.savedMark()?.nativeElement;
          if (mark !== undefined) confirmSave(mark);
        },
        error: () => undefined,
      });
  }

  private aplicar(proc: ProcessingSettings | null, obs: ObservabilitySettings | null): void {
    this.concorrencia.reset(proc?.workerConcurrency ?? null);
    this.lote.reset(proc?.outboxBatchSize ?? null);
    this.tentativas.reset(proc?.maxAttempts ?? null);
    this.backoff.reset(proc?.backoffStrategy ?? null);
    this.backoffBase.reset(proc?.backoffBaseSeconds ?? null);
    this.backoffMax.reset(proc?.backoffMaxSeconds ?? null);
    this.nivelLog.reset(obs?.logLevel ?? null);
    this.amostragem.reset(obs?.tracingSampleRate ?? null);
    this.metricas.reset(obs?.metricsEnabled ?? null);
  }
}
