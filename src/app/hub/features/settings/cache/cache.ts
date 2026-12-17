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
  CACHE_INVALIDATION_POLICIES,
  CACHE_INVALIDATION_POLICY_LABELS,
  CacheInvalidationPolicy,
  CacheSettings,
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
  textField,
  toggleField,
} from '../settings-form';
import { confirmSave } from '../settings-motion';

const TTL_MAX = 86400;
const PREFIX_PATTERN = /^[A-Za-z0-9:_-]+$/;

@Component({
  selector: 'hub-settings-cache',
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
      title="Cache"
      subtitle="Tempo de vida por categoria de informação e política de invalidação. Os valores governam o cache do backend, não o do navegador."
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
        emptyDetail="GET /v1/settings devolveu um corpo que não descreve configuração alguma. Nenhum TTL é sugerido por conta própria."
        label="parâmetros de cache"
        (retry)="recarregar()"
      >
        <form class="sform" (submit)="enviar($event)">
          @if (ausente()) {
            <p class="sform__absent">
              O backend respondeu, mas não informou o grupo de cache. Os campos abaixo estão vazios
              porque a configuração não foi carregada — nenhum TTL vigente é conhecido.
            </p>
          }

          <div class="sform__group sform__wide" #group>
            <hub-card
              title="TTL por categoria"
              subtitle="Segundos. Zero desliga o cache da categoria; o limite aceito pelo cliente é 86400."
            >
              <div class="sform__fields">
                <hub-field
                  label="Configurações"
                  for="cache-ttl-settings"
                  [hint]="dica(ttlSettings.loaded(), 'GET /settings')"
                  [error]="ttlSettings.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="cache-ttl-settings"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="ttlSettings.text()"
                    (input)="texto(ttlSettings, $event)"
                    (blur)="ttlSettings.touch()"
                  />
                </hub-field>

                <hub-field
                  label="Resumo de produtos"
                  for="cache-ttl-produtos"
                  [hint]="dica(ttlProducts.loaded(), 'GET /products/{product}/summary')"
                  [error]="ttlProducts.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="cache-ttl-produtos"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="ttlProducts.text()"
                    (input)="texto(ttlProducts, $event)"
                    (blur)="ttlProducts.touch()"
                  />
                </hub-field>

                <hub-field
                  label="Indicadores do dashboard"
                  for="cache-ttl-dashboard"
                  [hint]="dica(ttlDashboard.loaded(), 'GET /dashboard/overview')"
                  [error]="ttlDashboard.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="cache-ttl-dashboard"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="ttlDashboard.text()"
                    (input)="texto(ttlDashboard, $event)"
                    (blur)="ttlDashboard.touch()"
                  />
                </hub-field>

                <hub-field
                  label="Metadados de integrações"
                  for="cache-ttl-integracoes"
                  [hint]="dica(ttlIntegrations.loaded(), 'GET /integrations')"
                  [error]="ttlIntegrations.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="cache-ttl-integracoes"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="ttlIntegrations.text()"
                    (input)="texto(ttlIntegrations, $event)"
                    (blur)="ttlIntegrations.touch()"
                  />
                </hub-field>
              </div>
            </hub-card>
          </div>

          <div class="sform__group" #group>
            <hub-card title="Invalidação" subtitle="Quando a chave deixa de valer.">
              <div class="sform__fields">
                <hub-field
                  label="Política"
                  for="cache-politica"
                  [hint]="dica(politica.loaded(), 'Aplicada a toda escrita na API')"
                  [error]="politica.visibleError() ?? ''"
                >
                  <select
                    hubSelect
                    id="cache-politica"
                    (change)="texto(politica, $event)"
                    (blur)="politica.touch()"
                  >
                    <option value="" [selected]="politica.text() === ''">não definida</option>
                    @for (opcao of politicas; track opcao) {
                      <option [value]="opcao" [selected]="politica.text() === opcao">
                        {{ rotuloPolitica(opcao) }}
                      </option>
                    }
                  </select>
                </hub-field>

                <hub-toggle
                  [(checked)]="swr.checked"
                  label="Servir valor expirado enquanto revalida"
                />
                @if (!swr.loaded()) {
                  <p class="sform__hint">
                    Este interruptor não foi carregado do backend; ele só é enviado se você mexer
                    nele.
                  </p>
                }
              </div>
            </hub-card>
          </div>

          <div class="sform__group" #group>
            <hub-card title="Chaves" subtitle="Prefixo aplicado a toda chave gravada no Redis.">
              <div class="sform__fields">
                <hub-field
                  label="Prefixo de chave"
                  for="cache-prefixo"
                  [hint]="
                    dica(prefixo.loaded(), 'Letras, números, hífen, sublinhado e dois-pontos')
                  "
                  [error]="prefixo.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="cache-prefixo"
                    type="text"
                    autocomplete="off"
                    spellcheck="false"
                    [value]="prefixo.text()"
                    (input)="texto(prefixo, $event)"
                    (blur)="prefixo.touch()"
                  />
                </hub-field>
              </div>
            </hub-card>
          </div>

          <p class="sform__note">
            A validação desta tela é conveniência do cliente: faixa numérica e formato. A decisão é
            sempre do backend — PUT /settings pode recusar qualquer valor, e o erro devolvido é
            exibido como veio, sem tradução nem suavização.
          </p>
        </form>
      </hub-state>
    </hub-page>
  `,
})
export class SettingsCache implements AfterViewInit, OnDestroy {
  private readonly settings = inject(SettingsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  private readonly groups = viewChildren<ElementRef<HTMLElement>>('group');
  private readonly savedMark = viewChild<ElementRef<HTMLElement>>('saved');

  protected readonly politicas = CACHE_INVALIDATION_POLICIES;
  protected readonly dica = absenceHint;

  protected readonly ttlSettings = numberField({ min: 0, max: TTL_MAX });
  protected readonly ttlProducts = numberField({ min: 0, max: TTL_MAX });
  protected readonly ttlDashboard = numberField({ min: 0, max: TTL_MAX });
  protected readonly ttlIntegrations = numberField({ min: 0, max: TTL_MAX });
  protected readonly politica = choiceField<CacheInvalidationPolicy>(CACHE_INVALIDATION_POLICIES);
  protected readonly prefixo = textField({
    maxLength: 40,
    pattern: PREFIX_PATTERN,
    patternMessage: 'Use apenas letras, números, hífen, sublinhado e dois-pontos.',
  });
  protected readonly swr = toggleField();

  private readonly group = fieldGroup([
    this.ttlSettings,
    this.ttlProducts,
    this.ttlDashboard,
    this.ttlIntegrations,
    this.politica,
    this.prefixo,
    this.swr,
  ]);

  protected readonly state = this.settings.resource.state;
  protected readonly error = this.settings.resource.error;
  protected readonly saving = this.settings.saving;

  protected readonly vazio = computed(
    () => this.settings.resource.state() === 'ready' && this.settings.resource.data() === null,
  );

  protected readonly ausente = computed(() => {
    const grupo = this.settings.settings()?.cache ?? null;
    if (grupo === null) return this.settings.resource.state() === 'ready';
    return allAbsent([
      grupo.ttl?.settingsSeconds,
      grupo.ttl?.productSummarySeconds,
      grupo.ttl?.dashboardMetricsSeconds,
      grupo.ttl?.integrationMetadataSeconds,
      grupo.invalidationPolicy,
      grupo.keyPrefix,
      grupo.staleWhileRevalidate,
    ]);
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
      const grupo = this.settings.settings()?.cache ?? null;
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

  protected rotuloPolitica(value: CacheInvalidationPolicy): string {
    return CACHE_INVALIDATION_POLICY_LABELS[value];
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

    const cache: CacheSettings = {
      ttl: {
        settingsSeconds: this.ttlSettings.value(),
        productSummarySeconds: this.ttlProducts.value(),
        dashboardMetricsSeconds: this.ttlDashboard.value(),
        integrationMetadataSeconds: this.ttlIntegrations.value(),
      },
      invalidationPolicy: this.politica.value(),
      keyPrefix: this.prefixo.value(),
      staleWhileRevalidate: this.swr.value(),
    };

    this.settings
      .save({ cache })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const mark = this.savedMark()?.nativeElement;
          if (mark !== undefined) confirmSave(mark);
        },
        error: () => undefined,
      });
  }

  private aplicar(grupo: CacheSettings | null): void {
    this.ttlSettings.reset(grupo?.ttl?.settingsSeconds ?? null);
    this.ttlProducts.reset(grupo?.ttl?.productSummarySeconds ?? null);
    this.ttlDashboard.reset(grupo?.ttl?.dashboardMetricsSeconds ?? null);
    this.ttlIntegrations.reset(grupo?.ttl?.integrationMetadataSeconds ?? null);
    this.politica.reset(grupo?.invalidationPolicy ?? null);
    this.prefixo.reset(grupo?.keyPrefix ?? null);
    this.swr.reset(grupo?.staleWhileRevalidate ?? null);
  }
}
