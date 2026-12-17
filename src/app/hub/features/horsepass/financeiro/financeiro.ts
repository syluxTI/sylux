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
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged, map } from 'rxjs/operators';
import { DEFAULT_PAGE_SIZE, killMotion } from '../../../core';
import {
  HubButton,
  HubCard,
  HubDateTimePipe,
  HubField,
  HubInput,
  HubMetric,
  HubPage,
  HubPagination,
  HubSelect,
  HubState,
  HubTable,
  HubToolbar,
} from '../../../shared';
import { Teardown } from '../../../../core/teardown';
import { HorsepassService } from '../horsepass.service';
import {
  HORSEPASS_ORDER_STATUS_LABELS,
  HORSEPASS_PAYMENT_METHOD_LABELS,
  HORSEPASS_RECONCILIATION_LABELS,
  HORSEPASS_REPORT_PERIODS,
  HORSEPASS_REPORT_PERIOD_LABELS,
  HorsepassPaymentMethod,
  HorsepassReconciliationStatus,
  HorsepassReportPeriod,
  HorsepassTransactionsPage,
  HorsepassTransactionsQuery,
} from '../horsepass.model';
import { HorsepassCentsPipe, centsToBRL } from '../horsepass.money';
import { enterScreen, revealRows } from '../motion/horsepass-motion';

const SEARCH_DEBOUNCE_MS = 350;

@Component({
  selector: 'hub-horsepass-financeiro',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HubPage,
    HubToolbar,
    HubState,
    HubCard,
    HubMetric,
    HubTable,
    HubPagination,
    HubField,
    HubInput,
    HubSelect,
    HubButton,
    HubDateTimePipe,
    HorsepassCentsPipe,
  ],
  templateUrl: './financeiro.html',
  styleUrl: './financeiro.scss',
})
export class HorsepassFinanceiro implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly service = inject(HorsepassService);
  private readonly teardown = new Teardown();

  protected readonly periods = HORSEPASS_REPORT_PERIODS;
  protected readonly periodLabels = HORSEPASS_REPORT_PERIOD_LABELS;
  protected readonly reconciliationLabels = HORSEPASS_RECONCILIATION_LABELS;
  protected readonly methodLabels = HORSEPASS_PAYMENT_METHOD_LABELS;
  protected readonly orderStatusLabels = HORSEPASS_ORDER_STATUS_LABELS;

  protected readonly reconciliationOptions: readonly HorsepassReconciliationStatus[] = [
    'REGISTERED',
    'CHECKED',
    'DIVERGENT',
  ];

  protected readonly methodOptions: readonly HorsepassPaymentMethod[] = [
    'PIX',
    'CREDIT',
    'DEBIT',
    'TRANSFER',
    'CASH',
  ];

  protected readonly searchInput = signal('');

  private readonly query = signal<HorsepassTransactionsQuery>({
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
    search: '',
    period: 'ALL',
    reconciliation: null,
    method: null,
  });

  protected readonly current = this.query.asReadonly();

  protected readonly res = this.service.transactionsResource(this.query);

  protected readonly pagina = computed<HorsepassTransactionsPage | null>(() => this.res.data());

  protected readonly totals = computed(() => this.pagina()?.totals ?? null);

  protected readonly totaisDisponiveis = computed(() => this.totals() !== null);

  protected readonly totalAmount = computed(() => centsToBRL(this.totals()?.amountCents));

  protected readonly pendingAmount = computed(() => centsToBRL(this.totals()?.pendingCents));

  protected readonly refundedAmount = computed(() => centsToBRL(this.totals()?.refundedCents));

  protected readonly receivableAmount = computed(() =>
    centsToBRL(this.totals()?.balanceReceivableCents),
  );

  protected readonly vazio = computed(() => (this.pagina()?.items.length ?? 0) === 0);

  constructor() {
    toObservable(this.searchInput)
      .pipe(
        map((value) => value.trim()),
        debounceTime(SEARCH_DEBOUNCE_MS),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((search) => {
        this.query.update((current) => ({ ...current, search, page: 1 }));
      });

    effect(() => {
      this.query();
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

  protected onPeriod(value: string): void {
    const period: HorsepassReportPeriod =
      this.periods.find((option) => option === value) ?? 'ALL';
    this.query.update((current) => ({ ...current, period, page: 1 }));
  }

  protected onReconciliation(value: string): void {
    const reconciliation =
      this.reconciliationOptions.find((option) => option === value) ?? null;
    this.query.update((current) => ({ ...current, reconciliation, page: 1 }));
  }

  protected onMethod(value: string): void {
    const method = this.methodOptions.find((option) => option === value) ?? null;
    this.query.update((current) => ({ ...current, method, page: 1 }));
  }

  protected onPage(page: number): void {
    this.query.update((current) => ({ ...current, page }));
  }

  protected onPageSize(pageSize: number): void {
    this.query.update((current) => ({ ...current, pageSize, page: 1 }));
  }

  protected clear(): void {
    this.searchInput.set('');
    this.query.update((current) => ({
      ...current,
      period: 'ALL',
      reconciliation: null,
      method: null,
      page: 1,
    }));
  }
}
