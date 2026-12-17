export type ServiceState = 'unconfigured' | 'checking' | 'online' | 'degraded' | 'offline';

export interface ServiceStatus {
  readonly state: ServiceState;
  readonly latencyMs: number | null;
  readonly checkedAt: string | null;
  readonly detail: string | null;
  readonly version: string | null;
}

export const UNCONFIGURED_STATUS: ServiceStatus = {
  state: 'unconfigured',
  latencyMs: null,
  checkedAt: null,
  detail: null,
  version: null,
};

export const SERVICE_STATE_LABELS: Readonly<Record<ServiceState, string>> = {
  unconfigured: 'Não configurado',
  checking: 'Verificando',
  online: 'Operacional',
  degraded: 'Degradado',
  offline: 'Indisponível',
};
