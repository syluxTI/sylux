import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  ApiError,
  LoadState,
  ServiceState,
  countTo,
  killMotion,
  prefersReducedMotion,
} from '../../../core';
import {
  HubButton,
  HubCard,
  HubRelativePipe,
  HubState,
  HubStatusPill,
  formatBytes,
  formatCurrencyBRL,
  formatDuration,
  formatLatency,
  formatNumber,
} from '../../../shared';
import {
  NO_VALUE,
  ProductDescriptor,
  ProductSummary,
  ProductSummaryMetric,
} from '../dashboard.model';

@Component({
  selector: 'hub-product-summary-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, HubButton, HubCard, HubState, HubStatusPill, HubRelativePipe],
  templateUrl: './product-summary-card.html',
  styleUrl: './product-summary-card.scss',
})
export class ProductSummaryCard implements OnDestroy {
  readonly product = input.required<ProductDescriptor>();
  readonly state = input.required<LoadState>();
  readonly error = input<ApiError | null>(null);
  readonly summary = input<ProductSummary | null>(null);

  readonly retry = output<void>();

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly figure = viewChild<ElementRef<HTMLElement>>('figure');

  protected readonly headline = computed<ProductSummaryMetric | null>(
    () => this.summary()?.headline ?? null,
  );

  protected readonly headlineValue = computed<number | null>(() => {
    const value = this.headline()?.value;
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  });

  protected readonly headlineLabel = computed<string>(() => {
    const label = this.headline()?.label;
    return typeof label === 'string' && label.trim().length > 0
      ? label.trim()
      : 'Sem indicador principal';
  });

  protected readonly headlineText = computed<string>(() => {
    const metric = this.headline();
    if (metric === null) return NO_VALUE;
    return formatMetric(metric);
  });

  protected readonly metrics = computed<readonly ProductSummaryMetric[]>(
    () => this.summary()?.metrics ?? [],
  );

  protected readonly status = computed<ServiceState | null>(() => this.summary()?.status ?? null);

  protected readonly statusDetail = computed<string>(() => this.summary()?.statusDetail ?? '');

  protected readonly empty = computed<boolean>(() => {
    if (this.state() !== 'ready') return false;
    const summary = this.summary();
    if (summary === null) return true;
    return this.headline() === null && this.metrics().length === 0 && this.status() === null;
  });

  constructor() {
    effect(() => {
      const el = this.figure()?.nativeElement;
      if (el === undefined) return;
      const text = this.headlineText();
      const value = this.headlineValue();
      const metric = this.headline();
      if (value === null || metric === null || prefersReducedMotion()) {
        el.textContent = text;
        return;
      }
      const shape = numericShape(metric);
      if (shape === null) {
        el.textContent = text;
        return;
      }
      countTo(el, value, {
        decimals: shape.decimals,
        prefix: shape.prefix,
        suffix: shape.suffix,
      });
    });
  }

  ngOnDestroy(): void {
    killMotion(this.hostRef.nativeElement);
  }

  protected metricText(metric: ProductSummaryMetric): string {
    return formatMetric(metric);
  }

  protected metricLabel(metric: ProductSummaryMetric): string {
    const label = metric.label;
    if (typeof label === 'string' && label.trim().length > 0) return label.trim();
    const key = metric.key;
    return typeof key === 'string' && key.trim().length > 0 ? key.trim() : NO_VALUE;
  }

  protected metricKey(metric: ProductSummaryMetric, index: number): string {
    const key = metric.key;
    return typeof key === 'string' && key.trim().length > 0 ? key.trim() : `metric-${index}`;
  }
}

interface NumericShape {
  readonly decimals: number;
  readonly prefix: string;
  readonly suffix: string;
}

function numericShape(metric: ProductSummaryMetric): NumericShape | null {
  const unit =
    typeof metric.unit === 'string' && metric.unit.trim().length > 0
      ? ` ${metric.unit.trim()}`
      : '';
  switch (metric.format) {
    case 'currency':
      return { decimals: 2, prefix: 'R$ ', suffix: '' };
    case 'percent':
      return { decimals: 1, prefix: '', suffix: '%' };
    case 'latency':
    case 'duration':
    case 'bytes':
      return null;
    default:
      return { decimals: 0, prefix: '', suffix: unit };
  }
}

function formatMetric(metric: ProductSummaryMetric): string {
  const value = metric.value;
  if (typeof value !== 'number' || !Number.isFinite(value)) return NO_VALUE;
  const unit =
    typeof metric.unit === 'string' && metric.unit.trim().length > 0
      ? ` ${metric.unit.trim()}`
      : '';
  switch (metric.format) {
    case 'currency':
      return formatCurrencyBRL(value);
    case 'percent':
      return `${formatNumber(value, 1)}%`;
    case 'latency':
      return formatLatency(value);
    case 'duration':
      return formatDuration(value);
    case 'bytes':
      return formatBytes(value);
    default:
      return `${formatNumber(value, 0)}${unit}`;
  }
}
