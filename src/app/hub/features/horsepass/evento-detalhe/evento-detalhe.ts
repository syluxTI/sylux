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
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs/operators';
import { killMotion } from '../../../core';
import {
  HubButton,
  HubCard,
  HubCopy,
  HubDateTimePipe,
  HubMetric,
  HubPage,
  HubSparkline,
  HubState,
  HubTable,
  HubToolbar,
} from '../../../shared';
import { Teardown } from '../../../../core/teardown';
import { HorsepassService } from '../horsepass.service';
import {
  HORSEPASS_EVENT_STATUS_LABELS,
  HORSEPASS_TICKET_TIER_LABELS,
  HORSEPASS_VALIDATION_METHOD_LABELS,
  HorsepassEventDetail,
} from '../horsepass.model';
import { enterScreen, revealRows } from '../motion/horsepass-motion';

@Component({
  selector: 'hub-horsepass-evento-detalhe',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HubPage,
    HubToolbar,
    HubState,
    HubCard,
    HubMetric,
    HubTable,
    HubButton,
    HubCopy,
    HubSparkline,
    HubDateTimePipe,
  ],
  templateUrl: './evento-detalhe.html',
  styleUrl: './evento-detalhe.scss',
})
export class HorsepassEventoDetalhe implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly service = inject(HorsepassService);
  private readonly teardown = new Teardown();
  private readonly route = inject(ActivatedRoute);

  protected readonly id = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id') ?? '')),
    { initialValue: '' },
  );

  protected readonly statusLabels = HORSEPASS_EVENT_STATUS_LABELS;
  protected readonly tierLabels = HORSEPASS_TICKET_TIER_LABELS;
  protected readonly methodLabels = HORSEPASS_VALIDATION_METHOD_LABELS;

  protected readonly res = this.service.eventResource(this.id);

  protected readonly detail = computed<HorsepassEventDetail | null>(() => this.res.data());

  protected readonly titulo = computed(() => this.detail()?.event.name ?? 'Evento');

  protected readonly vazio = computed(() => this.detail() === null);

  protected readonly arrivals = computed<readonly number[]>(
    () => this.detail()?.checkins?.arrivalsByHour.map((entry) => entry.count) ?? [],
  );

  protected readonly qrPercent = computed(() => {
    const share = this.detail()?.checkins?.qrShare ?? null;
    return share === null ? null : share * 100;
  });

  constructor() {
    effect(() => {
      if (this.id().length === 0) return;
      this.res.reload();
    });

    effect(() => {
      if (this.res.state() !== 'ready') return;
      this.teardown.raf(() => revealRows(this.host.nativeElement, this.teardown));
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
