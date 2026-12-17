import { ServiceState, ServiceStatus } from '../../core';

export type ProductKey = 'aquiles' | 'loopgate' | 'horsepass';

export const NO_VALUE = '—';

export const ACTIVITY_EVENT_HALF_POINT = 50;

export const ACTIVITY_HEALTH_WEIGHT = 0.65;

export const ACTIVITY_VOLUME_WEIGHT = 0.35;

export const RECENT_AUDIT_PAGE_SIZE = 10;

export interface ProductDescriptor {
  readonly key: ProductKey;
  readonly name: string;
  readonly role: string;
  readonly route: string;
}

export const DASHBOARD_PRODUCTS: readonly ProductDescriptor[] = [
  {
    key: 'aquiles',
    name: 'AquilesCRM',
    role: 'Recursos do CRM',
    route: '/hub/aquiles',
  },
  {
    key: 'loopgate',
    name: 'Loopgate',
    role: 'Recursos do linktree',
    route: '/hub/loopgate',
  },
  {
    key: 'horsepass',
    name: 'Horsepass',
    role: 'Recursos financeiros e de credenciamento',
    route: '/hub/horsepass',
  },
] as const;

export type ProductMetricFormat =
  'number' | 'currency' | 'percent' | 'duration' | 'bytes' | 'latency';

export interface ProductSummaryMetric {
  readonly key?: string | null;
  readonly label?: string | null;
  readonly value?: number | null;
  readonly unit?: string | null;
  readonly format?: ProductMetricFormat | null;
}

export interface ProductSummary {
  readonly product?: ProductKey | null;
  readonly status?: ServiceState | null;
  readonly statusDetail?: string | null;
  readonly headline?: ProductSummaryMetric | null;
  readonly metrics?: readonly ProductSummaryMetric[] | null;
  readonly lastEventAt?: string | null;
  readonly updatedAt?: string | null;
}

export interface DashboardProductCounts {
  readonly aquiles?: number | null;
  readonly loopgate?: number | null;
  readonly horsepass?: number | null;
}

export interface DashboardOverview {
  readonly generatedAt?: string | null;
  readonly periodHours?: number | null;
  readonly records?: DashboardProductCounts | null;
  readonly auditEvents?: number | null;
  readonly errorRatePercent?: number | null;
  readonly averageLatencyMs?: number | null;
  readonly pendingAsyncOperations?: number | null;
  readonly connectedIntegrations?: number | null;
  readonly totalIntegrations?: number | null;
}

export interface DashboardAuditEvent {
  readonly id?: string | null;
  readonly product?: string | null;
  readonly eventType?: string | null;
  readonly entity?: string | null;
  readonly entityId?: string | null;
  readonly actor?: string | null;
  readonly occurredAt?: string | null;
  readonly correlationId?: string | null;
}

export interface DashboardServiceRow {
  readonly key: string;
  readonly label: string;
  readonly status: ServiceStatus;
}

export interface DashboardIndicator {
  readonly key: string;
  readonly label: string;
  readonly value: number | null;
  readonly unit: string;
  readonly hint: string;
  readonly decimals: number;
}

export function productName(key: string | null | undefined): string {
  if (typeof key !== 'string' || key.trim().length === 0) return NO_VALUE;
  const token = key.trim().toLowerCase();
  const found = DASHBOARD_PRODUCTS.find((product) => product.key === token);
  return found?.name ?? key.trim();
}

export function healthScore(statuses: readonly ServiceStatus[]): number | null {
  const known = statuses.filter(
    (status) => status.state !== 'unconfigured' && status.state !== 'checking',
  );
  if (known.length === 0) return null;
  const sum = known.reduce((acc, status) => {
    if (status.state === 'online') return acc + 1;
    if (status.state === 'degraded') return acc + 0.5;
    return acc;
  }, 0);
  return sum / known.length;
}

export function volumeScore(events: number | null): number | null {
  if (events === null || !Number.isFinite(events) || events < 0) return null;
  return events / (events + ACTIVITY_EVENT_HALF_POINT);
}

export function activityLevelFrom(health: number | null, volume: number | null): number | null {
  if (health === null && volume === null) return null;
  if (volume === null) return clamp01(health ?? 0);
  if (health === null) return clamp01(volume);
  return clamp01(health * ACTIVITY_HEALTH_WEIGHT + volume * ACTIVITY_VOLUME_WEIGHT);
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}
