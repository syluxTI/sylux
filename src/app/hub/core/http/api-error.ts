export type ApiErrorKind =
  | 'unconfigured'
  | 'network'
  | 'timeout'
  | 'unauthorized'
  | 'forbidden'
  | 'notfound'
  | 'conflict'
  | 'validation'
  | 'ratelimit'
  | 'server'
  | 'unknown';

export interface ApiErrorDetail {
  readonly field: string;
  readonly message: string;
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  readonly code: string | null;
  readonly details: readonly ApiErrorDetail[];
  readonly correlationId: string | null;
  readonly retriable: boolean;

  constructor(init: {
    kind: ApiErrorKind;
    message: string;
    status?: number | null;
    code?: string | null;
    details?: readonly ApiErrorDetail[];
    correlationId?: string | null;
    retriable?: boolean;
  }) {
    super(init.message);
    this.name = 'ApiError';
    this.kind = init.kind;
    this.status = init.status ?? null;
    this.code = init.code ?? null;
    this.details = init.details ?? [];
    this.correlationId = init.correlationId ?? null;
    this.retriable =
      init.retriable ??
      (init.kind === 'network' || init.kind === 'timeout' || init.kind === 'server');
  }
}

export const API_ERROR_TITLES: Readonly<Record<ApiErrorKind, string>> = {
  unconfigured: 'API não configurada',
  network: 'Sem conexão com a API',
  timeout: 'A API não respondeu a tempo',
  unauthorized: 'Sessão expirada',
  forbidden: 'Acesso negado',
  notfound: 'Recurso não encontrado',
  conflict: 'Conflito de estado',
  validation: 'Dados inválidos',
  ratelimit: 'Limite de requisições atingido',
  server: 'Falha no servidor',
  unknown: 'Falha inesperada',
};
