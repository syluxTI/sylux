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
import { RateLimitRule, RateLimitSettings, SessionSettings, allAbsent } from '../settings.model';
import { SettingsService } from '../settings.service';
import {
  TextualField,
  absenceHint,
  fieldGroup,
  numberField,
  readControlValue,
  toggleField,
} from '../settings-form';
import { confirmSave } from '../settings-motion';

@Component({
  selector: 'hub-settings-sessoes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HubPage, HubToolbar, HubState, HubCard, HubField, HubInput, HubToggle, HubButton],
  styleUrl: '../section.scss',
  template: `
    <hub-page
      eyebrow="Configurações"
      title="Sessões e limites"
      subtitle="Duração da sessão do administrador, inatividade tolerada, sessões simultâneas e o rate limiting das rotas sensíveis."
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
        emptyDetail="GET /v1/settings devolveu um corpo que não descreve configuração alguma. Nenhuma duração nem limite é presumido."
        label="parâmetros de sessão e limites"
        (retry)="recarregar()"
      >
        <form class="sform" (submit)="enviar($event)">
          @if (ausente()) {
            <p class="sform__absent">
              O backend respondeu, mas não informou os grupos de sessão e de rate limiting. Os
              campos abaixo estão vazios porque a configuração não foi carregada.
            </p>
          }

          <div class="sform__group" #group>
            <hub-card title="Sessão do administrador" subtitle="Cookie Secure, HttpOnly, SameSite.">
              <div class="sform__fields">
                <hub-field
                  label="Duração da sessão"
                  for="sessoes-duracao"
                  [hint]="dica(duracao.loaded(), 'Minutos, de 1 a 10080')"
                  [error]="duracao.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="sessoes-duracao"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="duracao.text()"
                    (input)="texto(duracao, $event)"
                    (blur)="duracao.touch()"
                  />
                </hub-field>

                <hub-field
                  label="Inatividade tolerada"
                  for="sessoes-inatividade"
                  [hint]="dica(inatividade.loaded(), 'Minutos, de 1 a 1440')"
                  [error]="inatividade.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="sessoes-inatividade"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="inatividade.text()"
                    (input)="texto(inatividade, $event)"
                    (blur)="inatividade.touch()"
                  />
                </hub-field>

                <hub-field
                  label="Sessões simultâneas"
                  for="sessoes-simultaneas"
                  [hint]="dica(simultaneas.loaded(), 'Limite por administrador, de 1 a 100')"
                  [error]="simultaneas.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="sessoes-simultaneas"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="simultaneas.text()"
                    (input)="texto(simultaneas, $event)"
                    (blur)="simultaneas.touch()"
                  />
                </hub-field>

                <hub-toggle
                  [(checked)]="renovar.checked"
                  label="Renovar a sessão a cada atividade"
                />
              </div>
            </hub-card>
          </div>

          <div class="sform__group" #group>
            <hub-card
              title="Rate limiting"
              subtitle="Janela e limite por rota sensível. Aplicado pelo backend, nunca pelo cliente."
            >
              <div class="sform__fields">
                <hub-toggle [(checked)]="limiteAtivo.checked" label="Rate limiting habilitado" />

                <hub-field
                  label="Janela de autenticação"
                  for="sessoes-login-janela"
                  [hint]="dica(janelaLogin.loaded(), 'Segundos aplicados a POST /auth/login')"
                  [error]="janelaLogin.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="sessoes-login-janela"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="janelaLogin.text()"
                    (input)="texto(janelaLogin, $event)"
                    (blur)="janelaLogin.touch()"
                  />
                </hub-field>

                <hub-field
                  label="Limite de autenticação"
                  for="sessoes-login-limite"
                  [hint]="dica(limiteLogin.loaded(), 'Tentativas aceitas dentro da janela')"
                  [error]="limiteLogin.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="sessoes-login-limite"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="limiteLogin.text()"
                    (input)="texto(limiteLogin, $event)"
                    (blur)="limiteLogin.touch()"
                  />
                </hub-field>

                <hub-field
                  label="Janela de escrita"
                  for="sessoes-escrita-janela"
                  [hint]="dica(janelaEscrita.loaded(), 'Segundos aplicados a PUT, POST e DELETE')"
                  [error]="janelaEscrita.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="sessoes-escrita-janela"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="janelaEscrita.text()"
                    (input)="texto(janelaEscrita, $event)"
                    (blur)="janelaEscrita.touch()"
                  />
                </hub-field>

                <hub-field
                  label="Limite de escrita"
                  for="sessoes-escrita-limite"
                  [hint]="dica(limiteEscrita.loaded(), 'Requisições aceitas dentro da janela')"
                  [error]="limiteEscrita.visibleError() ?? ''"
                >
                  <input
                    hubInput
                    id="sessoes-escrita-limite"
                    type="text"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="limiteEscrita.text()"
                    (input)="texto(limiteEscrita, $event)"
                    (blur)="limiteEscrita.touch()"
                  />
                </hub-field>
              </div>
            </hub-card>
          </div>

          <div class="sform__group sform__wide" #group>
            <hub-card
              title="Regras por rota"
              subtitle="Lista mantida pelo backend. Esta tela apenas mostra o que veio em GET /settings."
            >
              @if (regras().length === 0) {
                <p class="sform__hint">
                  Nenhuma regra por rota foi informada pelo backend. O estado real de aplicação do
                  rate limiting fica em GET /security/rate-limits.
                </p>
              } @else {
                <ul class="sform__rules">
                  @for (regra of regras(); track regra.route) {
                    <li class="sform__rule">
                      <span class="sform__rule-route">{{ regra.route }}</span>
                      <span class="sform__rule-value">{{ descreveRegra(regra) }}</span>
                    </li>
                  }
                </ul>
              }
            </hub-card>
          </div>

          <p class="sform__note">
            A validação desta tela é conveniência do cliente. A decisão é sempre do backend: PUT
            /settings pode recusar qualquer janela ou limite, e o erro devolvido aparece como veio.
            As regras por rota acima não são editáveis aqui e são enviadas de volta sem alteração.
          </p>
        </form>
      </hub-state>
    </hub-page>
  `,
})
export class SettingsSessoes implements AfterViewInit, OnDestroy {
  private readonly settings = inject(SettingsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  private readonly groups = viewChildren<ElementRef<HTMLElement>>('group');
  private readonly savedMark = viewChild<ElementRef<HTMLElement>>('saved');

  protected readonly dica = absenceHint;

  protected readonly duracao = numberField({ min: 1, max: 10080 });
  protected readonly inatividade = numberField({ min: 1, max: 1440 });
  protected readonly simultaneas = numberField({ min: 1, max: 100 });
  protected readonly renovar = toggleField();
  protected readonly limiteAtivo = toggleField();
  protected readonly janelaLogin = numberField({ min: 1, max: 3600 });
  protected readonly limiteLogin = numberField({ min: 1, max: 10000 });
  protected readonly janelaEscrita = numberField({ min: 1, max: 3600 });
  protected readonly limiteEscrita = numberField({ min: 1, max: 100000 });

  private readonly group = fieldGroup([
    this.duracao,
    this.inatividade,
    this.simultaneas,
    this.renovar,
    this.limiteAtivo,
    this.janelaLogin,
    this.limiteLogin,
    this.janelaEscrita,
    this.limiteEscrita,
  ]);

  protected readonly state = this.settings.resource.state;
  protected readonly error = this.settings.resource.error;
  protected readonly saving = this.settings.saving;

  protected readonly regras = computed<readonly RateLimitRule[]>(
    () => this.settings.settings()?.rateLimit?.rules ?? [],
  );

  protected readonly vazio = computed(
    () => this.settings.resource.state() === 'ready' && this.settings.resource.data() === null,
  );

  protected readonly ausente = computed(() => {
    const dados = this.settings.settings();
    if (dados === null) return false;
    const sessao = dados.session;
    const limite = dados.rateLimit;
    if (sessao === null && limite === null) return this.settings.resource.state() === 'ready';
    return allAbsent([
      sessao?.durationMinutes,
      sessao?.inactivityTimeoutMinutes,
      sessao?.maxConcurrentSessions,
      sessao?.renewOnActivity,
      limite?.enabled,
      limite?.loginWindowSeconds,
      limite?.loginLimit,
      limite?.writeWindowSeconds,
      limite?.writeLimit,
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
      const dados = this.settings.settings();
      untracked(() => this.aplicar(dados?.session ?? null, dados?.rateLimit ?? null));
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

  protected descreveRegra(regra: RateLimitRule): string {
    const limite = regra.limit === null ? 'limite não informado' : `${regra.limit} requisições`;
    const janela =
      regra.windowSeconds === null ? 'janela não informada' : `${regra.windowSeconds}s`;
    return `${limite} · ${janela}`;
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

    const session: SessionSettings = {
      durationMinutes: this.duracao.value(),
      inactivityTimeoutMinutes: this.inatividade.value(),
      maxConcurrentSessions: this.simultaneas.value(),
      renewOnActivity: this.renovar.value(),
    };

    const rateLimit: RateLimitSettings = {
      enabled: this.limiteAtivo.value(),
      loginWindowSeconds: this.janelaLogin.value(),
      loginLimit: this.limiteLogin.value(),
      writeWindowSeconds: this.janelaEscrita.value(),
      writeLimit: this.limiteEscrita.value(),
      rules: this.settings.settings()?.rateLimit?.rules ?? null,
    };

    this.settings
      .save({ session, rateLimit })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const mark = this.savedMark()?.nativeElement;
          if (mark !== undefined) confirmSave(mark);
        },
        error: () => undefined,
      });
  }

  private aplicar(sessao: SessionSettings | null, limite: RateLimitSettings | null): void {
    this.duracao.reset(sessao?.durationMinutes ?? null);
    this.inatividade.reset(sessao?.inactivityTimeoutMinutes ?? null);
    this.simultaneas.reset(sessao?.maxConcurrentSessions ?? null);
    this.renovar.reset(sessao?.renewOnActivity ?? null);
    this.limiteAtivo.reset(limite?.enabled ?? null);
    this.janelaLogin.reset(limite?.loginWindowSeconds ?? null);
    this.limiteLogin.reset(limite?.loginLimit ?? null);
    this.janelaEscrita.reset(limite?.writeWindowSeconds ?? null);
    this.limiteEscrita.reset(limite?.writeLimit ?? null);
  }
}
