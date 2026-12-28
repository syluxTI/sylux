import { Injectable, Signal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, of } from 'rxjs';
import { catchError, finalize, map, shareReplay, switchMap, tap } from 'rxjs/operators';
import { ApiConfigService } from '../config/api-config.service';
import { ApiClient, toApiError } from '../http/api-client.service';
import { ApiError } from '../http/api-error';
import {
  AdminSession,
  AuthState,
  MfaChallenge,
  MfaEnrollment,
  WILDCARD_PERMISSION,
} from './admin-session.model';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readEnrollment(value: unknown): MfaEnrollment | null {
  if (!isRecord(value)) return null;
  const secret = value['secret'];
  const otpauthUri = value['otpauthUri'];
  if (typeof secret !== 'string' || secret.length === 0) return null;
  if (typeof otpauthUri !== 'string' || !otpauthUri.startsWith('otpauth://')) return null;
  return {
    secret,
    otpauthUri,
    issuer: typeof value['issuer'] === 'string' ? value['issuer'] : '',
    account: typeof value['account'] === 'string' ? value['account'] : '',
  };
}

function readChallenge(value: unknown): MfaChallenge {
  if (!isRecord(value) || typeof value['challenge'] !== 'string' || value['challenge'].length === 0) {
    throw new ApiError({
      kind: 'unknown',
      message: 'A API não devolveu a verificação em duas etapas.',
      retriable: false,
    });
  }
  return {
    challenge: value['challenge'],
    expiresAt: typeof value['expiresAt'] === 'string' ? value['expiresAt'] : '',
    enrollment: readEnrollment(value['enrollment']),
  };
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiClient);
  private readonly config = inject(ApiConfigService);

  private readonly sessionValue = signal<AdminSession | null>(null);
  private readonly stateValue = signal<AuthState>('unknown');
  private readonly errorValue = signal<ApiError | null>(null);

  private inFlight: Observable<AdminSession | null> | null = null;

  readonly session: Signal<AdminSession | null> = this.sessionValue.asReadonly();
  readonly state: Signal<AuthState> = this.stateValue.asReadonly();
  readonly error: Signal<ApiError | null> = this.errorValue.asReadonly();
  readonly permissions: Signal<readonly string[]> = computed(
    () => this.sessionValue()?.permissions ?? [],
  );
  readonly authenticated: Signal<boolean> = computed(
    () => this.stateValue() === 'authenticated' && this.sessionValue() !== null,
  );

  constructor() {
    this.api.unauthorized.pipe(takeUntilDestroyed()).subscribe(() => {
      this.sessionValue.set(null);
      this.errorValue.set(null);
      this.stateValue.set('anonymous');
      this.inFlight = null;
    });
  }

  can(permission: string): boolean {
    if (permission.length === 0) return true;
    const granted = this.permissions();
    return granted.includes(WILDCARD_PERMISSION) || granted.includes(permission);
  }

  ensureChecked(): Observable<AuthState> {
    const current = this.stateValue();
    if (current !== 'unknown' && this.inFlight === null) return of(current);
    return this.refresh().pipe(map(() => this.stateValue()));
  }

  refresh(): Observable<AdminSession | null> {
    if (!this.config.configured()) {
      this.sessionValue.set(null);
      this.errorValue.set(null);
      this.stateValue.set('unconfigured');
      return of(null);
    }

    if (this.inFlight !== null) return this.inFlight;

    this.stateValue.set('checking');

    const request = this.api.get<AdminSession>('/auth/session').pipe(
      tap((session) => {
        this.sessionValue.set(session);
        this.errorValue.set(null);
        this.stateValue.set('authenticated');
      }),
      map((session): AdminSession | null => session),
      catchError((cause: unknown) => {
        const apiError = toApiError(cause);
        this.sessionValue.set(null);
        if (apiError.kind === 'unauthorized') {
          this.errorValue.set(null);
          this.stateValue.set('anonymous');
        } else if (apiError.kind === 'unconfigured') {
          this.errorValue.set(null);
          this.stateValue.set('unconfigured');
        } else {
          this.errorValue.set(apiError);
          this.stateValue.set('error');
        }
        return of<AdminSession | null>(null);
      }),
      finalize(() => {
        this.inFlight = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    this.inFlight = request;
    return request;
  }

  login(email: string, password: string): Observable<MfaChallenge> {
    return this.api.post<unknown>('/auth/login', { email, password }).pipe(map(readChallenge));
  }

  verifyMfa(challenge: string, code: string): Observable<boolean> {
    return this.api.post<void>('/auth/mfa/verify', { challenge, code }).pipe(
      switchMap(() => {
        this.inFlight = null;
        this.stateValue.set('unknown');
        return this.refresh();
      }),
      map((session) => session !== null),
    );
  }

  logout(): Observable<void> {
    return this.api.post<void>('/auth/logout').pipe(
      tap(() => this.reset()),
      catchError((cause: unknown) => {
        const apiError = toApiError(cause);
        if (apiError.kind === 'unauthorized') {
          this.reset();
          return of(undefined);
        }
        this.errorValue.set(apiError);
        throw apiError;
      }),
      map(() => undefined),
    );
  }

  private reset(): void {
    this.sessionValue.set(null);
    this.errorValue.set(null);
    this.stateValue.set('anonymous');
    this.inFlight = null;
  }
}
