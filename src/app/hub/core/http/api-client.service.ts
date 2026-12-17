import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, Subject, defer, fromEvent, throwError, timer } from 'rxjs';
import { catchError, retry, takeUntil, timeout } from 'rxjs/operators';
import { ApiConfigService } from '../config/api-config.service';
import { API_ERROR_TITLES, ApiError, ApiErrorDetail, ApiErrorKind } from './api-error';
import { CORRELATION_HEADER, newCorrelationId } from './correlation';

export const DEFAULT_TIMEOUT_MS = 15000;
export const MAX_RETRIES = 2;
export const RETRY_BASE_DELAY_MS = 400;

export type ApiParamValue = string | number | boolean | null | undefined;

export interface ApiRequestOptions {
  params?: Record<string, ApiParamValue>;
  timeoutMs?: number;
  signal?: AbortSignal;
}

type HttpVerb = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface ErrorEnvelope {
  readonly code: string | null;
  readonly message: string | null;
  readonly details: readonly ApiErrorDetail[];
  readonly correlationId: string | null;
}

function kindForStatus(status: number): ApiErrorKind {
  if (status === 0) return 'network';
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'notfound';
  if (status === 409) return 'conflict';
  if (status === 422) return 'validation';
  if (status === 429) return 'ratelimit';
  if (status >= 500) return 'server';
  return 'unknown';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readDetails(value: unknown): readonly ApiErrorDetail[] {
  if (!Array.isArray(value)) return [];
  const out: ApiErrorDetail[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const field = typeof entry['field'] === 'string' ? entry['field'] : '';
    const message = typeof entry['message'] === 'string' ? entry['message'] : '';
    if (field === '' && message === '') continue;
    out.push({ field, message });
  }
  return out;
}

function parseEnvelope(body: unknown): ErrorEnvelope | null {
  let source: unknown = body;
  if (typeof source === 'string') {
    try {
      source = JSON.parse(source) as unknown;
    } catch {
      return null;
    }
  }
  if (!isRecord(source)) return null;
  const node = source['error'];
  if (!isRecord(node)) return null;
  return {
    code: typeof node['code'] === 'string' ? node['code'] : null,
    message: typeof node['message'] === 'string' ? node['message'] : null,
    details: readDetails(node['details']),
    correlationId: typeof node['correlationId'] === 'string' ? node['correlationId'] : null,
  };
}

export function toApiError(error: unknown, correlationId: string | null = null): ApiError {
  if (error instanceof ApiError) return error;
  if (error instanceof HttpErrorResponse) {
    const kind = kindForStatus(error.status);
    const envelope = parseEnvelope(error.error);
    return new ApiError({
      kind,
      message: envelope?.message ?? API_ERROR_TITLES[kind],
      status: error.status === 0 ? null : error.status,
      code: envelope?.code ?? null,
      details: envelope?.details ?? [],
      correlationId: envelope?.correlationId ?? correlationId,
    });
  }
  if (error instanceof Error) {
    return new ApiError({ kind: 'unknown', message: error.message, correlationId });
  }
  return new ApiError({ kind: 'unknown', message: API_ERROR_TITLES.unknown, correlationId });
}

function buildParams(params: Record<string, ApiParamValue> | undefined): HttpParams | undefined {
  if (params === undefined) return undefined;
  let built = new HttpParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined) continue;
    if (typeof value === 'string' && value.length === 0) continue;
    built = built.set(key, String(value));
  }
  return built;
}

@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfigService);
  private readonly unauthorizedSubject = new Subject<ApiError>();

  readonly unauthorized: Observable<ApiError> = this.unauthorizedSubject.asObservable();

  get<T>(path: string, options?: ApiRequestOptions): Observable<T> {
    return this.request<T>('GET', path, undefined, options);
  }

  post<T>(path: string, body?: unknown, options?: ApiRequestOptions): Observable<T> {
    return this.request<T>('POST', path, body, options);
  }

  put<T>(path: string, body?: unknown, options?: ApiRequestOptions): Observable<T> {
    return this.request<T>('PUT', path, body, options);
  }

  patch<T>(path: string, body?: unknown, options?: ApiRequestOptions): Observable<T> {
    return this.request<T>('PATCH', path, body, options);
  }

  del<T>(path: string, options?: ApiRequestOptions): Observable<T> {
    return this.request<T>('DELETE', path, undefined, options);
  }

  private request<T>(
    method: HttpVerb,
    path: string,
    body: unknown,
    options: ApiRequestOptions | undefined,
  ): Observable<T> {
    const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const abortSignal = options?.signal;

    const attempt = defer<Observable<T>>(() => {
      const url = this.config.url(path);
      if (url === null) {
        return throwError(
          () =>
            new ApiError({
              kind: 'unconfigured',
              message: API_ERROR_TITLES.unconfigured,
              retriable: false,
            }),
        );
      }

      const correlationId = newCorrelationId();
      let headers = new HttpHeaders().set(CORRELATION_HEADER, correlationId);
      if (body !== undefined) headers = headers.set('Content-Type', 'application/json');

      return this.http
        .request<T>(method, url, {
          body,
          headers,
          params: buildParams(options?.params),
          withCredentials: true,
          observe: 'body',
          responseType: 'json',
        })
        .pipe(
          timeout({
            each: timeoutMs,
            with: () =>
              throwError(
                () =>
                  new ApiError({
                    kind: 'timeout',
                    message: API_ERROR_TITLES.timeout,
                    correlationId,
                  }),
              ),
          }),
          catchError((error: unknown) => throwError(() => toApiError(error, correlationId))),
        );
    });

    const retried =
      method === 'GET'
        ? attempt.pipe(
            retry({
              count: MAX_RETRIES,
              delay: (error: unknown, attemptNumber: number) => {
                const apiError = toApiError(error);
                if (!apiError.retriable) return throwError(() => apiError);
                return timer(RETRY_BASE_DELAY_MS * Math.pow(2, attemptNumber - 1));
              },
            }),
          )
        : attempt;

    const notified = retried.pipe(
      catchError((error: unknown) => {
        const apiError = toApiError(error);
        if (apiError.kind === 'unauthorized') this.unauthorizedSubject.next(apiError);
        return throwError(() => apiError);
      }),
    );

    if (abortSignal === undefined) return notified;
    if (abortSignal.aborted) return EMPTY;
    return notified.pipe(takeUntil(fromEvent(abortSignal, 'abort')));
  }
}
