import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { UNCONFIGURED_STATUS, ServiceStatus, killMotion, prefersReducedMotion, pulse } from '../../../core';
import {
  HubButton,
  HubCard,
  HubDateTimePipe,
  HubMetric,
  HubPage,
  HubRelativePipe,
  HubState,
  HubStatusPill,
  HubTable,
  HubToolbar,
} from '../../../shared';
import { Teardown } from '../../../../core/teardown';
import { HorsepassService } from '../horsepass.service';
import {
  HORSEPASS_INCIDENT_KIND_LABELS,
  HORSEPASS_VALIDATION_METHOD_LABELS,
  HORSEPASS_VALIDATION_OUTCOME_LABELS,
  HorsepassAccreditation,
} from '../horsepass.model';
import { enterScreen, revealRows } from '../motion/horsepass-motion';

const PULSE_INTERVAL_MS = 2600;

@Component({
  selector: 'hub-horsepass-credenciamento',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HubPage,
    HubToolbar,
    HubState,
    HubCard,
    HubMetric,
    HubStatusPill,
    HubTable,
    HubButton,
    HubDateTimePipe,
    HubRelativePipe,
  ],
  templateUrl: './credenciamento.html',
  styleUrl: './credenciamento.scss',
})
export class HorsepassCredenciamento implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly service = inject(HorsepassService);
  private readonly teardown = new Teardown();

  protected readonly outcomeLabels = HORSEPASS_VALIDATION_OUTCOME_LABELS;
  protected readonly methodLabels = HORSEPASS_VALIDATION_METHOD_LABELS;
  protected readonly incidentLabels = HORSEPASS_INCIDENT_KIND_LABELS;

  protected readonly res = this.service.accreditationResource();

  protected readonly dados = computed<HorsepassAccreditation | null>(() => this.res.data());

  protected readonly integration = computed<ServiceStatus>(
    () => this.dados()?.integration ?? UNCONFIGURED_STATUS,
  );

  protected readonly live = computed(() => this.dados()?.event?.today?.isLive === true);

  protected readonly printing = computed(() => this.dados()?.printQueue?.printing ?? 0);

  protected readonly queued = computed(() => this.dados()?.printQueue?.pending ?? 0);

  protected readonly emAndamento = computed(() => this.live() || this.printing() > 0 || this.queued() > 0);

  protected readonly vazio = computed(() => {
    const data = this.dados();
    if (data === null) return true;
    return (
      data.event === null &&
      data.presentToday === null &&
      data.recent.length === 0 &&
      data.byCredentialer.length === 0
    );
  });

  private readonly beacon = viewChild<ElementRef<HTMLElement>>('beacon');
  private pulseTimer: number | null = null;

  constructor() {
    effect(() => {
      if (this.res.state() !== 'ready') return;
      this.teardown.raf(() => revealRows(this.host.nativeElement, this.teardown));
    });

    effect(() => {
      const element = this.beacon()?.nativeElement;
      const ativo = this.emAndamento();
      this.stopPulse();
      if (element === undefined || !ativo || prefersReducedMotion()) return;
      pulse(element);
      this.pulseTimer = this.teardown.interval(() => pulse(element), PULSE_INTERVAL_MS);
    });
  }

  ngAfterViewInit(): void {
    enterScreen(this.host.nativeElement, this.teardown);
  }

  ngOnDestroy(): void {
    this.stopPulse();
    killMotion(this.host.nativeElement);
    this.teardown.dispose();
  }

  private stopPulse(): void {
    if (this.pulseTimer === null) return;
    window.clearInterval(this.pulseTimer);
    this.pulseTimer = null;
  }
}
