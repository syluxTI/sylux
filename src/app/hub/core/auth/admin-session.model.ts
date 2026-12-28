export interface AdminSession {
  readonly id: string;
  readonly label: string;
  readonly createdAt: string;
  readonly expiresAt: string | null;
  readonly lastSeenAt: string | null;
  readonly ip: string | null;
  readonly userAgent: string | null;
  readonly permissions: readonly string[];
}

export interface MfaEnrollment {
  readonly secret: string;
  readonly otpauthUri: string;
  readonly issuer: string;
  readonly account: string;
}

export interface MfaChallenge {
  readonly challenge: string;
  readonly expiresAt: string;
  readonly enrollment: MfaEnrollment | null;
}

export type AuthState =
  | 'unknown'
  | 'unconfigured'
  | 'checking'
  | 'anonymous'
  | 'authenticated'
  | 'error';

export const AUTH_STATE_LABELS: Readonly<Record<AuthState, string>> = {
  unknown: 'Sessão não verificada',
  unconfigured: 'API não configurada',
  checking: 'Verificando sessão',
  anonymous: 'Sem sessão',
  authenticated: 'Administrador autenticado',
  error: 'Falha ao verificar sessão',
};

export const WILDCARD_PERMISSION = '*';
