import { Injectable, Signal, inject } from '@angular/core';
import { Observable, from, of, throwError } from 'rxjs';
import { catchError, map, mergeMap, tap } from 'rxjs/operators';
import {
  ApiClient,
  ApiConfigService,
  ApiError,
  ApiResource,
  NotificationStore,
  apiResource,
} from '../../core';
import {
  Integration,
  IntegrationId,
  IntegrationSettingValue,
  IntegrationTestResult,
  isIntegrationId,
  parseIntegration,
  parseIntegrationList,
  parseTestResult,
} from './integrations.model';

export const INTEGRATIONS_PATH = '/integrations';
export const TEST_TIMEOUT_MS = 30000;
export const TEST_CONCURRENCY = 2;

export interface IntegrationTestOutcome {
  readonly id: IntegrationId;
  readonly result: IntegrationTestResult | null;
  readonly error: ApiError | null;
}

function asApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const message = error instanceof Error ? error.message : 'Falha inesperada na conexão.';
  return new ApiError({ kind: 'unknown', message });
}

function shapeError(): ApiError {
  return new ApiError({
    kind: 'unknown',
    message: 'A API respondeu em um formato que não corresponde ao contrato de integrações.',
  });
}

@Injectable({ providedIn: 'root' })
export class IntegrationsService {
  private readonly api = inject(ApiClient);
  private readonly config = inject(ApiConfigService);
  private readonly notifications = inject(NotificationStore);

  readonly apiConfigured: Signal<boolean> = this.config.configured;
  readonly apiBaseUrl: Signal<string | null> = this.config.baseUrl;

  readonly connections: ApiResource<readonly Integration[]> = apiResource<readonly Integration[]>(
    () => this.fetchAll(),
  );

  fetchAll(): Observable<readonly Integration[]> {
    return this.api.get<unknown>(INTEGRATIONS_PATH).pipe(map((raw) => parseIntegrationList(raw)));
  }

  fetchOne(id: string): Observable<Integration> {
    if (!isIntegrationId(id)) {
      return throwError(
        () =>
          new ApiError({
            kind: 'notfound',
            message: 'Conexão desconhecida. Volte ao painel de integrações.',
            retriable: false,
          }),
      );
    }
    return this.api.get<unknown>(`${INTEGRATIONS_PATH}/${id}`).pipe(
      map((raw) => {
        const parsed = parseIntegration(raw, id);
        if (parsed === null) throw shapeError();
        return parsed;
      }),
    );
  }

  detailResource(id: () => string): ApiResource<Integration> {
    return apiResource<Integration>(() => this.fetchOne(id()));
  }

  reloadConnections(): void {
    this.connections.reload();
  }

  save(
    id: IntegrationId,
    settings: Readonly<Record<string, IntegrationSettingValue>>,
  ): Observable<Integration> {
    return this.api.put<unknown>(`${INTEGRATIONS_PATH}/${id}`, { settings }).pipe(
      map((raw) => {
        const parsed = parseIntegration(raw, id);
        if (parsed === null) throw shapeError();
        return parsed;
      }),
      tap((integration) => {
        this.patchConnection(integration);
        const pending = integration.requiredSettings.filter(
          (setting) => setting.required && !setting.present,
        ).length;
        this.notifications.push({
          tone: pending === 0 ? 'success' : 'warning',
          title: `Configuração de ${integration.name} salva`,
          detail:
            pending === 0
              ? 'Execute o teste de conexão para confirmar o estado real.'
              : `Ainda faltam ${pending} ajuste(s) obrigatório(s).`,
        });
      }),
      catchError((error: unknown) => this.fail<Integration>(error)),
    );
  }

  test(id: IntegrationId, name: string): Observable<IntegrationTestResult> {
    return this.runTest(id).pipe(
      tap(() => this.connections.reload()),
      tap((result) => {
        this.notifications.push({
          tone: result.ok ? 'success' : 'danger',
          title: result.ok ? `${name} respondeu` : `${name} não respondeu como esperado`,
          detail: result.message,
        });
      }),
      catchError((error: unknown) => this.fail<IntegrationTestResult>(error)),
    );
  }

  testEach(ids: readonly IntegrationId[]): Observable<IntegrationTestOutcome> {
    return from(ids).pipe(
      mergeMap(
        (id) =>
          this.runTest(id).pipe(
            map((result): IntegrationTestOutcome => ({ id, result, error: null })),
            catchError((error: unknown) =>
              of<IntegrationTestOutcome>({ id, result: null, error: asApiError(error) }),
            ),
          ),
        TEST_CONCURRENCY,
      ),
    );
  }

  notifyBatch(passed: number, failed: number): void {
    const total = passed + failed;
    if (total === 0) return;
    if (failed === 0) {
      this.notifications.push({
        tone: 'success',
        title: 'Todas as conexões responderam',
        detail: `${passed} de ${total} verificadas com sucesso.`,
      });
      return;
    }
    this.notifications.push({
      tone: passed === 0 ? 'danger' : 'warning',
      title: 'Verificação concluída com falhas',
      detail: `${failed} de ${total} conexões não responderam como esperado.`,
    });
  }

  private runTest(id: IntegrationId): Observable<IntegrationTestResult> {
    const startedAt = Date.now();
    return this.api
      .post<unknown>(`${INTEGRATIONS_PATH}/${id}/test`, undefined, {
        timeoutMs: TEST_TIMEOUT_MS,
      })
      .pipe(map((raw) => parseTestResult(raw, new Date(startedAt).toISOString())));
  }

  private patchConnection(integration: Integration): void {
    const current = this.connections.data();
    if (current === null) return;
    const index = current.findIndex((entry) => entry.id === integration.id);
    if (index < 0) return;
    const next = [...current];
    next[index] = integration;
    this.connections.set(next);
  }

  private fail<T>(error: unknown): Observable<T> {
    const apiError = asApiError(error);
    this.notifications.fromError(apiError);
    return throwError(() => apiError);
  }
}
