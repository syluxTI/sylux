import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import anime from 'animejs';
import { gsap } from 'gsap';
import { Teardown } from '../../../../core/teardown';
import {
  ApiError,
  SERVICE_STATE_LABELS,
  ServiceState,
  prefersReducedMotion,
} from '../../../core';
import {
  HubButton,
  HubCard,
  HubField,
  HubInput,
  HubPage,
  HubSelect,
  HubState,
  HubStatusPill,
  HubToggle,
  HubToolbar,
  formatDateTime,
  formatLatency,
  formatRelative,
} from '../../../shared';
import { IntegrationChecks } from '../integration-checks/integration-checks';
import {
  INTEGRATION_KIND_BADGES,
  Integration,
  IntegrationSetting,
  IntegrationSettingValue,
  IntegrationTestResult,
  SETTING_KIND_LABELS,
  missingRequiredSettings,
} from '../integrations.model';
import { IntegrationsService } from '../integrations.service';

type SecretMode = 'keep' | 'replace';
type AnimeInstance = ReturnType<typeof anime>;
type MotionTimeline = ReturnType<typeof gsap.timeline>;

const STATE_COLORS: Readonly<Record<ServiceState, string>> = {
  unconfigured: 'rgba(240, 238, 230, 0.3)',
  checking: '#9a6b12',
  online: '#1c7f4e',
  degraded: '#9a6b12',
  offline: '#e8503a',
};

interface LatencyTween {
  value: number;
}

@Component({
  selector: 'hub-integration-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HubPage,
    HubCard,
    HubState,
    HubToolbar,
    HubButton,
    HubField,
    HubInput,
    HubSelect,
    HubToggle,
    HubStatusPill,
    IntegrationChecks,
  ],
  styleUrl: './integration-detail.scss',
  template: `
    <hub-page eyebrow="Integrações" [title]="pageTitle()" [subtitle]="pageSubtitle()">
      <ng-container hub-page-actions>
        <a hub-button variant="ghost" size="sm" [routerLink]="['..']">Voltar</a>
        <button hub-button variant="ghost" size="sm" (click)="reload()">Atualizar</button>
        <button
          hub-button
          variant="solid"
          size="sm"
          [loading]="testing()"
          [disabled]="!canTest()"
          (click)="runTest()"
        >
          Testar conexão
        </button>
      </ng-container>

      @if (apiMissing()) {
        <hub-card
          title="O backend Go da SYLUX ainda não foi apontado"
          subtitle="Sem URL base, esta conexão não pode ser lida, salva nem testada."
        >
          <p class="prose">
            A configuração desta integração é lida em
            <span class="mono">GET {{ readEndpoint() }}</span>
            , gravada em
            <span class="mono">PUT {{ readEndpoint() }}</span>
            e verificada em
            <span class="mono">POST {{ testEndpoint() }}</span>
            . Enquanto a URL base da plataforma não existir, nenhuma dessas chamadas sai do navegador e
            o estado permanece
            <span class="mono">não configurado</span>
            .
          </p>
          <ng-container hub-card-actions>
            <a hub-button variant="solid" size="sm" routerLink="/hub/configuracoes">
              Definir a URL base
            </a>
          </ng-container>
        </hub-card>
      }

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          @if (integration(); as item) {
            <hub-status-pill
              [state]="item.state"
              [label]="stateLabel()"
              [detail]="versionLabel()"
              [latencyMs]="item.latencyMs"
            />
            <span class="mono">{{ item.baseUrl ?? 'endereço não apontado' }}</span>
          }
        </ng-container>
        <ng-container hub-toolbar-end>
          <span class="mono">{{ checkedLabel() }}</span>
        </ng-container>
      </hub-toolbar>

      <hub-state
        [state]="resource.state()"
        [error]="resource.error()"
        label="conexão"
        [skeletonRows]="6"
        (retry)="reload()"
      >
        @if (integration(); as item) {
          <div class="layout">
            <section class="panel" #panel>
              <span class="tone" #tone aria-hidden="true"></span>
              <header class="panel-head">
                <h2 class="panel-title">Estado reportado</h2>
                <span class="panel-note">{{ kindBadge() }}</span>
              </header>

              <dl class="facts">
                <div class="fact">
                  <dt>Identificador</dt>
                  <dd class="mono">{{ item.id }}</dd>
                </div>
                <div class="fact">
                  <dt>Latência</dt>
                  <dd class="mono" #latency>{{ latencyText() }}</dd>
                </div>
                <div class="fact">
                  <dt>Versão</dt>
                  <dd class="mono">{{ item.version ?? 'não reportada' }}</dd>
                </div>
                <div class="fact">
                  <dt>Última verificação</dt>
                  <dd class="mono">{{ lastCheckedText() }}</dd>
                </div>
                <div class="fact">
                  <dt>Última sincronização</dt>
                  <dd class="mono">{{ lastSyncText() }}</dd>
                </div>
                <div class="fact">
                  <dt>Configuração</dt>
                  <dd class="mono">{{ item.configured ? 'completa' : 'incompleta' }}</dd>
                </div>
              </dl>

              <div class="checks-block">
                <h3 class="label">Verificações da última leitura</h3>
                <hub-integration-checks
                  [checks]="item.checks"
                  emptyLabel="A API não reportou verificações nesta leitura."
                />
              </div>
            </section>

            <section class="panel" #panel>
              <header class="panel-head">
                <h2 class="panel-title">Configuração</h2>
                <span class="panel-note">{{ settingsNote() }}</span>
              </header>

              @if (missing().length > 0) {
                <div class="missing">
                  <h3 class="label">Ajustes obrigatórios ausentes</h3>
                  <ul class="missing-list">
                    @for (setting of missing(); track setting.key) {
                      <li>
                        <span class="mono">{{ setting.key }}</span>
                        <span class="missing-label">{{ setting.label }}</span>
                        <span class="missing-kind">{{ kindLabel(setting) }}</span>
                      </li>
                    }
                  </ul>
                </div>
              }

              @if (settings().length === 0) {
                <p class="prose">
                  A API não declarou nenhum ajuste obrigatório para esta conexão. Nada é inventado
                  aqui: sem
                  <span class="mono">requiredSettings</span>
                  na resposta, não há formulário a gerar.
                </p>
              } @else {
                <form class="form" (submit)="onSubmit($event)">
                  @for (setting of settings(); track setting.key) {
                    <hub-field
                      [label]="setting.label"
                      [hint]="hintFor(setting)"
                      [error]="errorFor(setting)"
                      [required]="setting.required"
                      [for]="fieldId(setting.key)"
                    >
                      @switch (setting.kind) {
                        @case ('boolean') {
                          <hub-toggle
                            [checked]="flagFor(setting.key)"
                            (checkedChange)="setFlag(setting.key, $event)"
                            [label]="setting.present ? 'Ativado' : 'Desativado'"
                          />
                        }
                        @case ('secret') {
                          <div class="secret">
                            <p class="secret-state" [attr.data-present]="setting.present">
                              {{
                                setting.present
                                  ? 'Segredo armazenado no backend. O valor nunca é devolvido à interface.'
                                  : 'Nenhum segredo armazenado para esta chave.'
                              }}
                            </p>
                            @if (setting.present) {
                              <select
                                hubSelect
                                [value]="secretMode(setting.key)"
                                (change)="onSecretMode(setting.key, $event)"
                              >
                                <option value="keep">Manter o valor atual</option>
                                <option value="replace">Definir um novo valor</option>
                              </select>
                            }
                            @if (!setting.present || secretMode(setting.key) === 'replace') {
                              <input
                                hubInput
                                type="password"
                                autocomplete="new-password"
                                spellcheck="false"
                                [id]="fieldId(setting.key)"
                                [value]="draftFor(setting.key)"
                                (input)="onDraft(setting.key, $event)"
                                placeholder="Novo valor"
                              />
                            }
                          </div>
                        }
                        @case ('number') {
                          <input
                            hubInput
                            type="number"
                            inputmode="numeric"
                            [id]="fieldId(setting.key)"
                            [value]="draftFor(setting.key)"
                            (input)="onDraft(setting.key, $event)"
                            [placeholder]="setting.present ? 'Substituir o valor atual' : 'Definir'"
                          />
                        }
                        @case ('url') {
                          <input
                            hubInput
                            type="url"
                            inputmode="url"
                            spellcheck="false"
                            [id]="fieldId(setting.key)"
                            [value]="draftFor(setting.key)"
                            (input)="onDraft(setting.key, $event)"
                            placeholder="https://"
                          />
                        }
                        @default {
                          <input
                            hubInput
                            type="text"
                            spellcheck="false"
                            [id]="fieldId(setting.key)"
                            [value]="draftFor(setting.key)"
                            (input)="onDraft(setting.key, $event)"
                            [placeholder]="setting.present ? 'Substituir o valor atual' : 'Definir'"
                          />
                        }
                      }
                    </hub-field>
                  }

                  <footer class="form-actions">
                    <span class="mono">{{ changeNote() }}</span>
                    <div class="form-buttons">
                      <button
                        hub-button
                        type="button"
                        variant="ghost"
                        size="sm"
                        [disabled]="changeCount() === 0"
                        (click)="discard()"
                      >
                        Descartar
                      </button>
                      <button
                        hub-button
                        type="submit"
                        variant="solid"
                        size="sm"
                        [loading]="saving()"
                        [disabled]="!canSave()"
                      >
                        Salvar configuração
                      </button>
                    </div>
                  </footer>
                </form>
              }
            </section>

            <section class="panel" #panel>
              <header class="panel-head">
                <h2 class="panel-title">Teste de conexão</h2>
                <span class="panel-note">POST {{ testEndpoint() }}</span>
              </header>

              @if (testing()) {
                <div class="running">
                  <span class="running-bar" #pulse aria-hidden="true"></span>
                  <p class="prose" role="status">
                    Aguardando a resposta do backend. O resultado abaixo só aparece com dados reais
                    retornados pela API.
                  </p>
                </div>
              } @else if (result(); as outcome) {
                <div class="result" #resultPanel [attr.data-ok]="outcome.ok">
                  <header class="result-head">
                    <span class="result-badge" #resultBadge>
                      {{ outcome.ok ? 'Conexão confirmada' : 'Falha na verificação' }}
                    </span>
                    <span class="mono">{{ resultWhen() }}</span>
                  </header>
                  <dl class="facts">
                    <div class="fact">
                      <dt>Latência medida</dt>
                      <dd class="mono" #resultLatency>{{ resultLatencyText() }}</dd>
                    </div>
                    <div class="fact">
                      <dt>Verificações</dt>
                      <dd class="mono">{{ outcome.checks.length }}</dd>
                    </div>
                  </dl>
                  @if (outcome.message !== null) {
                    <p class="prose">{{ outcome.message }}</p>
                  }
                  <div class="checks-block">
                    <h3 class="label">Resultado check a check</h3>
                    <hub-integration-checks
                      [checks]="outcome.checks"
                      emptyLabel="A API respondeu sem detalhar verificações."
                    />
                  </div>
                </div>
              } @else if (testError() !== null) {
                <p class="prose failure">{{ failureText() }}</p>
              } @else {
                <p class="prose">
                  Nenhum teste executado nesta sessão. O estado exibido acima é o que a API reportou
                  na última leitura.
                </p>
              }
            </section>
          </div>
        }
      </hub-state>
    </hub-page>
  `,
})
export class IntegrationDetail implements OnDestroy {
  private readonly service = inject(IntegrationsService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly teardown = new Teardown();

  protected readonly routeId = signal<string>(this.route.snapshot.paramMap.get('id') ?? '');
  protected readonly resource = this.service.detailResource(() => this.routeId());

  protected readonly saving = signal(false);
  protected readonly testing = signal(false);
  protected readonly result = signal<IntegrationTestResult | null>(null);
  protected readonly testError = signal<ApiError | null>(null);

  private readonly panelRefs = viewChildren<ElementRef<HTMLElement>>('panel');
  private readonly toneRef = viewChild<ElementRef<HTMLElement>>('tone');
  private readonly latencyRef = viewChild<ElementRef<HTMLElement>>('latency');
  private readonly pulseRef = viewChild<ElementRef<HTMLElement>>('pulse');
  private readonly resultRef = viewChild<ElementRef<HTMLElement>>('resultPanel');
  private readonly resultBadgeRef = viewChild<ElementRef<HTMLElement>>('resultBadge');
  private readonly resultLatencyRef = viewChild<ElementRef<HTMLElement>>('resultLatency');

  private readonly revealed = new WeakSet<HTMLElement>();
  private tracked: HTMLElement[] = [];
  private pulseInstance: AnimeInstance | null = null;
  private latencyInstance: AnimeInstance | null = null;
  private resultLatencyInstance: AnimeInstance | null = null;
  private resultTimeline: MotionTimeline | null = null;
  private renderedState: ServiceState | null = null;
  private renderedLatency: number | null = null;
  private renderedResultAt: string | null = null;

  protected readonly integration = computed<Integration | null>(() => this.resource.data());

  protected readonly settings = computed<readonly IntegrationSetting[]>(
    () => this.integration()?.requiredSettings ?? [],
  );

  protected readonly missing = computed<readonly IntegrationSetting[]>(() => {
    const item = this.integration();
    return item === null ? [] : missingRequiredSettings(item);
  });

  protected readonly drafts = linkedSignal<readonly IntegrationSetting[], Record<string, string>>({
    source: () => this.settings(),
    computation: () => ({}),
  });

  protected readonly flags = linkedSignal<readonly IntegrationSetting[], Record<string, boolean>>({
    source: () => this.settings(),
    computation: (settings) => {
      const next: Record<string, boolean> = {};
      for (const setting of settings) {
        if (setting.kind === 'boolean') next[setting.key] = setting.present;
      }
      return next;
    },
  });

  protected readonly secretModes = linkedSignal<
    readonly IntegrationSetting[],
    Record<string, SecretMode>
  >({
    source: () => this.settings(),
    computation: (settings) => {
      const next: Record<string, SecretMode> = {};
      for (const setting of settings) {
        if (setting.kind === 'secret') next[setting.key] = setting.present ? 'keep' : 'replace';
      }
      return next;
    },
  });

  protected readonly pageTitle = computed(() => this.integration()?.name ?? 'Conexão');

  protected readonly pageSubtitle = computed(() => {
    const item = this.integration();
    if (item === null) {
      return 'Leitura da conexão no backend da plataforma.';
    }
    const pending = missingRequiredSettings(item).length;
    if (!item.configured || pending > 0) {
      return `Esta conexão ainda não está configurada. Faltam ${pending} ajuste(s) obrigatório(s) antes que a SYLUX possa falar com o serviço.`;
    }
    return 'Configuração aplicada. Use o teste de conexão para confirmar o estado real.';
  });

  protected readonly stateLabel = computed(() => {
    const item = this.integration();
    return item === null ? SERVICE_STATE_LABELS.unconfigured : SERVICE_STATE_LABELS[item.state];
  });

  protected readonly versionLabel = computed(() => this.integration()?.version ?? '');

  protected readonly kindBadge = computed(() => {
    const item = this.integration();
    return item === null ? '' : INTEGRATION_KIND_BADGES[item.kind];
  });

  protected readonly latencyText = computed(() => {
    const value = this.integration()?.latencyMs ?? null;
    return value === null ? 'sem medição' : formatLatency(value);
  });

  protected readonly lastCheckedText = computed(() => {
    const value = this.integration()?.lastCheckedAt ?? null;
    return value === null ? 'nunca verificada' : formatDateTime(value, true);
  });

  protected readonly lastSyncText = computed(() => {
    const value = this.integration()?.lastSyncAt ?? null;
    return value === null ? 'nunca sincronizada' : formatDateTime(value, true);
  });

  protected readonly checkedLabel = computed(() => {
    const value = this.integration()?.lastCheckedAt ?? null;
    return value === null ? 'sem verificação registrada' : `verificada ${formatRelative(value)}`;
  });

  protected readonly resultWhen = computed(() => {
    const outcome = this.result();
    return outcome === null ? '' : formatDateTime(outcome.checkedAt, true);
  });

  protected readonly resultLatencyText = computed(() => {
    const outcome = this.result();
    if (outcome === null || outcome.latencyMs === null) return 'não informada';
    return formatLatency(outcome.latencyMs);
  });

  protected readonly failureText = computed(() => {
    const failure = this.testError();
    if (failure === null) return '';
    const parts = [failure.message];
    if (failure.correlationId !== null) parts.push(failure.correlationId);
    return parts.join(' · ');
  });

  protected readonly settingsNote = computed(() => {
    const total = this.settings().length;
    if (total === 0) return 'nenhum ajuste declarado';
    const pending = this.missing().length;
    return `${total} ajuste(s) declarado(s) · ${pending} pendente(s)`;
  });

  protected readonly errors = computed<Readonly<Record<string, string>>>(() => {
    const drafts = this.drafts();
    const out: Record<string, string> = {};
    for (const setting of this.settings()) {
      const raw = drafts[setting.key];
      if (raw === undefined || raw.trim().length === 0) continue;
      const value = raw.trim();
      if (setting.kind === 'number' && !Number.isFinite(Number(value))) {
        out[setting.key] = 'Informe um número válido.';
        continue;
      }
      if (setting.kind === 'url' && !/^https?:\/\/[^\s]+$/i.test(value)) {
        out[setting.key] = 'Informe um endereço http ou https completo.';
      }
    }
    return out;
  });

  protected readonly payload = computed<Readonly<Record<string, IntegrationSettingValue>>>(() => {
    const drafts = this.drafts();
    const flags = this.flags();
    const modes = this.secretModes();
    const out: Record<string, IntegrationSettingValue> = {};

    for (const setting of this.settings()) {
      if (setting.kind === 'boolean') {
        const current = flags[setting.key];
        if (current !== undefined && current !== setting.present) out[setting.key] = current;
        continue;
      }
      if (setting.kind === 'secret' && setting.present && modes[setting.key] !== 'replace') {
        continue;
      }
      const raw = drafts[setting.key];
      if (raw === undefined) continue;
      const value = setting.kind === 'secret' ? raw : raw.trim();
      if (value.length === 0) continue;
      out[setting.key] = setting.kind === 'number' ? Number(value.trim()) : value;
    }

    return out;
  });

  protected readonly changeCount = computed(() => Object.keys(this.payload()).length);

  protected readonly changeNote = computed(() => {
    const count = this.changeCount();
    if (count === 0) return 'nenhuma alteração pendente';
    return `${count} campo(s) serão enviados ao backend`;
  });

  protected readonly canSave = computed(
    () =>
      this.service.apiConfigured() &&
      this.changeCount() > 0 &&
      Object.keys(this.errors()).length === 0 &&
      !this.saving(),
  );

  protected readonly canTest = computed(
    () => this.service.apiConfigured() && this.integration() !== null && !this.testing(),
  );

  protected readonly apiMissing = computed(
    () => !this.service.apiConfigured() || this.resource.state() === 'unconfigured',
  );

  protected readonly readEndpoint = computed(() => `/v1/integrations/${this.routeId()}`);
  protected readonly testEndpoint = computed(() => `/v1/integrations/${this.routeId()}/test`);

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const next = params.get('id') ?? '';
      if (next === this.routeId()) return;
      this.routeId.set(next);
      this.result.set(null);
      this.testError.set(null);
      this.resource.reload();
    });

    effect(() => {
      const elements = this.panelRefs().map((ref) => ref.nativeElement);
      const fresh = elements.filter((element) => !this.revealed.has(element));
      if (fresh.length === 0) return;
      for (const element of fresh) this.revealed.add(element);
      this.tracked = elements;

      if (prefersReducedMotion()) {
        gsap.set(fresh, { clearProps: 'opacity,transform' });
        return;
      }

      this.teardown.raf(() => {
        if (this.teardown.destroyed) return;
        gsap.fromTo(
          fresh,
          { opacity: 0, y: 26 },
          {
            opacity: 1,
            y: 0,
            duration: 0.65,
            stagger: 0.09,
            ease: 'power3.out',
            overwrite: 'auto',
            clearProps: 'transform',
          },
        );
      });
    });

    effect(() => {
      const element = this.toneRef()?.nativeElement;
      const item = this.integration();
      if (element === undefined || item === null) return;
      this.paintTone(element, item.state);
    });

    effect(() => {
      const element = this.latencyRef()?.nativeElement;
      const value = this.integration()?.latencyMs ?? null;
      const text = this.latencyText();
      if (element === undefined) return;
      this.latencyInstance = this.countLatency(
        this.latencyInstance,
        element,
        value,
        text,
        this.renderedLatency,
      );
      this.renderedLatency = value;
    });

    effect(() => {
      const running = this.testing();
      const element = this.pulseRef()?.nativeElement;
      if (!running || element === undefined) {
        this.stopPulse();
        return;
      }
      this.startPulse(element);
    });

    effect(() => {
      const outcome = this.result();
      const panel = this.resultRef()?.nativeElement;
      if (outcome === null || panel === undefined) return;
      if (this.renderedResultAt === outcome.checkedAt) return;
      this.renderedResultAt = outcome.checkedAt;
      this.revealResult(panel, outcome);
    });

    effect(() => {
      const element = this.resultLatencyRef()?.nativeElement;
      const outcome = this.result();
      const text = this.resultLatencyText();
      if (element === undefined || outcome === null) return;
      this.resultLatencyInstance = this.countLatency(
        this.resultLatencyInstance,
        element,
        outcome.latencyMs,
        text,
        null,
      );
    });

    this.teardown.onDispose(() => {
      this.stopPulse();
      this.pauseInstance(this.latencyInstance);
      this.pauseInstance(this.resultLatencyInstance);
      this.latencyInstance = null;
      this.resultLatencyInstance = null;
      if (this.resultTimeline !== null) {
        this.resultTimeline.kill();
        this.resultTimeline = null;
      }
      const tone = this.toneRef()?.nativeElement;
      if (tone !== undefined) anime.remove(tone);
      const badge = this.resultBadgeRef()?.nativeElement;
      if (badge !== undefined) anime.remove(badge);
      if (this.tracked.length > 0) gsap.killTweensOf(this.tracked);
      this.tracked = [];
    });
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
  }

  protected reload(): void {
    this.resource.reload();
  }

  protected fieldId(key: string): string {
    return `integration-${this.routeId()}-${key}`;
  }

  protected kindLabel(setting: IntegrationSetting): string {
    return SETTING_KIND_LABELS[setting.kind];
  }

  protected draftFor(key: string): string {
    return this.drafts()[key] ?? '';
  }

  protected flagFor(key: string): boolean {
    return this.flags()[key] ?? false;
  }

  protected secretMode(key: string): SecretMode {
    return this.secretModes()[key] ?? 'replace';
  }

  protected errorFor(setting: IntegrationSetting): string {
    return this.errors()[setting.key] ?? '';
  }

  protected hintFor(setting: IntegrationSetting): string {
    const parts: string[] = [];
    if (setting.hint !== null) parts.push(setting.hint);
    if (setting.kind === 'secret') {
      parts.push(
        setting.present
          ? 'Armazenado. O valor nunca é exibido; enviar um novo substitui o anterior.'
          : 'Ausente. O valor enviado é gravado apenas no backend.',
      );
    } else if (setting.kind === 'boolean') {
      parts.push(setting.present ? 'Ativado no backend.' : 'Desativado no backend.');
    } else {
      parts.push(
        setting.present
          ? 'Definido no backend. Enviar um valor substitui o atual.'
          : 'Ainda não definido no backend.',
      );
    }
    return parts.join(' ');
  }

  protected onDraft(key: string, event: Event): void {
    const target = event.target as HTMLInputElement;
    const value = target.value;
    this.drafts.update((current) => ({ ...current, [key]: value }));
  }

  protected setFlag(key: string, value: boolean): void {
    this.flags.update((current) => ({ ...current, [key]: value }));
  }

  protected onSecretMode(key: string, event: Event): void {
    const target = event.target as HTMLSelectElement;
    const mode: SecretMode = target.value === 'replace' ? 'replace' : 'keep';
    this.secretModes.update((current) => ({ ...current, [key]: mode }));
    if (mode === 'keep') {
      this.drafts.update((current) => ({ ...current, [key]: '' }));
    }
  }

  protected discard(): void {
    const settings = this.settings();
    this.drafts.set({});
    const flags: Record<string, boolean> = {};
    const modes: Record<string, SecretMode> = {};
    for (const setting of settings) {
      if (setting.kind === 'boolean') flags[setting.key] = setting.present;
      if (setting.kind === 'secret') modes[setting.key] = setting.present ? 'keep' : 'replace';
    }
    this.flags.set(flags);
    this.secretModes.set(modes);
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    this.save();
  }

  protected save(): void {
    const item = this.integration();
    if (item === null || !this.canSave()) return;
    const body = this.payload();

    this.saving.set(true);
    this.service
      .save(item.id, body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.resource.set(updated);
        },
        error: () => this.saving.set(false),
      });
  }

  protected runTest(): void {
    const item = this.integration();
    if (item === null || this.testing()) return;

    this.testing.set(true);
    this.result.set(null);
    this.testError.set(null);
    this.renderedResultAt = null;

    this.service
      .test(item.id, item.name)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (outcome) => {
          this.testing.set(false);
          this.result.set(outcome);
          this.resource.reload();
        },
        error: (error: unknown) => {
          this.testing.set(false);
          this.testError.set(error instanceof ApiError ? error : null);
        },
      });
  }

  private paintTone(element: HTMLElement, state: ServiceState): void {
    if (this.renderedState === state) return;
    const first = this.renderedState === null;
    this.renderedState = state;
    const color = STATE_COLORS[state];
    anime.remove(element);
    if (first || prefersReducedMotion()) {
      element.style.backgroundColor = color;
      return;
    }
    anime({ targets: element, backgroundColor: color, duration: 520, easing: 'easeOutQuad' });
  }

  private countLatency(
    instance: AnimeInstance | null,
    element: HTMLElement,
    value: number | null,
    text: string,
    from: number | null,
  ): AnimeInstance | null {
    this.pauseInstance(instance);
    if (value === null || prefersReducedMotion()) {
      element.textContent = text;
      return null;
    }
    const tween: LatencyTween = { value: from ?? 0 };
    return anime({
      targets: tween,
      value,
      duration: 760,
      easing: 'easeOutExpo',
      update: () => {
        element.textContent = formatLatency(tween.value);
      },
      complete: () => {
        element.textContent = text;
      },
    });
  }

  private revealResult(panel: HTMLElement, outcome: IntegrationTestResult): void {
    if (this.resultTimeline !== null) {
      this.resultTimeline.kill();
      this.resultTimeline = null;
    }

    const badge = this.resultBadgeRef()?.nativeElement;
    const color = outcome.ok ? STATE_COLORS.online : STATE_COLORS.offline;

    if (prefersReducedMotion()) {
      gsap.set(panel, { clearProps: 'opacity,transform' });
      if (badge !== undefined) badge.style.color = color;
      return;
    }

    if (badge !== undefined) {
      anime.remove(badge);
      anime({ targets: badge, color, duration: 520, easing: 'easeOutQuad' });
    }

    this.resultTimeline = gsap.timeline();
    this.resultTimeline
      .fromTo(
        panel,
        { opacity: 0, y: 18 },
        { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out', clearProps: 'transform' },
      )
      .fromTo(
        panel.querySelectorAll('.fact'),
        { opacity: 0, y: 10 },
        {
          opacity: 1,
          y: 0,
          duration: 0.4,
          stagger: 0.06,
          ease: 'power2.out',
          clearProps: 'transform',
        },
        '-=0.25',
      );
  }

  private startPulse(element: HTMLElement): void {
    if (this.pulseInstance !== null) return;
    if (prefersReducedMotion()) {
      element.style.opacity = '0.6';
      element.style.transform = 'scaleX(1)';
      return;
    }
    this.pulseInstance = anime({
      targets: element,
      scaleX: [0.1, 1],
      opacity: [0.28, 0.9],
      duration: 950,
      easing: 'easeInOutSine',
      direction: 'alternate',
      loop: true,
    });
  }

  private stopPulse(): void {
    if (this.pulseInstance === null) return;
    this.pulseInstance.pause();
    const element = this.pulseRef()?.nativeElement;
    if (element !== undefined) anime.remove(element);
    this.pulseInstance = null;
  }

  private pauseInstance(instance: AnimeInstance | null): void {
    if (instance === null) return;
    instance.pause();
  }
}
