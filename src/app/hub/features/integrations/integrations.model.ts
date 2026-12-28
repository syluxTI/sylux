import { SERVICE_STATE_LABELS, ServiceState } from '../../core/models/service-status';

export type IntegrationId = 'aquiles' | 'loopgate' | 'horsepass' | 'postgres' | 'redis' | 'worker';

export type IntegrationKind = 'product' | 'infrastructure';

export type IntegrationSettingKind = 'url' | 'text' | 'secret' | 'boolean' | 'number';

export interface IntegrationCheck {
  readonly name: string;
  readonly state: ServiceState;
  readonly detail: string | null;
  readonly latencyMs: number | null;
}

export interface IntegrationSetting {
  readonly key: string;
  readonly label: string;
  readonly kind: IntegrationSettingKind;
  readonly required: boolean;
  readonly present: boolean;
  readonly hint: string | null;
}

export interface Integration {
  readonly id: IntegrationId;
  readonly name: string;
  readonly kind: IntegrationKind;
  readonly state: ServiceState;
  readonly configured: boolean;
  readonly baseUrl: string | null;
  readonly lastCheckedAt: string | null;
  readonly lastSyncAt: string | null;
  readonly latencyMs: number | null;
  readonly version: string | null;
  readonly checks: readonly IntegrationCheck[];
  readonly requiredSettings: readonly IntegrationSetting[];
}

export interface IntegrationTestResult {
  readonly ok: boolean;
  readonly checkedAt: string;
  readonly latencyMs: number | null;
  readonly checks: readonly IntegrationCheck[];
  readonly message: string | null;
}

export type IntegrationSettingValue = string | number | boolean;

export interface IntegrationUpdate {
  readonly settings: Readonly<Record<string, IntegrationSettingValue>>;
}

export const INTEGRATION_IDS: readonly IntegrationId[] = [
  'aquiles',
  'loopgate',
  'horsepass',
  'postgres',
  'redis',
  'worker',
] as const;

export const INTEGRATION_NAMES: Readonly<Record<IntegrationId, string>> = {
  aquiles: 'Aquiles',
  loopgate: 'Loopgate',
  horsepass: 'Horsepass',
  postgres: 'PostgreSQL',
  redis: 'Redis',
  worker: 'Worker',
};

export const INTEGRATION_KINDS: Readonly<Record<IntegrationId, IntegrationKind>> = {
  aquiles: 'product',
  loopgate: 'product',
  horsepass: 'product',
  postgres: 'infrastructure',
  redis: 'infrastructure',
  worker: 'infrastructure',
};

export const INTEGRATION_KIND_LABELS: Readonly<Record<IntegrationKind, string>> = {
  product: 'Produtos',
  infrastructure: 'Infraestrutura',
};

export const INTEGRATION_KIND_BADGES: Readonly<Record<IntegrationKind, string>> = {
  product: 'Produto',
  infrastructure: 'Infraestrutura',
};

export const SETTING_KIND_LABELS: Readonly<Record<IntegrationSettingKind, string>> = {
  url: 'Endereço',
  text: 'Texto',
  secret: 'Segredo',
  boolean: 'Chave',
  number: 'Número',
};

export const INTEGRATION_STATE_LABELS = SERVICE_STATE_LABELS;

const SERVICE_STATES: readonly ServiceState[] = [
  'unconfigured',
  'checking',
  'online',
  'degraded',
  'offline',
] as const;

const SETTING_KINDS: readonly IntegrationSettingKind[] = [
  'url',
  'text',
  'secret',
  'boolean',
  'number',
] as const;

export function isIntegrationId(value: unknown): value is IntegrationId {
  return typeof value === 'string' && (INTEGRATION_IDS as readonly string[]).includes(value);
}

export function missingRequiredSettings(
  integration: Integration,
): readonly IntegrationSetting[] {
  return integration.requiredSettings.filter((setting) => setting.required && !setting.present);
}

export function isSecretSetting(setting: IntegrationSetting): boolean {
  return setting.kind === 'secret';
}

export function checkTone(state: ServiceState): 'ok' | 'warn' | 'hot' | 'idle' {
  if (state === 'online') return 'ok';
  if (state === 'degraded' || state === 'checking') return 'warn';
  if (state === 'offline') return 'hot';
  return 'idle';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function readNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number(value.trim());
    if (value.trim().length > 0 && Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function readBoolean(value: unknown): boolean {
  return value === true;
}

function readServiceState(value: unknown): ServiceState {
  if (typeof value === 'string' && (SERVICE_STATES as readonly string[]).includes(value)) {
    return value as ServiceState;
  }
  return 'unconfigured';
}

function readSettingKind(value: unknown): IntegrationSettingKind {
  if (typeof value === 'string' && (SETTING_KINDS as readonly string[]).includes(value)) {
    return value as IntegrationSettingKind;
  }
  return 'text';
}

function readKind(value: unknown, fallback: IntegrationKind): IntegrationKind {
  if (value === 'product' || value === 'infrastructure') return value;
  return fallback;
}

export function parseCheck(raw: unknown): IntegrationCheck | null {
  if (!isRecord(raw)) return null;
  const name = readString(raw['name']);
  if (name === null) return null;
  return {
    name,
    state: readServiceState(raw['state']),
    detail: readString(raw['detail']),
    latencyMs: readNumber(raw['latencyMs']),
  };
}

export function parseChecks(raw: unknown): readonly IntegrationCheck[] {
  if (!Array.isArray(raw)) return [];
  const out: IntegrationCheck[] = [];
  for (const entry of raw) {
    const parsed = parseCheck(entry);
    if (parsed !== null) out.push(parsed);
  }
  return out;
}

export function parseSetting(raw: unknown): IntegrationSetting | null {
  if (!isRecord(raw)) return null;
  const key = readString(raw['key']);
  if (key === null) return null;
  return {
    key,
    label: readString(raw['label']) ?? key,
    kind: readSettingKind(raw['kind']),
    required: readBoolean(raw['required']),
    present: readBoolean(raw['present']),
    hint: readString(raw['hint']),
  };
}

export function parseSettings(raw: unknown): readonly IntegrationSetting[] {
  if (!Array.isArray(raw)) return [];
  const out: IntegrationSetting[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    const parsed = parseSetting(entry);
    if (parsed === null || seen.has(parsed.key)) continue;
    seen.add(parsed.key);
    out.push(parsed);
  }
  return out;
}

export function parseIntegration(raw: unknown, fallbackId?: IntegrationId): Integration | null {
  if (!isRecord(raw)) return null;
  const rawId = raw['id'];
  const id = isIntegrationId(rawId) ? rawId : fallbackId;
  if (id === undefined) return null;
  return {
    id,
    name: readString(raw['name']) ?? INTEGRATION_NAMES[id],
    kind: readKind(raw['kind'], INTEGRATION_KINDS[id]),
    state: readServiceState(raw['state']),
    configured: readBoolean(raw['configured']),
    baseUrl: readString(raw['baseUrl']),
    lastCheckedAt: readString(raw['lastCheckedAt']),
    lastSyncAt: readString(raw['lastSyncAt']),
    latencyMs: readNumber(raw['latencyMs']),
    version: readString(raw['version']),
    checks: parseChecks(raw['checks']),
    requiredSettings: parseSettings(raw['requiredSettings']),
  };
}

export function parseIntegrationList(raw: unknown): readonly Integration[] {
  const source: unknown = isRecord(raw) && Array.isArray(raw['items']) ? raw['items'] : raw;
  if (Array.isArray(source)) {
    const out: Integration[] = [];
    for (const entry of source) {
      const parsed = parseIntegration(entry);
      if (parsed !== null) out.push(parsed);
    }
    return sortIntegrations(out);
  }
  if (isRecord(source)) {
    const out: Integration[] = [];
    for (const [key, value] of Object.entries(source)) {
      if (!isIntegrationId(key)) continue;
      const parsed = parseIntegration(value, key);
      if (parsed !== null) out.push(parsed);
    }
    return sortIntegrations(out);
  }
  return [];
}

export function parseTestResult(raw: unknown, receivedAt: string): IntegrationTestResult {
  if (!isRecord(raw)) {
    return { ok: false, checkedAt: receivedAt, latencyMs: null, checks: [], message: null };
  }
  return {
    ok: readBoolean(raw['ok']),
    checkedAt: readString(raw['checkedAt']) ?? receivedAt,
    latencyMs: readNumber(raw['latencyMs']),
    checks: parseChecks(raw['checks']),
    message: readString(raw['message']),
  };
}

function sortIntegrations(list: readonly Integration[]): readonly Integration[] {
  const order = new Map<IntegrationId, number>(
    INTEGRATION_IDS.map((id, index) => [id, index] as const),
  );
  return [...list].sort(
    (a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
  );
}
