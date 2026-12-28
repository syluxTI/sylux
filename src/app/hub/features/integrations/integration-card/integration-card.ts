import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import anime from 'animejs';
import { Teardown } from '../../../../core/teardown';
import { SERVICE_STATE_LABELS, ServiceState, prefersReducedMotion } from '../../../core';
import { HubButton, HubStatusPill, formatLatency, formatRelative } from '../../../shared';
import { IntegrationChecks } from '../integration-checks/integration-checks';
import {
  INTEGRATION_KIND_BADGES,
  Integration,
  IntegrationId,
  IntegrationTestResult,
  missingRequiredSettings,
} from '../integrations.model';

const STATE_COLORS: Readonly<Record<ServiceState, string>> = {
  unconfigured: 'rgba(240, 238, 230, 0.3)',
  checking: '#9a6b12',
  online: '#1c7f4e',
  degraded: '#9a6b12',
  offline: '#e8503a',
};

type AnimeInstance = ReturnType<typeof anime>;

interface LatencyTween {
  value: number;
}

@Component({
  selector: 'hub-integration-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, HubButton, HubStatusPill, IntegrationChecks],
  styleUrl: './integration-card.scss',
  host: { '[attr.data-state]': 'integration().state' },
  template: `
    <span class="tone" #tone aria-hidden="true"></span>

    <header class="head">
      <div class="ident">
        <span class="kind">{{ kindBadge() }}</span>
        <h3 class="name">{{ integration().name }}</h3>
        <span class="slug">{{ integration().id }}</span>
      </div>
      <hub-status-pill
        [state]="integration().state"
        [label]="stateLabel()"
        [detail]="versionLabel()"
        [latencyMs]="integration().latencyMs"
      />
    </header>

    @if (testing()) {
      <span class="scan" #scan aria-hidden="true"></span>
      <p class="running" role="status">Teste em andamento contra a API da plataforma.</p>
    }

    <dl class="facts">
      <div class="fact">
        <dt>Endereço</dt>
        <dd class="mono">{{ address() }}</dd>
      </div>
      <div class="fact">
        <dt>Latência</dt>
        <dd class="mono" #latency>{{ latencyText() }}</dd>
      </div>
      <div class="fact">
        <dt>Última verificação</dt>
        <dd class="mono">{{ lastChecked() }}</dd>
      </div>
      <div class="fact">
        <dt>Última sincronização</dt>
        <dd class="mono">{{ lastSync() }}</dd>
      </div>
    </dl>

    @if (missingLabels() !== null) {
      <p class="pending">
        Configuração incompleta — faltam
        <span class="mono">{{ missingLabels() }}</span>
      </p>
    }

    @if (result(); as outcome) {
      <p class="outcome" [attr.data-ok]="outcome.ok">
        {{ outcome.ok ? 'Último teste respondeu' : 'Último teste falhou' }}
        <span class="mono">{{ resultWhen() }}</span>
        @if (outcome.message !== null) {
          <span class="outcome-message">{{ outcome.message }}</span>
        }
      </p>
    }

    <section class="checks-block">
      <h4 class="label">Verificações</h4>
      <hub-integration-checks [checks]="integration().checks" [emptyLabel]="checksEmpty()" />
    </section>

    <footer class="actions">
      <button
        hub-button
        variant="line"
        size="sm"
        [loading]="testing()"
        (click)="requestTest.emit(integration().id)"
      >
        Testar conexão
      </button>
      <a hub-button variant="ghost" size="sm" [routerLink]="[integration().id]">Configurar</a>
    </footer>
  `,
})
export class IntegrationCard implements OnDestroy {
  readonly integration = input.required<Integration>();
  readonly testing = input(false);
  readonly result = input<IntegrationTestResult | null>(null);

  readonly requestTest = output<IntegrationId>();

  private readonly teardown = new Teardown();
  private readonly toneRef = viewChild<ElementRef<HTMLElement>>('tone');
  private readonly scanRef = viewChild<ElementRef<HTMLElement>>('scan');
  private readonly latencyRef = viewChild<ElementRef<HTMLElement>>('latency');

  private scanInstance: AnimeInstance | null = null;
  private latencyInstance: AnimeInstance | null = null;
  private renderedLatency: number | null = null;
  private renderedState: ServiceState | null = null;

  protected readonly kindBadge = computed(() => INTEGRATION_KIND_BADGES[this.integration().kind]);
  protected readonly stateLabel = computed(() => SERVICE_STATE_LABELS[this.integration().state]);
  protected readonly address = computed(
    () => this.integration().baseUrl ?? 'endereço não apontado',
  );
  protected readonly versionLabel = computed(() => this.integration().version ?? '');
  protected readonly latencyText = computed(() => {
    const value = this.integration().latencyMs;
    return value === null ? 'sem medição' : formatLatency(value);
  });
  protected readonly lastChecked = computed(() => {
    const value = this.integration().lastCheckedAt;
    return value === null ? 'nunca verificada' : formatRelative(value);
  });
  protected readonly lastSync = computed(() => {
    const value = this.integration().lastSyncAt;
    return value === null ? 'nunca sincronizada' : formatRelative(value);
  });
  protected readonly resultWhen = computed(() => {
    const outcome = this.result();
    return outcome === null ? '' : formatRelative(outcome.checkedAt);
  });
  protected readonly checksEmpty = computed(() =>
    this.integration().configured
      ? 'A API não reportou verificações para esta conexão.'
      : 'Sem verificações: a conexão ainda não foi configurada.',
  );
  protected readonly missingLabels = computed(() => {
    const missing = missingRequiredSettings(this.integration());
    if (missing.length === 0) return null;
    return missing.map((setting) => setting.label).join(', ');
  });

  constructor() {
    effect(() => {
      const element = this.toneRef()?.nativeElement;
      const state = this.integration().state;
      if (element === undefined) return;
      this.paintTone(element, state);
    });

    effect(() => {
      const element = this.latencyRef()?.nativeElement;
      const value = this.integration().latencyMs;
      const text = this.latencyText();
      if (element === undefined) return;
      this.renderLatency(element, value, text);
    });

    effect(() => {
      const running = this.testing();
      const element = this.scanRef()?.nativeElement;
      if (!running || element === undefined) {
        this.stopScan();
        return;
      }
      this.startScan(element);
    });

    this.teardown.onDispose(() => {
      this.stopScan();
      if (this.latencyInstance !== null) {
        this.latencyInstance.pause();
        this.latencyInstance = null;
      }
      const tone = this.toneRef()?.nativeElement;
      if (tone !== undefined) anime.remove(tone);
      const latency = this.latencyRef()?.nativeElement;
      if (latency !== undefined) anime.remove(latency);
    });
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
  }

  private paintTone(element: HTMLElement, state: ServiceState): void {
    const color = STATE_COLORS[state];
    if (this.renderedState === state) return;
    const first = this.renderedState === null;
    this.renderedState = state;
    anime.remove(element);
    if (first || prefersReducedMotion()) {
      element.style.backgroundColor = color;
      return;
    }
    anime({
      targets: element,
      backgroundColor: color,
      duration: 480,
      easing: 'easeOutQuad',
    });
  }

  private renderLatency(element: HTMLElement, value: number | null, text: string): void {
    if (this.renderedLatency === value) return;
    const previous = this.renderedLatency;
    this.renderedLatency = value;

    if (this.latencyInstance !== null) {
      this.latencyInstance.pause();
      this.latencyInstance = null;
    }

    if (value === null || prefersReducedMotion()) {
      element.textContent = text;
      return;
    }

    const tween: LatencyTween = { value: previous ?? 0 };
    this.latencyInstance = anime({
      targets: tween,
      value,
      duration: 720,
      easing: 'easeOutExpo',
      update: () => {
        element.textContent = formatLatency(tween.value);
      },
      complete: () => {
        element.textContent = text;
      },
    });
  }

  private startScan(element: HTMLElement): void {
    if (this.scanInstance !== null) return;
    if (prefersReducedMotion()) {
      element.style.opacity = '0.6';
      element.style.transform = 'scaleX(1)';
      return;
    }
    this.scanInstance = anime({
      targets: element,
      scaleX: [0.08, 1],
      opacity: [0.25, 0.85],
      duration: 1100,
      easing: 'easeInOutSine',
      direction: 'alternate',
      loop: true,
    });
  }

  private stopScan(): void {
    if (this.scanInstance === null) return;
    this.scanInstance.pause();
    const element = this.scanRef()?.nativeElement;
    if (element !== undefined) anime.remove(element);
    this.scanInstance = null;
  }
}
