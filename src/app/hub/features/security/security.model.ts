export interface AdminSessionInfo {
  readonly id: string;
  readonly current: boolean;
  readonly createdAt: string;
  readonly lastSeenAt: string;
  readonly expiresAt: string;
  readonly ip: string | null;
  readonly userAgent: string | null;
  readonly location: string | null;
}

export type AuthEventKind = 'login' | 'logout' | 'failure' | 'lockout' | 'revocation' | 'rotation';

export interface AuthEvent {
  readonly id: string;
  readonly kind: AuthEventKind;
  readonly occurredAt: string;
  readonly ip: string | null;
  readonly userAgent: string | null;
  readonly reason: string | null;
  readonly correlationId: string | null;
}

export interface RateLimitRule {
  readonly route: string;
  readonly windowSeconds: number;
  readonly limit: number;
  readonly used: number | null;
  readonly blocked: number | null;
  readonly resetsAt: string | null;
}

export interface SecurityPosture {
  readonly httpsEnforced: boolean | null;
  readonly passwordHash: 'argon2id' | 'bcrypt' | null;
  readonly cookieSecure: boolean | null;
  readonly cookieHttpOnly: boolean | null;
  readonly cookieSameSite: 'strict' | 'lax' | 'none' | null;
  readonly csrfProtection: boolean | null;
  readonly corsOrigins: readonly string[];
  readonly leastPrivilegeDb: boolean | null;
  readonly secretsRotatedAt: string | null;
}

export const SECURITY_NO_DATA = '—';

export const BACKEND_IS_THE_ONLY_AUTHORITY =
  'Esta tela apenas reflete o que o backend informou. Nenhuma verificação feita aqui concede ou nega acesso: a autorização é decidida exclusivamente pelo servidor.';

export const NOTHING_SECRET_IS_RENDERED =
  'Senha, token, cookie de sessão e segredos nunca são lidos nem exibidos por esta interface.';

export interface SecurityLink {
  readonly path: string;
  readonly label: string;
}

export const SECURITY_LINKS: readonly SecurityLink[] = [
  { path: 'sessoes', label: 'Sessões' },
  { path: 'autenticacao', label: 'Autenticação' },
  { path: 'limites', label: 'Limites' },
  { path: 'politicas', label: 'Políticas' },
] as const;

export const AUTH_EVENT_KINDS: readonly AuthEventKind[] = [
  'login',
  'logout',
  'failure',
  'lockout',
  'revocation',
  'rotation',
] as const;

export const AUTH_EVENT_LABELS: Readonly<Record<AuthEventKind, string>> = {
  login: 'Entrada',
  logout: 'Saída',
  failure: 'Falha de autenticação',
  lockout: 'Bloqueio temporário',
  revocation: 'Revogação de sessão',
  rotation: 'Rotação de credencial',
};

export type AuthEventTone = 'ok' | 'warn' | 'hot' | 'cold' | 'mute';

export const AUTH_EVENT_TONES: Readonly<Record<AuthEventKind, AuthEventTone>> = {
  login: 'ok',
  logout: 'mute',
  failure: 'hot',
  lockout: 'hot',
  revocation: 'warn',
  rotation: 'cold',
};

export interface AuthEventQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly kind: AuthEventKind | null;
  readonly from: string | null;
  readonly to: string | null;
}

export const RATE_LIMIT_NEAR_THRESHOLD = 0.8;

export type RateLimitLevel = 'unknown' | 'calm' | 'near' | 'over';

export interface RateLimitView {
  readonly rule: RateLimitRule;
  readonly ratio: number | null;
  readonly percent: number | null;
  readonly remaining: number | null;
  readonly level: RateLimitLevel;
  readonly measured: boolean;
}

export function rateLimitView(rule: RateLimitRule): RateLimitView {
  const used = rule.used;
  if (used === null || rule.limit <= 0) {
    return {
      rule,
      ratio: null,
      percent: null,
      remaining: null,
      level: 'unknown',
      measured: false,
    };
  }
  const ratio = used / rule.limit;
  const level: RateLimitLevel =
    ratio >= 1 ? 'over' : ratio >= RATE_LIMIT_NEAR_THRESHOLD ? 'near' : 'calm';
  return {
    rule,
    ratio,
    percent: Math.min(100, Math.max(0, ratio * 100)),
    remaining: Math.max(0, rule.limit - used),
    level,
    measured: true,
  };
}

export type PostureVerdict = 'applied' | 'degraded' | 'notApplied' | 'unknown';

export const POSTURE_VERDICT_LABELS: Readonly<Record<PostureVerdict, string>> = {
  applied: 'Aplicado',
  degraded: 'Aplicado com ressalva',
  notApplied: 'Não aplicado',
  unknown: 'Não informado pelo backend',
};

export interface PostureItem {
  readonly key: string;
  readonly label: string;
  readonly verdict: PostureVerdict;
  readonly value: string;
  readonly hint: string;
}

const SECRET_ROTATION_STALE_DAYS = 180;

function booleanVerdict(value: boolean | null): PostureVerdict {
  if (value === null) return 'unknown';
  return value ? 'applied' : 'notApplied';
}

function booleanValue(value: boolean | null, yes: string, no: string): string {
  if (value === null) return POSTURE_VERDICT_LABELS.unknown;
  return value ? yes : no;
}

function hashItem(value: SecurityPosture['passwordHash']): PostureItem {
  if (value === null) {
    return {
      key: 'passwordHash',
      label: 'Algoritmo de hash da senha',
      verdict: 'unknown',
      value: POSTURE_VERDICT_LABELS.unknown,
      hint: 'O backend não declarou qual algoritmo protege a senha do administrador.',
    };
  }
  if (value === 'argon2id') {
    return {
      key: 'passwordHash',
      label: 'Algoritmo de hash da senha',
      verdict: 'applied',
      value: 'argon2id',
      hint: 'Algoritmo de derivação resistente a memória, conforme declarado pelo backend.',
    };
  }
  return {
    key: 'passwordHash',
    label: 'Algoritmo de hash da senha',
    verdict: 'degraded',
    value: 'bcrypt',
    hint: 'O backend declarou bcrypt. Funcional, porém abaixo do padrão argon2id adotado pela plataforma.',
  };
}

function sameSiteItem(value: SecurityPosture['cookieSameSite']): PostureItem {
  if (value === null) {
    return {
      key: 'cookieSameSite',
      label: 'Cookie de sessão · SameSite',
      verdict: 'unknown',
      value: POSTURE_VERDICT_LABELS.unknown,
      hint: 'O backend não declarou o atributo SameSite do cookie de sessão.',
    };
  }
  if (value === 'strict') {
    return {
      key: 'cookieSameSite',
      label: 'Cookie de sessão · SameSite',
      verdict: 'applied',
      value: 'strict',
      hint: 'O cookie não acompanha navegação originada de outros sites.',
    };
  }
  if (value === 'lax') {
    return {
      key: 'cookieSameSite',
      label: 'Cookie de sessão · SameSite',
      verdict: 'degraded',
      value: 'lax',
      hint: 'O cookie acompanha navegação de nível superior vinda de outros sites.',
    };
  }
  return {
    key: 'cookieSameSite',
    label: 'Cookie de sessão · SameSite',
    verdict: 'notApplied',
    value: 'none',
    hint: 'O cookie é enviado em requisições de terceiros.',
  };
}

function corsItem(origins: readonly string[]): PostureItem {
  if (origins.length === 0) {
    return {
      key: 'corsOrigins',
      label: 'Origens CORS permitidas',
      verdict: 'unknown',
      value: 'Nenhuma origem informada',
      hint: 'A lista veio vazia. Não é possível afirmar se o backend restringe origens.',
    };
  }
  const wildcard = origins.some((origin) => origin.trim() === '*');
  return {
    key: 'corsOrigins',
    label: 'Origens CORS permitidas',
    verdict: wildcard ? 'notApplied' : 'applied',
    value: origins.join(', '),
    hint: wildcard
      ? 'O backend aceita qualquer origem.'
      : `${origins.length} origem(ns) explicitamente permitida(s) pelo backend.`,
  };
}

function rotationItem(value: string | null, now: number): PostureItem {
  if (value === null) {
    return {
      key: 'secretsRotatedAt',
      label: 'Última rotação de credenciais',
      verdict: 'unknown',
      value: POSTURE_VERDICT_LABELS.unknown,
      hint: 'O backend não informou data de rotação.',
    };
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return {
      key: 'secretsRotatedAt',
      label: 'Última rotação de credenciais',
      verdict: 'unknown',
      value: POSTURE_VERDICT_LABELS.unknown,
      hint: 'O backend informou uma data que não pôde ser interpretada.',
    };
  }
  const days = Math.floor((now - parsed.getTime()) / 86400000);
  const stale = days > SECRET_ROTATION_STALE_DAYS;
  return {
    key: 'secretsRotatedAt',
    label: 'Última rotação de credenciais',
    verdict: stale ? 'degraded' : 'applied',
    value,
    hint: stale
      ? `Rotação registrada há ${days} dias, acima do limite de ${SECRET_ROTATION_STALE_DAYS} dias.`
      : `Rotação registrada há ${days} dia(s).`,
  };
}

export function posturePoints(
  posture: SecurityPosture | null,
  now: number = Date.now(),
): readonly PostureItem[] {
  if (posture === null) return [];
  return [
    {
      key: 'httpsEnforced',
      label: 'HTTPS obrigatório',
      verdict: booleanVerdict(posture.httpsEnforced),
      value: booleanValue(posture.httpsEnforced, 'Exigido', 'Não exigido'),
      hint: 'Redirecionamento e recusa de tráfego em texto claro são responsabilidade do backend.',
    },
    hashItem(posture.passwordHash),
    {
      key: 'cookieSecure',
      label: 'Cookie de sessão · Secure',
      verdict: booleanVerdict(posture.cookieSecure),
      value: booleanValue(posture.cookieSecure, 'Ativo', 'Inativo'),
      hint: 'O cookie só deve trafegar sobre TLS.',
    },
    {
      key: 'cookieHttpOnly',
      label: 'Cookie de sessão · HttpOnly',
      verdict: booleanVerdict(posture.cookieHttpOnly),
      value: booleanValue(posture.cookieHttpOnly, 'Ativo', 'Inativo'),
      hint: 'Com HttpOnly, nenhum script da página alcança o cookie de sessão.',
    },
    sameSiteItem(posture.cookieSameSite),
    {
      key: 'csrfProtection',
      label: 'Proteção contra CSRF',
      verdict: booleanVerdict(posture.csrfProtection),
      value: booleanValue(posture.csrfProtection, 'Ativa', 'Inativa'),
      hint: 'Validação de origem e token antifalsificação são aplicadas pelo backend.',
    },
    corsItem(posture.corsOrigins),
    {
      key: 'leastPrivilegeDb',
      label: 'Privilégio mínimo no banco',
      verdict: booleanVerdict(posture.leastPrivilegeDb),
      value: booleanValue(posture.leastPrivilegeDb, 'Confirmado', 'Não confirmado'),
      hint: 'A aplicação deve conectar com um papel sem DDL nem superusuário.',
    },
    rotationItem(posture.secretsRotatedAt, now),
  ];
}

export function postureSummary(items: readonly PostureItem[]): Readonly<Record<PostureVerdict, number>> {
  const summary: Record<PostureVerdict, number> = {
    applied: 0,
    degraded: 0,
    notApplied: 0,
    unknown: 0,
  };
  for (const item of items) summary[item.verdict] += 1;
  return summary;
}
