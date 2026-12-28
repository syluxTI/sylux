import { InjectionToken } from '@angular/core';

export type ConfirmTone = 'danger' | 'warning';

export interface ConfirmRequest {
  readonly title: string;
  readonly message: string;
  readonly detail: string | null;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  readonly tone: ConfirmTone;
}

export interface ConfirmHandle {
  confirm(): void;
  cancel(): void;
}

export const CONFIRM_REQUEST = new InjectionToken<ConfirmRequest>('SYLUX_SECURITY_CONFIRM_REQUEST');
export const CONFIRM_HANDLE = new InjectionToken<ConfirmHandle>('SYLUX_SECURITY_CONFIRM_HANDLE');

export function confirmRequest(input: {
  title: string;
  message: string;
  detail?: string | null;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
}): ConfirmRequest {
  return {
    title: input.title,
    message: input.message,
    detail: input.detail ?? null,
    confirmLabel: input.confirmLabel,
    cancelLabel: input.cancelLabel ?? 'Cancelar',
    tone: input.tone ?? 'danger',
  };
}
