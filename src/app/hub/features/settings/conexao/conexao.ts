import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { Teardown } from '../../../../core/teardown';
import {
  ApiConfigService,
  NotificationStore,
  PlatformStatusService,
  ServiceStatus,
  killMotion,
  reveal,
  scramble,
} from '../../../core';
import {
  HubButton,
  HubCard,
  HubCopy,
  HubField,
  HubInput,
  HubPage,
  HubStatusPill,
  HubToolbar,
  formatDateTime,
} from '../../../shared';
import {
  BASE_URL_ORIGIN_DETAILS,
  BASE_URL_ORIGIN_LABELS,
  BaseUrlOrigin,
  baseUrlOrigin,
  checkBaseUrl,
  resolvedApiAddress,
  storageAvailable,
} from '../connection';
import { MotionHandle, startChecking, stopChecking } from '../settings-motion';
import { readControlValue } from '../settings-form';

interface ServiceRow {
  readonly key: string;
  readonly label: string;
  readonly source: string;
  readonly status: ServiceStatus;
}

@Component({
  selector: 'hub-settings-conexao',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HubPage, HubToolbar, HubCard, HubField, HubInput, HubButton, HubStatusPill, HubCopy],
  styleUrl: './conexao.scss',
  template: `
    <hub-page
      eyebrow="Configurações"
      title="Conexão com a API"
      subtitle="Esta é a única tela da plataforma que funciona inteiramente no cliente. Tudo o que está aqui é gravado no navegador; nada depende do backend para ser exibido."
    >
      <ng-container hub-page-actions>
        <button
          hub-button
          variant="ghost"
          size="sm"
          type="button"
          [disabled]="!configured()"
          (click)="verificar()"
        >
          Verificar agora
        </button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <span class="conexao__pulse" #pulse>
            <hub-status-pill
              [state]="api().state"
              label="API"
              [detail]="api().detail ?? ''"
              [latencyMs]="api().latencyMs"
            />
          </span>
        </ng-container>
        <ng-container hub-toolbar-end>
          <span class="conexao__addr" #address aria-live="polite"></span>
          @if (resolved(); as endereco) {
            <hub-copy [value]="endereco" label="Copiar endereço" />
          }
        </ng-container>
      </hub-toolbar>

      <div class="conexao">
        <hub-card
          #block
          class="conexao__block"
          title="Endereço base do backend"
          subtitle="Informe o host do serviço Go + Gin. O cliente acrescenta /v1 a cada requisição."
        >
          <hub-field
            label="URL base"
            for="conexao-base-url"
            hint="Exemplos aceitos: https://api.sylux.dev ou http://localhost:8080"
            [error]="erroVisivel() ?? ''"
          >
            <input
              hubInput
              id="conexao-base-url"
              type="url"
              inputmode="url"
              autocomplete="off"
              spellcheck="false"
              placeholder="https://api.sylux.dev"
              [value]="draft()"
              (input)="onDraft($event)"
              (blur)="tocar()"
            />
          </hub-field>

          @if (aviso(); as texto) {
            <p class="conexao__hint conexao__hint--warn">{{ texto }}</p>
          }

          <p class="conexao__hint">
            A validação feita aqui é de conveniência: protocolo http ou https, host presente, sem
            parâmetros de consulta. Quem aceita ou recusa o endereço de verdade é o backend, na
            resposta a /healthz e /readyz.
          </p>

          <ng-container hub-card-actions>
            <button
              hub-button
              variant="solid"
              size="sm"
              type="button"
              [disabled]="draft().trim().length === 0"
              (click)="salvar()"
            >
              Salvar e verificar
            </button>
            <button
              hub-button
              variant="line"
              size="sm"
              type="button"
              [disabled]="!configured()"
              (click)="remover()"
            >
              Remover configuração
            </button>
          </ng-container>
        </hub-card>

        <hub-card
          #block
          class="conexao__block"
          title="Resultado real da verificação"
          subtitle="Cada linha abaixo é o que o navegador recebeu. Nenhum estado é presumido."
        >
          <ul class="conexao__services">
            @for (row of services(); track row.key) {
              <li class="conexao__service">
                <hub-status-pill
                  [state]="row.status.state"
                  [label]="row.label"
                  [detail]="row.status.detail ?? ''"
                  [latencyMs]="row.status.latencyMs"
                />
                <span class="conexao__source">{{ row.source }}</span>
                <span class="conexao__when">{{ quando(row.status) }}</span>
              </li>
            }
          </ul>

          <p class="conexao__hint">{{ diagnostico() }}</p>

          <ng-container hub-card-footer>
            <span class="conexao__hint">
              Status 0 no navegador não distingue host inacessível, TLS recusado e bloqueio de CORS.
              404 significa que o host respondeu, mas não expõe /v1/healthz. Enquanto não houver
              resposta, o estado permanece como está escrito acima.
            </span>
          </ng-container>
        </hub-card>

        <hub-card #block class="conexao__block" title="Origem da configuração">
          <dl class="conexao__facts">
            <div class="conexao__fact">
              <dt>Origem efetiva</dt>
              <dd>{{ origemLabel() }}</dd>
            </div>
            <div class="conexao__fact">
              <dt>Detalhe</dt>
              <dd class="conexao__mono">{{ origemDetalhe() }}</dd>
            </div>
            <div class="conexao__fact">
              <dt>URL base gravada</dt>
              <dd class="conexao__mono">{{ baseUrl() ?? 'não definida' }}</dd>
            </div>
            <div class="conexao__fact">
              <dt>Endereço resolvido</dt>
              <dd class="conexao__mono">{{ resolved() ?? 'não definido' }}</dd>
            </div>
            <div class="conexao__fact">
              <dt>Armazenamento local</dt>
              <dd>{{ armazenamento() }}</dd>
            </div>
          </dl>

          <p class="conexao__hint">
            Uma variável global injetada na página tem precedência sobre o armazenamento local.
            Remover a configuração apaga apenas o valor gravado neste navegador; se houver variável
            global, ela volta a valer.
          </p>
        </hub-card>

        <hub-card #block class="conexao__block" title="Sem backend apontado">
          <p class="conexao__text">
            O backend Go + Gin da SYLUX ainda não existe. Enquanto não houver um endereço que
            responda, toda tela da plataforma exibe o estado real da própria requisição — não
            configurado, erro de rede, tempo esgotado ou falha do servidor — e nenhuma delas inventa
            registro, indicador, série ou nome para preencher espaço vazio.
          </p>
          <p class="conexao__text">
            As demais telas de configuração dependem de GET /settings e PUT /settings. Sem resposta
            do backend, os campos ficam vazios e a tela declara que a configuração não foi
            carregada.
          </p>
        </hub-card>
      </div>
    </hub-page>
  `,
})
export class SettingsConexao implements AfterViewInit, OnDestroy {
  private readonly config = inject(ApiConfigService);
  private readonly status = inject(PlatformStatusService);
  private readonly notifications = inject(NotificationStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  private readonly address = viewChild<ElementRef<HTMLElement>>('address');
  private readonly pulseHost = viewChild<ElementRef<HTMLElement>>('pulse');
  private readonly blocks = viewChildren<ElementRef<HTMLElement>>('block');

  private pulseInstance: MotionHandle | null = null;

  protected readonly baseUrl = this.config.baseUrl;
  protected readonly configured = this.config.configured;
  protected readonly api = this.status.api;

  protected readonly draft = signal(this.config.baseUrl() ?? '');
  protected readonly touched = signal(false);

  protected readonly check = computed(() => checkBaseUrl(this.draft()));
  protected readonly resolved = computed(() => resolvedApiAddress(this.baseUrl()));

  protected readonly erroVisivel = computed<string | null>(() => {
    if (!this.touched()) return null;
    if (this.draft().trim().length === 0) return null;
    return this.check().message;
  });

  protected readonly aviso = computed<string | null>(() => {
    if (this.draft().trim().length === 0) return null;
    return this.check().warning;
  });

  protected readonly verificando = computed(() => this.status.api().state === 'checking');

  protected readonly services = computed<readonly ServiceRow[]>(() => [
    { key: 'api', label: 'API', source: 'GET /v1/healthz', status: this.status.api() },
    {
      key: 'database',
      label: 'Postgres',
      source: 'GET /v1/readyz',
      status: this.status.database(),
    },
    { key: 'cache', label: 'Redis', source: 'GET /v1/readyz', status: this.status.cache() },
    { key: 'worker', label: 'Worker', source: 'GET /v1/readyz', status: this.status.worker() },
  ]);

  protected readonly origem = computed<BaseUrlOrigin>(() => baseUrlOrigin(this.baseUrl()));
  protected readonly origemLabel = computed(() => BASE_URL_ORIGIN_LABELS[this.origem()]);
  protected readonly origemDetalhe = computed(() => BASE_URL_ORIGIN_DETAILS[this.origem()]);

  protected readonly armazenamento = computed(() =>
    storageAvailable()
      ? 'Disponível neste navegador'
      : 'Indisponível: a URL base vale apenas nesta aba',
  );

  protected readonly diagnostico = computed<string>(() => {
    const api = this.status.api();
    if (api.state === 'unconfigured') {
      return 'Nenhum endereço configurado. Nenhuma requisição foi emitida, então não há o que reportar.';
    }
    if (api.state === 'checking') {
      return 'Requisição em andamento para /healthz e /readyz no endereço resolvido.';
    }
    if (api.state === 'online') {
      return 'O backend respondeu /healthz. Os componentes acima vêm do corpo de /readyz; o que ele não reportar continua marcado como não reportado.';
    }
    if (api.state === 'degraded') {
      return 'O backend respondeu, mas declarou degradação em pelo menos um componente de /readyz.';
    }
    const detail = api.detail ?? 'sem detalhe na resposta';
    return `Última tentativa falhou: ${detail}.`;
  });

  constructor() {
    effect(() => {
      const element = this.address()?.nativeElement;
      const value = this.resolved();
      if (element === undefined) return;
      scramble(element, value ?? 'endereço não definido');
    });

    effect(() => {
      const element = this.pulseHost()?.nativeElement;
      const checking = this.verificando();
      if (element === undefined) return;
      if (checking) {
        this.pulseInstance = startChecking(element);
        return;
      }
      stopChecking(this.pulseInstance, element);
      this.pulseInstance = null;
    });
  }

  ngAfterViewInit(): void {
    const elements = this.blocks().map((ref) => ref.nativeElement);
    if (elements.length > 0) reveal(elements, { y: 16, stagger: 0.07 });
    this.teardown.onDispose(() => {
      const element = this.pulseHost()?.nativeElement;
      if (element !== undefined) stopChecking(this.pulseInstance, element);
      this.pulseInstance = null;
    });
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
    killMotion(this.host.nativeElement);
  }

  protected onDraft(event: Event): void {
    this.draft.set(readControlValue(event));
  }

  protected tocar(): void {
    this.touched.set(true);
  }

  protected quando(status: ServiceStatus): string {
    return status.checkedAt === null ? 'sem verificação' : formatDateTime(status.checkedAt);
  }

  protected salvar(): void {
    this.touched.set(true);
    const result = this.check();
    if (!result.ok || result.normalized === null) {
      this.notifications.push({
        tone: 'warning',
        title: 'URL base recusada pelo cliente',
        detail: result.message,
      });
      return;
    }

    try {
      this.config.setBaseUrl(result.normalized);
    } catch (cause: unknown) {
      this.notifications.push({
        tone: 'danger',
        title: 'Não foi possível gravar a URL base',
        detail: cause instanceof Error ? cause.message : null,
      });
      return;
    }

    this.draft.set(result.normalized);
    this.notifications.push({
      tone: 'info',
      title: 'URL base definida',
      detail: `Verificando ${result.normalized}/v1/healthz e /v1/readyz.`,
    });
    this.status.refresh();
  }

  protected remover(): void {
    this.config.clear();
    this.draft.set(this.config.baseUrl() ?? '');
    this.touched.set(false);
    this.notifications.push({
      tone: 'info',
      title: 'Configuração removida',
      detail: 'A plataforma volta ao estado não configurado neste navegador.',
    });
  }

  protected verificar(): void {
    this.status.refresh();
  }
}
