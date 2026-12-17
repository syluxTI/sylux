import { DEFAULT_PAGE_SIZE, PageQuery } from '../../core';

export type AuditProduct = 'aquiles' | 'loopgate' | 'horsepass' | 'sylux';
export type AuditResult = 'success' | 'failure' | 'partial';

export interface AuditEvent {
  readonly id: string;
  readonly product: AuditProduct;
  readonly eventType: string;
  readonly entityId: string;
  readonly entityType: string;
  readonly actor: string;
  readonly occurredAt: string;
  readonly correlationId: string;
  readonly result: AuditResult;
  readonly metadata: Readonly<Record<string, unknown>>;
}

export interface AuditEventDetail extends AuditEvent {
  readonly before: Readonly<Record<string, unknown>> | null;
  readonly after: Readonly<Record<string, unknown>> | null;
}

export type OutboxStatus = 'pending' | 'processing' | 'published' | 'failed';

export interface OutboxEntry {
  readonly id: string;
  readonly eventId: string;
  readonly product: AuditProduct;
  readonly eventType: string;
  readonly status: OutboxStatus;
  readonly attempts: number;
  readonly createdAt: string;
  readonly lastAttemptAt: string | null;
  readonly lastError: string | null;
}

export interface AuditFilters {
  readonly product: AuditProduct | null;
  readonly eventType: string;
  readonly actor: string;
  readonly entityId: string;
  readonly correlationId: string;
  readonly from: string;
  readonly to: string;
  readonly result: AuditResult | null;
}

export interface AuditEventsQuery extends PageQuery, AuditFilters {}

export interface OutboxQuery extends PageQuery {
  readonly status: OutboxStatus | null;
}

export const AUDIT_PRODUCTS: readonly AuditProduct[] = [
  'aquiles',
  'loopgate',
  'horsepass',
  'sylux',
] as const;

export const AUDIT_RESULTS: readonly AuditResult[] = ['success', 'failure', 'partial'] as const;

export const OUTBOX_STATUSES: readonly OutboxStatus[] = [
  'pending',
  'processing',
  'published',
  'failed',
] as const;

export const AUDIT_PRODUCT_LABELS: Readonly<Record<AuditProduct, string>> = {
  aquiles: 'Aquiles',
  loopgate: 'LoopGate',
  horsepass: 'HorsePass',
  sylux: 'Sylux',
};

export const AUDIT_RESULT_LABELS: Readonly<Record<AuditResult, string>> = {
  success: 'Sucesso',
  failure: 'Falha',
  partial: 'Parcial',
};

export const AUDIT_RESULT_TONES: Readonly<Record<AuditResult, string>> = {
  success: 'ok',
  failure: 'hot',
  partial: 'warn',
};

export const OUTBOX_STATUS_LABELS: Readonly<Record<OutboxStatus, string>> = {
  pending: 'Pendente',
  processing: 'Processando',
  published: 'Publicado',
  failed: 'Falhou',
};

export const OUTBOX_STATUS_TONES: Readonly<Record<OutboxStatus, string>> = {
  pending: 'cold',
  processing: 'warn',
  published: 'ok',
  failed: 'hot',
};

export const OUTBOX_STATUS_DETAILS: Readonly<Record<OutboxStatus, string>> = {
  pending: 'Persistido no PostgreSQL na mesma transação do evento, ainda não entregue ao Redis.',
  processing: 'Retirado da fila por um worker, entrega em andamento.',
  published: 'Entregue aos consumidores e confirmado.',
  failed: 'Entrega esgotou as tentativas e exige intervenção.',
};

export const EMPTY_AUDIT_FILTERS: AuditFilters = {
  product: null,
  eventType: '',
  actor: '',
  entityId: '',
  correlationId: '',
  from: '',
  to: '',
  result: null,
};

export const EMPTY_AUDIT_EVENTS_QUERY: AuditEventsQuery = {
  ...EMPTY_AUDIT_FILTERS,
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE,
};

export function parseAuditProduct(value: string | null | undefined): AuditProduct | null {
  if (value === null || value === undefined) return null;
  return AUDIT_PRODUCTS.find((item) => item === value) ?? null;
}

export function parseAuditResult(value: string | null | undefined): AuditResult | null {
  if (value === null || value === undefined) return null;
  return AUDIT_RESULTS.find((item) => item === value) ?? null;
}

export function parseOutboxStatus(value: string | null | undefined): OutboxStatus | null {
  if (value === null || value === undefined) return null;
  return OUTBOX_STATUSES.find((item) => item === value) ?? null;
}

const LOCAL_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

export function toIsoInstant(value: string): string {
  const text = value.trim();
  if (text === '') return '';
  if (!LOCAL_DATETIME.test(text)) return text;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return text;
  return parsed.toISOString();
}

export function hasActiveFilters(filters: AuditFilters): boolean {
  return (
    filters.product !== null ||
    filters.result !== null ||
    filters.eventType.trim() !== '' ||
    filters.actor.trim() !== '' ||
    filters.entityId.trim() !== '' ||
    filters.correlationId.trim() !== '' ||
    filters.from !== '' ||
    filters.to !== ''
  );
}
