import { ErrorHandler, Injectable, Injector, inject } from '@angular/core';
import { ApiError } from '../http/api-error';
import { NotificationStore } from '../notifications/notification.store';

function unwrapApiError(error: unknown): ApiError | null {
  if (error instanceof ApiError) return error;
  if (typeof error === 'object' && error !== null) {
    const rejection = (error as { rejection?: unknown }).rejection;
    if (rejection instanceof ApiError) return rejection;
    const cause = (error as { cause?: unknown }).cause;
    if (cause instanceof ApiError) return cause;
  }
  return null;
}

@Injectable({ providedIn: 'root' })
export class HubErrorHandler implements ErrorHandler {
  private readonly injector = inject(Injector);

  handleError(error: unknown): void {
    console.error(error);
    const apiError = unwrapApiError(error);
    if (apiError === null) return;
    try {
      this.injector.get(NotificationStore).fromError(apiError);
    } catch {
      return;
    }
  }
}
