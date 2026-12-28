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
  HubToolbar,
  formatDateTime,
  formatTime,
} from '../../../shared';
import {
  PLATFORM_ENVIRONMENTS,
  PLATFORM_ENVIRONMENT_LABELS,
  PlatformEnvironment,
  PlatformIdentitySettings,
  allAbsent,
} from '../settings.model';
import { SettingsService } from '../settings.service';
import {
  TextualField,
  absenceHint,
  choiceField,
  fieldGroup,
  readControlValue,
  textField,
} from '../settings-form';
import { confirmSave } from '../settings-motion';

const URL_PATTERN = /^https?:\/\/[^\s]+$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TZ_PATTERN = /^[A-Za-z]+\/[A-Za-z0-9_+-]+$/;

@Component({
  selector: 'hub-settings-plataforma',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HubPage, HubToolbar, HubState, HubCard, HubField, HubInput, HubSelect, HubButton],
  styleUrl: '../section.scss',
  template: `
    <hub-page
      eyebrow="Configurações"
      title="Identidade e ambiente"
      subtitle="Nome público da plataforma, ambiente declarado pelo backend e canais de contato. Gravado em PUT /settings."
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
        emptyDetail="GET /v1/settings devolveu um corpo que não descreve configuração alguma. Nenhum campo é preenchido por conta própria."
        label="configurações da plataforma"
        (retry)="recarregar()"
      >
        <form class="sform" (submit)="enviar($event)">
          @if (ausente()) {
            <p class="sform__absent">
              O backend respondeu, mas não informou o grupo de identidade da plataforma. Os campos
              abaixo estão vazios porque a configuração não foi carregada — não porque estejam
              zerados.
            </p>
          }

          <div class="sform__group" #group>
            <hub-card title="Identidade" subtitle="Como a plataforma se apresenta.">
              <div class="sform__fields">
                <hub-field
                  label="Nome da plataforma"
                  for="plataforma-nome"
                  [hint]="dica(nome.loaded(), 'Até 80 caracteres')"
                  [error]="nome.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="plataforma-nome"
                    type="text"
                    autocomplete="off"
                    [value]="nome.text()"
                    (input)="texto(nome, $event)"
                    (blur)="nome.touch()"
                  />
                </hub-field>

                <hub-field
                  label="URL pública"
                  for="plataforma-url"
                  [hint]="dica(url.loaded(), 'Endereço http ou https do painel')"
                  [error]="url.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="plataforma-url"
                    type="url"
                    autocomplete="off"
                    spellcheck="false"
                    [value]="url.text()"
                    (input)="texto(url, $event)"
                    (blur)="url.touch()"
                  />
                </hub-field>
              </div>
            </hub-card>
          </div>

          <div class="sform__group" #group>
            <hub-card
              title="Ambiente"
              subtitle="Declarado pelo backend, não deduzido pelo cliente."
            >
              <div class="sform__fields">
                <hub-field
                  label="Ambiente"
                  for="plataforma-ambiente"
                  [hint]="dica(ambiente.loaded(), 'development, staging ou production')"
                  [error]="ambiente.visibleError() ?? ''"
                >
                  <select
                    hubSelect
                    id="plataforma-ambiente"
                    (change)="texto(ambiente, $event)"
                    (blur)="ambiente.touch()"
                  >
                    <option value="" [selected]="ambiente.text() === ''">não definido</option>
                    @for (opcao of ambientes; track opcao) {
                      <option [value]="opcao" [selected]="ambiente.text() === opcao">
                        {{ rotuloAmbiente(opcao) }}
                      </option>
                    }
                  </select>
                </hub-field>

                <hub-field
                  label="Fuso horário"
                  for="plataforma-tz"
                  [hint]="dica(fuso.loaded(), 'Formato IANA, por exemplo America/Sao_Paulo')"
                  [error]="fuso.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="plataforma-tz"
                    type="text"
                    autocomplete="off"
                    spellcheck="false"
                    [value]="fuso.text()"
                    (input)="texto(fuso, $event)"
                    (blur)="fuso.touch()"
                  />
                </hub-field>
              </div>
            </hub-card>
          </div>

          <div class="sform__group" #group>
            <hub-card title="Contato" subtitle="Endereço usado em avisos administrativos.">
              <div class="sform__fields">
                <hub-field
                  label="E-mail de suporte"
                  for="plataforma-email"
                  [hint]="dica(email.loaded(), 'Caixa monitorada pela operação')"
                  [error]="email.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="plataforma-email"
                    type="email"
                    autocomplete="off"
                    spellcheck="false"
                    [value]="email.text()"
                    (input)="texto(email, $event)"
                    (blur)="email.touch()"
                  />
                </hub-field>
              </div>
            </hub-card>
          </div>

          <p class="sform__note">
            A validação desta tela é conveniência do cliente: formato, faixa e obrigatoriedade
            aparente. A decisão é sempre do backend — PUT /settings pode recusar qualquer valor e a
            resposta de erro é exibida como veio.
          </p>
        </form>
      </hub-state>
    </hub-page>
  `,
})
export class SettingsPlataforma implements AfterViewInit, OnDestroy {
  private readonly settings = inject(SettingsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  private readonly groups = viewChildren<ElementRef<HTMLElement>>('group');
  private readonly savedMark = viewChild<ElementRef<HTMLElement>>('saved');

  protected readonly ambientes = PLATFORM_ENVIRONMENTS;

  protected readonly nome = textField({ maxLength: 80 });
  protected readonly url = textField({
    pattern: URL_PATTERN,
    patternMessage: 'Informe um endereço http ou https.',
  });
  protected readonly email = textField({
    pattern: EMAIL_PATTERN,
    patternMessage: 'Informe um e-mail válido.',
  });
  protected readonly fuso = textField({
    pattern: TZ_PATTERN,
    patternMessage: 'Use o formato IANA, por exemplo America/Sao_Paulo.',
  });
  protected readonly ambiente = choiceField<PlatformEnvironment>(PLATFORM_ENVIRONMENTS);

  private readonly group = fieldGroup([this.nome, this.url, this.email, this.fuso, this.ambiente]);

  protected readonly state = this.settings.resource.state;
  protected readonly error = this.settings.resource.error;
  protected readonly saving = this.settings.saving;

  protected readonly vazio = computed(
    () => this.settings.resource.state() === 'ready' && this.settings.resource.data() === null,
  );

  protected readonly ausente = computed(() => {
    const grupo = this.settings.settings()?.platform ?? null;
    if (grupo === null) return this.settings.resource.state() === 'ready';
    return allAbsent([
      grupo.name,
      grupo.environment,
      grupo.publicUrl,
      grupo.supportEmail,
      grupo.timezone,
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
      const grupo = this.settings.settings()?.platform ?? null;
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

  protected readonly dica = absenceHint;

  protected rotuloAmbiente(value: PlatformEnvironment): string {
    return PLATFORM_ENVIRONMENT_LABELS[value];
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

    const platform: PlatformIdentitySettings = {
      name: this.nome.value(),
      environment: this.ambiente.value(),
      publicUrl: this.url.value(),
      supportEmail: this.email.value(),
      timezone: this.fuso.value(),
    };

    this.settings
      .save({ platform })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const mark = this.savedMark()?.nativeElement;
          if (mark !== undefined) confirmSave(mark);
        },
        error: () => undefined,
      });
  }

  private aplicar(grupo: PlatformIdentitySettings | null): void {
    this.nome.reset(grupo?.name ?? null);
    this.url.reset(grupo?.publicUrl ?? null);
    this.email.reset(grupo?.supportEmail ?? null);
    this.fuso.reset(grupo?.timezone ?? null);
    this.ambiente.reset(grupo?.environment ?? null);
  }
}
