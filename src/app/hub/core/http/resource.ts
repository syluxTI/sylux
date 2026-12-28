import { DestroyRef, Signal, inject, signal } from '@angular/core';
import { Observable, Subject, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { ApiError } from './api-error';
import { LoadState } from './load-state';
import { toApiError } from './api-client.service';

export interface ApiResource<T> {
  readonly data: Signal<T | null>;
  readonly state: Signal<LoadState>;
  readonly error: Signal<ApiError | null>;
  readonly loadedAt: Signal<number | null>;
  reload(): void;
  set(value: T): void;
}

type LoadOutcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: ApiError };

export function apiResource<T>(
  loader: () => Observable<T>,
  options?: { auto?: boolean },
): ApiResource<T> {
  const destroyRef = inject(DestroyRef);

  const data = signal<T | null>(null);
  const state = signal<LoadState>('idle');
  const error = signal<ApiError | null>(null);
  const loadedAt = signal<number | null>(null);

  const trigger = new Subject<void>();

  const subscription = trigger
    .pipe(
      switchMap<void, Observable<LoadOutcome<T>>>(() => {
        state.set('loading');
        error.set(null);
        return loader().pipe(
          map((value): LoadOutcome<T> => ({ ok: true, value })),
          catchError((cause: unknown) => of<LoadOutcome<T>>({ ok: false, error: toApiError(cause) })),
        );
      }),
    )
    .subscribe((outcome) => {
      if (outcome.ok) {
        data.set(outcome.value);
        error.set(null);
        loadedAt.set(Date.now());
        state.set('ready');
        return;
      }
      error.set(outcome.error);
      state.set(outcome.error.kind === 'unconfigured' ? 'unconfigured' : 'error');
    });

  destroyRef.onDestroy(() => {
    subscription.unsubscribe();
    trigger.complete();
  });

  const resource: ApiResource<T> = {
    data: data.asReadonly(),
    state: state.asReadonly(),
    error: error.asReadonly(),
    loadedAt: loadedAt.asReadonly(),
    reload: () => {
      if (trigger.closed) return;
      trigger.next();
    },
    set: (value: T) => {
      data.set(value);
      error.set(null);
      loadedAt.set(Date.now());
      state.set('ready');
    },
  };

  if (options?.auto !== false) resource.reload();

  return resource;
}
