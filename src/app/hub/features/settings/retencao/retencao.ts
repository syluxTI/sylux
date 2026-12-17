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
  HubState,
  HubToggle,
  HubToolbar,
  formatDateTime,
  formatTime,
} from '../../../shared';
import { RetentionSettings, allAbsent } from '../settings.model';
import { SettingsService } from '../settings.service';
import {
  TextualField,
  absenceHint,
  fieldGroup,
  numberField,
  readControlValue,
  textField,
  toggleField,
} from '../settings-form';
import { confirmSave } from '../settings-motion';

@Component({
  selector: 'hub-settings-retencao',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HubPage, HubToolbar, HubState, HubCard, HubField, HubInput, HubToggle, HubButton],
  styleUrl: '../section.scss',
  template: `
    <hub-page
      eyebrow="Configurações"
      title="Retenção e arquivamento"
      subtitle="Por quanto tempo logs de aplicação e eventos de auditoria permanecem consultáveis, e quando saem para o arquivo frio."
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
        emptyDetail="GET /v1/settings devolveu um corpo que não descreve configuração alguma. Nenhum prazo de retenção é presumido."
        label="política de retenção"
        (retry)="recarregar()"
      >
        <form class="sform" (submit)="enviar($event)">
          @if (ausente()) {
            <p class="sform__absent">
              O backend respondeu, mas não informou o grupo de retenção. Os campos abaixo estão
              vazios porque a configuração não foi carregada — nenhum prazo vigente é conhecido.
            </p>
          }

          <div class="sform__group" #group>
            <hub-card title="Retenção" subtitle="Dias de permanência na base consultável.">
              <div class="sform__fields">
                <hub-field
                  label="Logs de aplicação"
                  for="retencao-logs"
                  [hint]="dica(logs.loaded(), 'Dias, de 1 a 3650')"
                  [error]="logs.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="retencao-logs"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="logs.text()"
                    (input)="texto(logs, $event)"
                    (blur)="logs.touch()"
                  />
                </hub-field>

                <hub-field
                  label="Eventos de auditoria"
                  for="retencao-auditoria"
                  [hint]="
                    dica(auditoria.loaded(), 'Dias, de 1 a 3650 · alimenta GET /audit/events')
                  "
                  [error]="auditoria.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="retencao-auditoria"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="auditoria.text()"
                    (input)="texto(auditoria, $event)"
                    (blur)="auditoria.touch()"
                  />
                </hub-field>
              </div>
            </hub-card>
          </div>

          <div class="sform__group" #group>
            <hub-card title="Arquivamento" subtitle="Destino do que sai da base consultável.">
              <div class="sform__fields">
                <hub-field
                  label="Arquivar após"
                  for="retencao-arquivo"
                  [hint]="dica(arquivarApos.loaded(), 'Dias, de 1 a 3650')"
                  [error]="arquivarApos.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="retencao-arquivo"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="arquivarApos.text()"
                    (input)="texto(arquivarApos, $event)"
                    (blur)="arquivarApos.touch()"
                  />
                </hub-field>

                <hub-field
                  label="Destino do arquivo"
                  for="retencao-destino"
                  [hint]="
                    dica(destino.loaded(), 'Identificador do bucket ou volume usado pelo backend')
                  "
                  [error]="destino.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="retencao-destino"
                    type="text"
                    autocomplete="off"
                    spellcheck="false"
                    [value]="destino.text()"
                    (input)="texto(destino, $event)"
                    (blur)="destino.touch()"
                  />
                </hub-field>

                <hub-toggle
                  [(checked)]="expurgo.checked"
                  label="Expurgar definitivamente após o arquivamento"
                />
                @if (!expurgo.loaded()) {
                  <p class="sform__hint">
                    Este interruptor não foi carregado do backend; ele só é enviado se você mexer
                    nele.
                  </p>
                }
              </div>
            </hub-card>
          </div>

          <div class="sform__group sform__wide" #group>
            <hub-card title="Coerência dos prazos">
              <p class="sform__hint">{{ coerencia() }}</p>
            </hub-card>
          </div>

          <p class="sform__note">
            A validação desta tela é conveniência do cliente: faixa de dias e coerência aparente
            entre arquivamento e retenção. A decisão é sempre do backend — expurgo e arquivamento
            são executados por ele, e PUT /settings pode recusar qualquer combinação.
          </p>
        </form>
      </hub-state>
    </hub-page>
  `,
})
export class SettingsRetencao implements AfterViewInit, OnDestroy {
  private readonly settings = inject(SettingsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  private readonly groups = viewChildren<ElementRef<HTMLElement>>('group');
  private readonly savedMark = viewChild<ElementRef<HTMLElement>>('saved');

  protected readonly dica = absenceHint;

  protected readonly logs = numberField({ min: 1, max: 3650 });
  protected readonly auditoria = numberField({ min: 1, max: 3650 });
  protected readonly arquivarApos = numberField({ min: 1, max: 3650 });
  protected readonly destino = textField({ maxLength: 160 });
  protected readonly expurgo = toggleField();

  private readonly group = fieldGroup([
    this.logs,
    this.auditoria,
    this.arquivarApos,
    this.destino,
    this.expurgo,
  ]);

  protected readonly state = this.settings.resource.state;
  protected readonly error = this.settings.resource.error;
  protected readonly saving = this.settings.saving;

  protected readonly vazio = computed(
    () => this.settings.resource.state() === 'ready' && this.settings.resource.data() === null,
  );

  protected readonly ausente = computed(() => {
    const grupo = this.settings.settings()?.retention ?? null;
    if (grupo === null) return this.settings.resource.state() === 'ready';
    return allAbsent([
      grupo.logRetentionDays,
      grupo.auditRetentionDays,
      grupo.archiveAfterDays,
      grupo.archiveTarget,
      grupo.purgeEnabled,
    ]);
  });

  protected readonly coerencia = computed<string>(() => {
    const arquivar = this.arquivarApos.value();
    const auditoria = this.auditoria.value();
    const logs = this.logs.value();
    if (arquivar === null || (auditoria === null && logs === null)) {
      return 'Informe os prazos para que o cliente possa comparar arquivamento e retenção. Nada é comparado com valor ausente.';
    }
    const menor = Math.min(...[auditoria, logs].filter((v): v is number => v !== null));
    if (arquivar > menor) {
      return `Arquivar após ${arquivar} dias ultrapassa o menor prazo de retenção informado (${menor} dias): o registro sairia da base antes de ser arquivado. O backend decide se aceita.`;
    }
    return `Arquivamento em ${arquivar} dias cabe dentro do menor prazo de retenção informado (${menor} dias).`;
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
      const grupo = this.settings.settings()?.retention ?? null;
      untracked(() => this.aplicar(grupo));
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

    const retention: RetentionSettings = {
      logRetentionDays: this.logs.value(),
      auditRetentionDays: this.auditoria.value(),
      archiveAfterDays: this.arquivarApos.value(),
      archiveTarget: this.destino.value(),
      purgeEnabled: this.expurgo.value(),
    };

    this.settings
      .save({ retention })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const mark = this.savedMark()?.nativeElement;
          if (mark !== undefined) confirmSave(mark);
        },
        error: () => undefined,
      });
  }

  private aplicar(grupo: RetentionSettings | null): void {
    this.logs.reset(grupo?.logRetentionDays ?? null);
    this.auditoria.reset(grupo?.auditRetentionDays ?? null);
    this.arquivarApos.reset(grupo?.archiveAfterDays ?? null);
    this.destino.reset(grupo?.archiveTarget ?? null);
    this.expurgo.reset(grupo?.purgeEnabled ?? null);
  }
}
