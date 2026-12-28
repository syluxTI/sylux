import { DEFAULT_PAGE_SIZE, Page } from '../../core/models/pagination';
import {
  AUTH_EVENT_KINDS,
  AdminSessionInfo,
  AuthEvent,
  AuthEventKind,
  RateLimitRule,
  SecurityPosture,
} from './security.model';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(source: Record<string, unknown>, key: string): string | null {
  const value = source[key];
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function readRequiredString(source: Record<string, unknown>, key: string): string {
  return readString(source, key) ?? '';
}

function readBoolean(source: Record<string, unknown>, key: string): boolean | null {
  const value = source[key];
  return typeof value === 'boolean' ? value : null;
}

function readNumber(source: Record<string, unknown>, key: string): number | null {
  const value = source[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return value;
}

function readIntegerOr(source: Record<string, unknown>, key: string, fallback: number): number {
  const value = readNumber(source, key);
  if (value === null) return fallback;
  return Math.trunc(value);
}

function readStringList(source: Record<string, unknown>, key: string): readonly string[] {
  const value = source[key];
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim();
    if (trimmed.length === 0) continue;
    out.push(trimmed);
  }
  return out;
}

function readList(payload: unknown): readonly unknown[] {
  if (Array.isArray(payload)) return payload;
  if (isRecord(payload) && Array.isArray(payload['items'])) return payload['items'];
  return [];
}

function readKind(source: Record<string, unknown>): AuthEventKind | null {
  const raw = readString(source, 'kind');
  if (raw === null) return null;
  const normalized = raw.toLowerCase();
  return AUTH_EVENT_KINDS.find((kind) => kind === normalized) ?? null;
}

export function parseAdminSessions(payload: unknown): readonly AdminSessionInfo[] {
  const out: AdminSessionInfo[] = [];
  for (const entry of readList(payload)) {
    if (!isRecord(entry)) continue;
    const id = readString(entry, 'id');
    if (id === null) continue;
    out.push({
      id,
      current: readBoolean(entry, 'current') === true,
      createdAt: readRequiredString(entry, 'createdAt'),
      lastSeenAt: readRequiredString(entry, 'lastSeenAt'),
      expiresAt: readRequiredString(entry, 'expiresAt'),
      ip: readString(entry, 'ip'),
      userAgent: readString(entry, 'userAgent'),
      location: readString(entry, 'location'),
    });
  }
  return out;
}

export function parseAuthEvent(entry: Record<string, unknown>): AuthEvent | null {
  const id = readString(entry, 'id');
  const kind = readKind(entry);
  if (id === null || kind === null) return null;
  return {
    id,
    kind,
    occurredAt: readRequiredString(entry, 'occurredAt'),
    ip: readString(entry, 'ip'),
    userAgent: readString(entry, 'userAgent'),
    reason: readString(entry, 'reason'),
    correlationId: readString(entry, 'correlationId'),
  };
}

export function parseAuthEventPage(payload: unknown, fallbackPageSize: number): Page<AuthEvent> {
  const items: AuthEvent[] = [];
  for (const entry of readList(payload)) {
    if (!isRecord(entry)) continue;
    const event = parseAuthEvent(entry);
    if (event !== null) items.push(event);
  }

  const envelope = isRecord(payload) ? payload : {};
  const pageSize = readIntegerOr(envelope, 'pageSize', fallbackPageSize || DEFAULT_PAGE_SIZE);
  return {
    items,
    page: Math.max(1, readIntegerOr(envelope, 'page', 1)),
    pageSize: pageSize > 0 ? pageSize : DEFAULT_PAGE_SIZE,
    total: Math.max(0, readIntegerOr(envelope, 'total', items.length)),
  };
}

export function parseRateLimits(payload: unknown): readonly RateLimitRule[] {
  const out: RateLimitRule[] = [];
  for (const entry of readList(payload)) {
    if (!isRecord(entry)) continue;
    const route = readString(entry, 'route');
    if (route === null) continue;
    const windowSeconds = readNumber(entry, 'windowSeconds');
    const limit = readNumber(entry, 'limit');
    if (windowSeconds === null || limit === null) continue;
    out.push({
      route,
      windowSeconds,
      limit,
      used: readNumber(entry, 'used'),
      blocked: readNumber(entry, 'blocked'),
      resetsAt: readString(entry, 'resetsAt'),
    });
  }
  return out;
}

function readHash(source: Record<string, unknown>): SecurityPosture['passwordHash'] {
  const raw = readString(source, 'passwordHash');
  if (raw === null) return null;
  const normalized = raw.toLowerCase();
  if (normalized === 'argon2id') return 'argon2id';
  if (normalized === 'bcrypt') return 'bcrypt';
  return null;
}

function readSameSite(source: Record<string, unknown>): SecurityPosture['cookieSameSite'] {
  const raw = readString(source, 'cookieSameSite');
  if (raw === null) return null;
  const normalized = raw.toLowerCase();
  if (normalized === 'strict') return 'strict';
  if (normalized === 'lax') return 'lax';
  if (normalized === 'none') return 'none';
  return null;
}

export function parseSecurityPosture(payload: unknown): SecurityPosture {
  const source = isRecord(payload) ? payload : {};
  return {
    httpsEnforced: readBoolean(source, 'httpsEnforced'),
    passwordHash: readHash(source),
    cookieSecure: readBoolean(source, 'cookieSecure'),
    cookieHttpOnly: readBoolean(source, 'cookieHttpOnly'),
    cookieSameSite: readSameSite(source),
    csrfProtection: readBoolean(source, 'csrfProtection'),
    corsOrigins: readStringList(source, 'corsOrigins'),
    leastPrivilegeDb: readBoolean(source, 'leastPrivilegeDb'),
    secretsRotatedAt: readString(source, 'secretsRotatedAt'),
  };
}
