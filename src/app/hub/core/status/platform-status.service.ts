import { Injectable, Signal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, defer, fromEvent, interval, merge, of } from 'rxjs';
import { catchError, map, startWith, switchMap } from 'rxjs/operators';
import { ApiConfigService } from '../config/api-config.service';
import { ApiClient, toApiError } from '../http/api-client.service';
import { ApiError } from '../http/api-error';
import {
  SERVICE_STATE_LABELS,
  ServiceState,
  ServiceStatus,
  UNCONFIGURED_STATUS,
} from '../models/service-status';

export const STATUS_POLL_INTERVAL_MS = 30000;
export const STATUS_TIMEOUT_MS = 8000;

const NOT_REPORTED: ServiceStatus = {
  state: 'unconfigured',
  latencyMs: null,
  checkedAt: null,
  detail: 'Não reportado por /readyz',
  version: null,
};

const CHECKING: ServiceStatus = {
  state: 'checking',
  latencyMs: null,
  checkedAt: null,
  detail: null,
  version: null,
};

const COMPONENT_ALIASES: Readonly<Record<'database' | 'cache' | 'worker', readonly string[]>> = {
  database: ['database', 'postgres', 'postgresql', 'db', 'sql'],
  cache: ['cache', 'redis', 'kv'],
  worker: ['worker', 'workers', 'queue', 'outbox', 'jobs'],
};

type Timed<T> = { readonly value: T | null; readonly error: ApiError | null; readonly latencyMs: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readState(raw: unknown): ServiceState | null {
  if (raw === true) return 'online';
  if (raw === false) return 'offline';
  if (typeof raw !== 'string') return null;
  const token = raw.trim().toLowerCase();
  if (['ok', 'up', 'online', 'healthy', 'ready', 'pass', 'alive', 'serving'].includes(token)) {
    return 'online';
  }
  if (['degraded', 'warn', 'warning', 'partial'].includes(token)) return 'degraded';
  if (['down', 'offline', 'fail', 'failed', 'error', 'unhealthy', 'unavailable'].includes(token)) {
    return 'offline';
  }
  return null;
}

function readNumber(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
}

function readText(raw: unknown): string | null {
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : null;
}

function componentEntries(body: unknown): Record<string, unknown> {
  if (!isRecord(body)) return {};
  const checks = body['checks'] ?? body['components'] ?? body['services'] ?? body['dependencies'];
  if (isRecord(checks)) return checks;
  const flat: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body)) {
    if (key === 'status' || key === 'version' || key === 'uptime') continue;
    flat[key] = value;
  }
  return flat;
}

function componentStatus(
  entries: Record<string, unknown>,
  aliases: readonly string[],
  checkedAt: string,
): ServiceStatus {
  const lowered = new Map<string, unknown>();
  for (const [key, value] of Object.entries(entries)) lowered.set(key.toLowerCase(), value);

  for (const alias of aliases) {
    if (!lowered.has(alias)) continue;
    const raw = lowered.get(alias);
    if (isRecord(raw)) {
      const state = readState(raw['status'] ?? raw['state'] ?? raw['ok'] ?? raw['healthy']);
      return {
        state: state ?? 'degraded',
        latencyMs: readNumber(raw['latencyMs'] ?? raw['latency_ms'] ?? raw['latency']),
        checkedAt,
        detail: readText(raw['detail'] ?? raw['message'] ?? raw['error']),
        version: readText(raw['version']),
      };
    }
    const state = readState(raw);
    if (state !== null) {
      return { state, latencyMs: null, checkedAt, detail: null, version: null };
    }
  }

  return { ...NOT_REPORTED, checkedAt };
}

function unreachable(detail: string, checkedAt: string): ServiceStatus {
  return { state: 'offline', latencyMs: null, checkedAt, detail, version: null };
}

@Injectable({ providedIn: 'root' })
export class PlatformStatusService {
  private readonly client = inject(ApiClient);
  private readonly config = inject(ApiConfigService);

  private readonly apiValue = signal<ServiceStatus>(UNCONFIGURED_STATUS);
  private readonly databaseValue = signal<ServiceStatus>(UNCONFIGURED_STATUS);
  private readonly cacheValue = signal<ServiceStatus>(UNCONFIGURED_STATUS);
  private readonly workerValue = signal<ServiceStatus>(UNCONFIGURED_STATUS);
  private readonly checkedAtValue = signal<string | null>(null);
  private readonly busy = signal(false);

  readonly api: Signal<ServiceStatus> = this.apiValue.asReadonly();
  readonly database: Signal<ServiceStatus> = this.databaseValue.asReadonly();
  readonly cache: Signal<ServiceStatus> = this.cacheValue.asReadonly();
  readonly worker: Signal<ServiceStatus> = this.workerValue.asReadonly();
  readonly checkedAt: Signal<string | null> = this.checkedAtValue.asReadonly();
  readonly checking: Signal<boolean> = this.busy.asReadonly();

  readonly overall: Signal<ServiceState> = computed(() => {
    const states: readonly ServiceState[] = [
      this.apiValue().state,
      this.databaseValue().state,
      this.cacheValue().state,
      this.workerValue().state,
    ];
    if (states.every((state) => state === 'unconfigured')) return 'unconfigured';
    const known = states.filter((state) => state !== 'unconfigured');
    if (known.includes('offline')) return 'offline';
    if (known.includes('degraded')) return 'degraded';
    if (known.includes('checking')) return 'checking';
    return 'online';
  });

  readonly overallLabel: Signal<string> = computed(() => SERVICE_STATE_LABELS[this.overall()]);

  constructor() {
    const visible = merge(
      of(null),
      typeof document === 'undefined' ? EMPTY : fromEvent(document, 'visibilitychange'),
    ).pipe(map(() => typeof document === 'undefined' || document.visibilityState === 'visible'));

    toObservable(this.config.configured)
      .pipe(
        switchMap((configured) => {
          if (!configured) {
            this.resetToUnconfigured();
            return EMPTY;
          }
          return visible;
        }),
        switchMap((isVisible) =>
          isVisible ? interval(STATUS_POLL_INTERVAL_MS).pipe(startWith(0)) : EMPTY,
        ),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.refresh());
  }

  refresh(): void {
    if (!this.config.configured()) {
      this.resetToUnconfigured();
      return;
    }
    if (this.busy()) return;

    this.busy.set(true);
    this.apiValue.set(CHECKING);
    this.databaseValue.set(CHECKING);
    this.cacheValue.set(CHECKING);
    this.workerValue.set(CHECKING);

    this.timed<unknown>('/healthz')
      .pipe(
        switchMap((health) =>
          this.timed<unknown>('/readyz').pipe(map((ready) => ({ health, ready }))),
        ),
      )
      .subscribe({
        next: ({ health, ready }) => {
          const checkedAt = new Date().toISOString();
          this.applyHealth(health, checkedAt);
          this.applyReadiness(ready, checkedAt);
          this.checkedAtValue.set(checkedAt);
          this.busy.set(false);
        },
        error: () => {
          this.busy.set(false);
        },
      });
  }

  private timed<T>(path: string): Observable<Timed<T>> {
    return defer(() => {
      const started = performance.now();
      return this.client.get<T>(path, { timeoutMs: STATUS_TIMEOUT_MS }).pipe(
        map((value): Timed<T> => ({
          value,
          error: null,
          latencyMs: Math.round(performance.now() - started),
        })),
        catchError((cause: unknown) =>
          of<Timed<T>>({
            value: null,
            error: toApiError(cause),
            latencyMs: Math.round(performance.now() - started),
          }),
        ),
      );
    });
  }

  private applyHealth(result: Timed<unknown>, checkedAt: string): void {
    if (result.error !== null) {
      this.apiValue.set({
        state: result.error.kind === 'unconfigured' ? 'unconfigured' : 'offline',
        latencyMs: result.latencyMs,
        checkedAt,
        detail: result.error.message,
        version: null,
      });
      return;
    }
    const body = result.value;
    const declared = isRecord(body) ? readState(body['status'] ?? body['state']) : null;
    this.apiValue.set({
      state: declared ?? 'online',
      latencyMs: result.latencyMs,
      checkedAt,
      detail: isRecord(body) ? readText(body['detail'] ?? body['message']) : null,
      version: isRecord(body) ? readText(body['version']) : null,
    });
  }

  private applyReadiness(result: Timed<unknown>, checkedAt: string): void {
    if (result.error !== null) {
      const detail = `/readyz indisponível: ${result.error.message}`;
      const status =
        result.error.kind === 'unconfigured'
          ? UNCONFIGURED_STATUS
          : unreachable(detail, checkedAt);
      this.databaseValue.set(status);
      this.cacheValue.set(status);
      this.workerValue.set(status);
      return;
    }

    const entries = componentEntries(result.value);
    this.databaseValue.set(componentStatus(entries, COMPONENT_ALIASES.database, checkedAt));
    this.cacheValue.set(componentStatus(entries, COMPONENT_ALIASES.cache, checkedAt));
    this.workerValue.set(componentStatus(entries, COMPONENT_ALIASES.worker, checkedAt));

    const declared = isRecord(result.value)
      ? readState((result.value as Record<string, unknown>)['status'])
      : null;
    if (declared === 'degraded' && this.apiValue().state === 'online') {
      this.apiValue.update((current) => ({ ...current, state: 'degraded' }));
    }
  }

  private resetToUnconfigured(): void {
    this.apiValue.set(UNCONFIGURED_STATUS);
    this.databaseValue.set(UNCONFIGURED_STATUS);
    this.cacheValue.set(UNCONFIGURED_STATUS);
    this.workerValue.set(UNCONFIGURED_STATUS);
    this.checkedAtValue.set(null);
    this.busy.set(false);
  }
}
