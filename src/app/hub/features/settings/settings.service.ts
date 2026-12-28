import { Injectable, Signal, computed, effect, inject, signal, untracked } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { catchError, finalize, map, tap } from 'rxjs/operators';
import {
  ApiClient,
  ApiConfigService,
  ApiError,
  ApiResource,
  NotificationStore,
  apiResource,
} from '../../core';
import { PlatformSettings, PlatformSettingsPatch, parsePlatformSettings } from './settings.model';

export const SETTINGS_PATH = '/settings';

function asApiError(cause: unknown): ApiError {
  if (cause instanceof ApiError) return cause;
  return new ApiError({
    kind: 'unknown',
    message: 'Falha inesperada ao gravar as configurações.',
  });
}

@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly client = inject(ApiClient);
  private readonly config = inject(ApiConfigService);
  private readonly notifications = inject(NotificationStore);

  private readonly savingValue = signal(false);
  private readonly savedAtValue = signal<number | null>(null);
  private readonly saveErrorValue = signal<ApiError | null>(null);

  readonly resource: ApiResource<PlatformSettings | null> = apiResource<PlatformSettings | null>(
    () => this.client.get<unknown>(SETTINGS_PATH).pipe(map(parsePlatformSettings)),
  );

  readonly saving: Signal<boolean> = this.savingValue.asReadonly();
  readonly savedAt: Signal<number | null> = this.savedAtValue.asReadonly();
  readonly saveError: Signal<ApiError | null> = this.saveErrorValue.asReadonly();

  readonly settings: Signal<PlatformSettings | null> = computed(() => this.resource.data());

  readonly updatedAt: Signal<string | null> = computed(
    () => this.resource.data()?.updatedAt ?? null,
  );
  readonly updatedBy: Signal<string | null> = computed(
    () => this.resource.data()?.updatedBy ?? null,
  );

  constructor() {
    let previous = this.config.configured();
    effect(() => {
      const configured = this.config.configured();
      const changed = configured !== previous;
      previous = configured;
      untracked(() => {
        if (configured && changed) this.resource.reload();
      });
    });
  }

  reload(): void {
    this.resource.reload();
  }

  save(patch: PlatformSettingsPatch): Observable<PlatformSettings | null> {
    this.savingValue.set(true);
    this.saveErrorValue.set(null);

    return this.client.put<unknown>(SETTINGS_PATH, patch).pipe(
      map(parsePlatformSettings),
      tap((value) => {
        if (value !== null) this.resource.set(value);
        else this.resource.reload();
        this.savedAtValue.set(Date.now());
        this.notifications.push({
          tone: 'success',
          title: 'Configurações gravadas',
          detail: 'O backend confirmou a alteração em PUT /settings.',
        });
      }),
      catchError((cause: unknown) => {
        const error = asApiError(cause);
        this.saveErrorValue.set(error);
        this.notifications.fromError(error);
        return throwError(() => error);
      }),
      finalize(() => this.savingValue.set(false)),
    );
  }
}
