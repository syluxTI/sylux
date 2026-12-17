import { Injectable, Signal, inject } from '@angular/core';
import { Observable, forkJoin, of } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiClient, ApiResource, apiResource } from '../../core';
import { Page } from '../../core/models/pagination';
import {
  AdminSessionInfo,
  AuthEvent,
  AuthEventQuery,
  RateLimitRule,
  SecurityPosture,
} from './security.model';
import {
  parseAdminSessions,
  parseAuthEventPage,
  parseRateLimits,
  parseSecurityPosture,
} from './security.parse';

export const SECURITY_SESSIONS_PATH = '/security/sessions';
export const SECURITY_AUTH_EVENTS_PATH = '/security/auth-events';
export const SECURITY_RATE_LIMITS_PATH = '/security/rate-limits';
export const SECURITY_POSTURE_PATH = '/security/posture';

@Injectable({ providedIn: 'root' })
export class SecurityService {
  private readonly api = inject(ApiClient);

  sessions(): Observable<readonly AdminSessionInfo[]> {
    return this.api.get<unknown>(SECURITY_SESSIONS_PATH).pipe(map(parseAdminSessions));
  }

  sessionsResource(): ApiResource<readonly AdminSessionInfo[]> {
    return apiResource<readonly AdminSessionInfo[]>(() => this.sessions());
  }

  revokeSession(id: string): Observable<void> {
    return this.api
      .del<unknown>(`${SECURITY_SESSIONS_PATH}/${encodeURIComponent(id)}`)
      .pipe(map(() => undefined));
  }

  revokeSessions(ids: readonly string[]): Observable<number> {
    if (ids.length === 0) return of(0);
    return forkJoin(ids.map((id) => this.revokeSession(id))).pipe(map((done) => done.length));
  }

  authEvents(query: AuthEventQuery): Observable<Page<AuthEvent>> {
    return this.api
      .get<unknown>(SECURITY_AUTH_EVENTS_PATH, {
        params: {
          page: query.page,
          pageSize: query.pageSize,
          kind: query.kind,
          from: query.from,
          to: query.to,
        },
      })
      .pipe(map((payload) => parseAuthEventPage(payload, query.pageSize)));
  }

  authEventsResource(
    query: Signal<AuthEventQuery>,
    options?: { auto?: boolean },
  ): ApiResource<Page<AuthEvent>> {
    return apiResource<Page<AuthEvent>>(() => this.authEvents(query()), options);
  }

  rateLimits(): Observable<readonly RateLimitRule[]> {
    return this.api.get<unknown>(SECURITY_RATE_LIMITS_PATH).pipe(map(parseRateLimits));
  }

  rateLimitsResource(): ApiResource<readonly RateLimitRule[]> {
    return apiResource<readonly RateLimitRule[]>(() => this.rateLimits());
  }

  posture(): Observable<SecurityPosture> {
    return this.api.get<unknown>(SECURITY_POSTURE_PATH).pipe(map(parseSecurityPosture));
  }

  postureResource(): ApiResource<SecurityPosture> {
    return apiResource<SecurityPosture>(() => this.posture());
  }
}
