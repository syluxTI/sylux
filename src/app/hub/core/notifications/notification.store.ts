import { Injectable, Signal, signal } from '@angular/core';
import { API_ERROR_TITLES, ApiError } from '../http/api-error';
import { newCorrelationId } from '../http/correlation';

export type NotificationTone = 'info' | 'success' | 'warning' | 'danger';

export interface Notification {
  readonly id: string;
  readonly tone: NotificationTone;
  readonly title: string;
  readonly detail: string | null;
  readonly createdAt: number;
}

export const NOTIFICATION_DEFAULT_TIMEOUT_MS: Readonly<Record<NotificationTone, number>> = {
  info: 6000,
  success: 5000,
  warning: 10000,
  danger: 0,
};

const ERROR_TONES: Readonly<Record<string, NotificationTone>> = {
  unconfigured: 'warning',
  validation: 'warning',
  ratelimit: 'warning',
  unauthorized: 'warning',
};

@Injectable({ providedIn: 'root' })
export class NotificationStore {
  private readonly list = signal<readonly Notification[]>([]);
  private readonly timers = new Map<string, number>();

  readonly items: Signal<readonly Notification[]> = this.list.asReadonly();

  push(input: {
    tone: NotificationTone;
    title: string;
    detail?: string | null;
    timeoutMs?: number;
  }): string {
    const id = newCorrelationId();
    const entry: Notification = {
      id,
      tone: input.tone,
      title: input.title,
      detail: input.detail ?? null,
      createdAt: Date.now(),
    };
    this.list.update((current) => [entry, ...current]);

    const timeoutMs = input.timeoutMs ?? NOTIFICATION_DEFAULT_TIMEOUT_MS[input.tone];
    if (timeoutMs > 0 && typeof window !== 'undefined') {
      const handle = window.setTimeout(() => {
        this.timers.delete(id);
        this.dismiss(id);
      }, timeoutMs);
      this.timers.set(id, handle);
    }

    return id;
  }

  dismiss(id: string): void {
    const handle = this.timers.get(id);
    if (handle !== undefined) {
      this.timers.delete(id);
      if (typeof window !== 'undefined') window.clearTimeout(handle);
    }
    this.list.update((current) => current.filter((entry) => entry.id !== id));
  }

  clear(): void {
    if (typeof window !== 'undefined') {
      for (const handle of this.timers.values()) window.clearTimeout(handle);
    }
    this.timers.clear();
    this.list.set([]);
  }

  fromError(error: ApiError): string {
    const title = API_ERROR_TITLES[error.kind];
    const parts: string[] = [];
    if (error.message.length > 0 && error.message !== title) parts.push(error.message);
    for (const detail of error.details) {
      parts.push(detail.field.length > 0 ? `${detail.field}: ${detail.message}` : detail.message);
    }
    if (error.correlationId !== null) parts.push(error.correlationId);

    return this.push({
      tone: ERROR_TONES[error.kind] ?? 'danger',
      title,
      detail: parts.length > 0 ? parts.join(' · ') : null,
    });
  }
}
