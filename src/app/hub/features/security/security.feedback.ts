import { NotificationStore } from '../../core';
import { ApiError } from '../../core/http/api-error';

export function reportSecurityFailure(
  notifications: NotificationStore,
  error: unknown,
  fallbackTitle: string,
  fallbackDetail: string,
): void {
  if (error instanceof ApiError) {
    notifications.fromError(error);
    return;
  }
  notifications.push({ tone: 'danger', title: fallbackTitle, detail: fallbackDetail });
}
