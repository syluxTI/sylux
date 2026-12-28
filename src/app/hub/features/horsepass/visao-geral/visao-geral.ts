import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
} from '@angular/core';
import { UNCONFIGURED_STATUS, ServiceStatus, killMotion } from '../../../core';
import {
  HubButton,
  HubCard,
  HubDateTimePipe,
  HubMetric,
  HubPage,
  HubSparkline,
  HubState,
  HubStatusPill,
  HubToolbar,
  formatNumber,
} from '../../../shared';
import { Teardown } from '../../../../core/teardown';
import { HorsepassService } from '../horsepass.service';
import {
  HORSEPASS_EVENT_STATUS_LABELS,
  HORSEPASS_REPORT_PERIOD_LABELS,
  HorsepassOverview,
} from '../horsepass.model';
import { HorsepassCentsPipe, centsToBRL } from '../horsepass.money';
import { enterScreen } from '../motion/horsepass-motion';

@Component({
  selector: 'hub-horsepass-visao-geral',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HubPage,
    HubToolbar,
    HubState,
    HubCard,
    HubMetric,
    HubStatusPill,
    HubButton,
    HubSparkline,
    HubDateTimePipe,
    HorsepassCentsPipe,
  ],
  templateUrl: './visao-geral.html',
  styleUrl: './visao-geral.scss',
})
export class HorsepassVisaoGeral implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly service = inject(HorsepassService);
  private readonly teardown = new Teardown();

  protected readonly res = this.service.overviewResource();

  protected readonly overview = computed<HorsepassOverview | null>(() => this.res.data());

  protected readonly integration = computed<ServiceStatus>(
    () => this.overview()?.integration ?? UNCONFIGURED_STATUS,
  );

  protected readonly periodLabel = computed(() => {
    const period = this.overview()?.period ?? null;
    return period === null ? '' : HORSEPASS_REPORT_PERIOD_LABELS[period];
  });

  protected readonly eventStatusLabel = computed(() => {
    const status = this.overview()?.event?.status ?? null;
    return status === null ? '' : HORSEPASS_EVENT_STATUS_LABELS[status];
  });

  protected readonly vazio = computed(() => {
    const data = this.overview();
    if (data === null) return true;
    return (
      data.event === null && data.checkins === null && data.sales === null && data.goal === null
    );
  });

  protected readonly arrivals = computed<readonly number[]>(
    () => this.overview()?.checkins?.arrivalsByHour.map((entry) => entry.count) ?? [],
  );

  protected readonly qrPercent = computed(() => {
    const share = this.overview()?.checkins?.qrShare ?? null;
    return share === null ? null : share * 100;
  });

  protected readonly manualPercent = computed(() => {
    const share = this.overview()?.checkins?.manualShare ?? null;
    return share === null ? null : share * 100;
  });

  protected readonly paidAmount = computed(() => centsToBRL(this.overview()?.sales?.paidCents));

  protected readonly awaitingAmount = computed(() =>
    centsToBRL(this.overview()?.sales?.awaitingPaymentCents),
  );

  protected readonly directAmount = computed(() =>
    centsToBRL(this.overview()?.sales?.directPaidCents),
  );

  protected readonly awaitingHint = computed(() => {
    const count = this.overview()?.sales?.awaitingPaymentCount ?? null;
    if (count === null) return '';
    return `${formatNumber(count)} ${count === 1 ? 'pedido' : 'pedidos'}`;
  });

  protected readonly goalPaidAmount = computed(() => centsToBRL(this.overview()?.goal?.paidCents));

  protected readonly goalTargetAmount = computed(() =>
    centsToBRL(this.overview()?.goal?.targetCents),
  );

  constructor() {
    effect(() => {
      if (this.res.state() !== 'ready') return;
      this.teardown.raf(() => enterScreen(this.host.nativeElement, this.teardown));
    });
  }

  ngAfterViewInit(): void {
    enterScreen(this.host.nativeElement, this.teardown);
  }

  ngOnDestroy(): void {
    killMotion(this.host.nativeElement);
    this.teardown.dispose();
  }
}
