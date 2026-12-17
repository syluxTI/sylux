export type PlatformEnvironment = 'development' | 'staging' | 'production';
export type CacheInvalidationPolicy = 'on-write' | 'ttl-only' | 'manual';
export type BackoffStrategy = 'fixed' | 'linear' | 'exponential';
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export const PLATFORM_ENVIRONMENTS: readonly PlatformEnvironment[] = [
  'development',
  'staging',
  'production',
] as const;

export const CACHE_INVALIDATION_POLICIES: readonly CacheInvalidationPolicy[] = [
  'on-write',
  'ttl-only',
  'manual',
] as const;

export const BACKOFF_STRATEGIES: readonly BackoffStrategy[] = [
  'fixed',
  'linear',
  'exponential',
] as const;

export const LOG_LEVELS: readonly LogLevel[] = ['debug', 'info', 'warn', 'error'] as const;

export const PLATFORM_ENVIRONMENT_LABELS: Readonly<Record<PlatformEnvironment, string>> = {
  development: 'Desenvolvimento',
  staging: 'Homologação',
  production: 'Produção',
};

export const CACHE_INVALIDATION_POLICY_LABELS: Readonly<Record<CacheInvalidationPolicy, string>> = {
  'on-write': 'Invalidar na escrita',
  'ttl-only': 'Somente por expiração',
  manual: 'Manual',
};

export const BACKOFF_STRATEGY_LABELS: Readonly<Record<BackoffStrategy, string>> = {
  fixed: 'Fixo',
  linear: 'Linear',
  exponential: 'Exponencial',
};

export const LOG_LEVEL_LABELS: Readonly<Record<LogLevel, string>> = {
  debug: 'Depuração',
  info: 'Informação',
  warn: 'Alerta',
  error: 'Erro',
};

export interface PlatformIdentitySettings {
  readonly name: string | null;
  readonly environment: PlatformEnvironment | null;
  readonly publicUrl: string | null;
  readonly supportEmail: string | null;
  readonly timezone: string | null;
}

export interface CacheTtlSettings {
  readonly settingsSeconds: number | null;
  readonly productSummarySeconds: number | null;
  readonly dashboardMetricsSeconds: number | null;
  readonly integrationMetadataSeconds: number | null;
}

export interface CacheSettings {
  readonly ttl: CacheTtlSettings | null;
  readonly invalidationPolicy: CacheInvalidationPolicy | null;
  readonly keyPrefix: string | null;
  readonly staleWhileRevalidate: boolean | null;
}

export interface SessionSettings {
  readonly durationMinutes: number | null;
  readonly inactivityTimeoutMinutes: number | null;
  readonly maxConcurrentSessions: number | null;
  readonly renewOnActivity: boolean | null;
}

export interface RateLimitRule {
  readonly route: string;
  readonly windowSeconds: number | null;
  readonly limit: number | null;
}

export interface RateLimitSettings {
  readonly enabled: boolean | null;
  readonly loginWindowSeconds: number | null;
  readonly loginLimit: number | null;
  readonly writeWindowSeconds: number | null;
  readonly writeLimit: number | null;
  readonly rules: readonly RateLimitRule[] | null;
}

export interface RetentionSettings {
  readonly logRetentionDays: number | null;
  readonly auditRetentionDays: number | null;
  readonly archiveAfterDays: number | null;
  readonly archiveTarget: string | null;
  readonly purgeEnabled: boolean | null;
}

export interface ProcessingSettings {
  readonly workerConcurrency: number | null;
  readonly maxAttempts: number | null;
  readonly backoffStrategy: BackoffStrategy | null;
  readonly backoffBaseSeconds: number | null;
  readonly backoffMaxSeconds: number | null;
  readonly outboxBatchSize: number | null;
}

export interface ObservabilitySettings {
  readonly logLevel: LogLevel | null;
  readonly tracingSampleRate: number | null;
  readonly metricsEnabled: boolean | null;
}

export interface PlatformSettings {
  readonly platform: PlatformIdentitySettings | null;
  readonly cache: CacheSettings | null;
  readonly session: SessionSettings | null;
  readonly rateLimit: RateLimitSettings | null;
  readonly retention: RetentionSettings | null;
  readonly processing: ProcessingSettings | null;
  readonly observability: ObservabilitySettings | null;
  readonly updatedAt: string | null;
  readonly updatedBy: string | null;
}

export type PlatformSettingsPatch = Partial<PlatformSettings>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pick(source: Record<string, unknown>, keys: readonly string[]): unknown {
  for (const key of keys) {
    if (key in source) return source[key];
  }
  return undefined;
}

function readGroup(
  source: Record<string, unknown>,
  keys: readonly string[],
): Record<string, unknown> | null {
  const raw = pick(source, keys);
  return isRecord(raw) ? raw : null;
}

function readText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readNumber(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.length === 0) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function readBoolean(raw: unknown): boolean | null {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'string') {
    const token = raw.trim().toLowerCase();
    if (token === 'true' || token === 'on' || token === 'enabled') return true;
    if (token === 'false' || token === 'off' || token === 'disabled') return false;
  }
  return null;
}

function readEnum<T extends string>(raw: unknown, allowed: readonly T[]): T | null {
  if (typeof raw !== 'string') return null;
  const token = raw.trim().toLowerCase();
  return allowed.find((candidate) => candidate === token) ?? null;
}

function readIdentity(source: Record<string, unknown> | null): PlatformIdentitySettings | null {
  if (source === null) return null;
  return {
    name: readText(pick(source, ['name', 'platformName', 'platform_name'])),
    environment: readEnum(pick(source, ['environment', 'env']), PLATFORM_ENVIRONMENTS),
    publicUrl: readText(pick(source, ['publicUrl', 'public_url', 'url'])),
    supportEmail: readText(pick(source, ['supportEmail', 'support_email'])),
    timezone: readText(pick(source, ['timezone', 'timeZone', 'time_zone', 'tz'])),
  };
}

function readCacheTtl(source: Record<string, unknown> | null): CacheTtlSettings | null {
  if (source === null) return null;
  return {
    settingsSeconds: readNumber(pick(source, ['settingsSeconds', 'settings_seconds', 'settings'])),
    productSummarySeconds: readNumber(
      pick(source, ['productSummarySeconds', 'product_summary_seconds', 'productSummary']),
    ),
    dashboardMetricsSeconds: readNumber(
      pick(source, ['dashboardMetricsSeconds', 'dashboard_metrics_seconds', 'dashboardMetrics']),
    ),
    integrationMetadataSeconds: readNumber(
      pick(source, [
        'integrationMetadataSeconds',
        'integration_metadata_seconds',
        'integrationMetadata',
      ]),
    ),
  };
}

function readCache(source: Record<string, unknown> | null): CacheSettings | null {
  if (source === null) return null;
  return {
    ttl: readCacheTtl(readGroup(source, ['ttl', 'ttls', 'ttlSeconds'])),
    invalidationPolicy: readEnum(
      pick(source, ['invalidationPolicy', 'invalidation_policy', 'policy']),
      CACHE_INVALIDATION_POLICIES,
    ),
    keyPrefix: readText(pick(source, ['keyPrefix', 'key_prefix', 'prefix'])),
    staleWhileRevalidate: readBoolean(
      pick(source, ['staleWhileRevalidate', 'stale_while_revalidate']),
    ),
  };
}

function readSession(source: Record<string, unknown> | null): SessionSettings | null {
  if (source === null) return null;
  return {
    durationMinutes: readNumber(pick(source, ['durationMinutes', 'duration_minutes', 'duration'])),
    inactivityTimeoutMinutes: readNumber(
      pick(source, ['inactivityTimeoutMinutes', 'inactivity_timeout_minutes', 'inactivityMinutes']),
    ),
    maxConcurrentSessions: readNumber(
      pick(source, ['maxConcurrentSessions', 'max_concurrent_sessions', 'maxSessions']),
    ),
    renewOnActivity: readBoolean(pick(source, ['renewOnActivity', 'renew_on_activity'])),
  };
}

function readRules(raw: unknown): readonly RateLimitRule[] | null {
  if (!Array.isArray(raw)) return null;
  const out: RateLimitRule[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) continue;
    const route = readText(pick(entry, ['route', 'path', 'endpoint']));
    if (route === null) continue;
    out.push({
      route,
      windowSeconds: readNumber(pick(entry, ['windowSeconds', 'window_seconds', 'window'])),
      limit: readNumber(pick(entry, ['limit', 'max', 'requests'])),
    });
  }
  return out;
}

function readRateLimit(source: Record<string, unknown> | null): RateLimitSettings | null {
  if (source === null) return null;
  return {
    enabled: readBoolean(pick(source, ['enabled', 'active'])),
    loginWindowSeconds: readNumber(
      pick(source, ['loginWindowSeconds', 'login_window_seconds', 'authWindowSeconds']),
    ),
    loginLimit: readNumber(pick(source, ['loginLimit', 'login_limit', 'authLimit'])),
    writeWindowSeconds: readNumber(
      pick(source, ['writeWindowSeconds', 'write_window_seconds', 'mutationWindowSeconds']),
    ),
    writeLimit: readNumber(pick(source, ['writeLimit', 'write_limit', 'mutationLimit'])),
    rules: readRules(pick(source, ['rules', 'routes'])),
  };
}

function readRetention(source: Record<string, unknown> | null): RetentionSettings | null {
  if (source === null) return null;
  return {
    logRetentionDays: readNumber(
      pick(source, ['logRetentionDays', 'log_retention_days', 'logsDays']),
    ),
    auditRetentionDays: readNumber(
      pick(source, ['auditRetentionDays', 'audit_retention_days', 'auditDays']),
    ),
    archiveAfterDays: readNumber(
      pick(source, ['archiveAfterDays', 'archive_after_days', 'archiveDays']),
    ),
    archiveTarget: readText(pick(source, ['archiveTarget', 'archive_target', 'archiveBucket'])),
    purgeEnabled: readBoolean(pick(source, ['purgeEnabled', 'purge_enabled', 'purge'])),
  };
}

function readProcessing(source: Record<string, unknown> | null): ProcessingSettings | null {
  if (source === null) return null;
  return {
    workerConcurrency: readNumber(
      pick(source, ['workerConcurrency', 'worker_concurrency', 'concurrency']),
    ),
    maxAttempts: readNumber(pick(source, ['maxAttempts', 'max_attempts', 'attempts', 'retries'])),
    backoffStrategy: readEnum(
      pick(source, ['backoffStrategy', 'backoff_strategy', 'backoff']),
      BACKOFF_STRATEGIES,
    ),
    backoffBaseSeconds: readNumber(
      pick(source, ['backoffBaseSeconds', 'backoff_base_seconds', 'backoffBase']),
    ),
    backoffMaxSeconds: readNumber(
      pick(source, ['backoffMaxSeconds', 'backoff_max_seconds', 'backoffMax']),
    ),
    outboxBatchSize: readNumber(
      pick(source, ['outboxBatchSize', 'outbox_batch_size', 'batchSize']),
    ),
  };
}

function readObservability(source: Record<string, unknown> | null): ObservabilitySettings | null {
  if (source === null) return null;
  return {
    logLevel: readEnum(pick(source, ['logLevel', 'log_level', 'level']), LOG_LEVELS),
    tracingSampleRate: readNumber(
      pick(source, ['tracingSampleRate', 'tracing_sample_rate', 'sampleRate', 'sampling']),
    ),
    metricsEnabled: readBoolean(pick(source, ['metricsEnabled', 'metrics_enabled', 'metrics'])),
  };
}

export function parsePlatformSettings(raw: unknown): PlatformSettings | null {
  if (!isRecord(raw)) return null;
  const source = isRecord(raw['settings']) ? (raw['settings'] as Record<string, unknown>) : raw;

  return {
    platform: readIdentity(readGroup(source, ['platform', 'identity', 'general'])),
    cache: readCache(readGroup(source, ['cache', 'caching'])),
    session: readSession(readGroup(source, ['session', 'sessions'])),
    rateLimit: readRateLimit(readGroup(source, ['rateLimit', 'rate_limit', 'rateLimiting'])),
    retention: readRetention(readGroup(source, ['retention', 'retentions', 'archiving'])),
    processing: readProcessing(readGroup(source, ['processing', 'async', 'worker'])),
    observability: readObservability(readGroup(source, ['observability', 'telemetry'])),
    updatedAt: readText(pick(source, ['updatedAt', 'updated_at'])),
    updatedBy: readText(pick(source, ['updatedBy', 'updated_by'])),
  };
}

export function allAbsent(values: readonly unknown[]): boolean {
  return values.every((value) => value === null || value === undefined);
}
