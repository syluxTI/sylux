export const HUB_LOCALE = 'pt-BR';
export const HUB_NO_DATA = '—';

type DateInput = string | number | Date | null | undefined;
type NumberInput = number | null | undefined;

const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();
const relativeFormats = new Map<string, Intl.RelativeTimeFormat>();

function numberFormat(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = JSON.stringify(options);
  let formatter = numberFormats.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(HUB_LOCALE, options);
    numberFormats.set(key, formatter);
  }
  return formatter;
}

function dateFormat(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(options);
  let formatter = dateFormats.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(HUB_LOCALE, options);
    dateFormats.set(key, formatter);
  }
  return formatter;
}

function relativeFormat(options: Intl.RelativeTimeFormatOptions): Intl.RelativeTimeFormat {
  const key = JSON.stringify(options);
  let formatter = relativeFormats.get(key);
  if (!formatter) {
    formatter = new Intl.RelativeTimeFormat(HUB_LOCALE, options);
    relativeFormats.set(key, formatter);
  }
  return formatter;
}

function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toNumber(value: NumberInput): number | null {
  if (value === null || value === undefined) return null;
  return Number.isFinite(value) ? value : null;
}

export function formatDateTime(value: DateInput, withSeconds = false): string {
  const date = toDate(value);
  if (!date) return HUB_NO_DATA;
  return dateFormat({
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: withSeconds ? '2-digit' : undefined,
    hour12: false,
  }).format(date);
}

export function formatDate(value: DateInput): string {
  const date = toDate(value);
  if (!date) return HUB_NO_DATA;
  return dateFormat({ day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
}

export function formatTime(value: DateInput, withSeconds = false): string {
  const date = toDate(value);
  if (!date) return HUB_NO_DATA;
  return dateFormat({
    hour: '2-digit',
    minute: '2-digit',
    second: withSeconds ? '2-digit' : undefined,
    hour12: false,
  }).format(date);
}

const RELATIVE_STEPS: readonly (readonly [Intl.RelativeTimeFormatUnit, number])[] = [
  ['second', 1000],
  ['minute', 60000],
  ['hour', 3600000],
  ['day', 86400000],
  ['week', 604800000],
  ['month', 2629800000],
  ['year', 31557600000],
] as const;

export function formatRelative(value: DateInput, now: DateInput = new Date()): string {
  const date = toDate(value);
  if (!date) return HUB_NO_DATA;
  const base = toDate(now) ?? new Date();
  const delta = date.getTime() - base.getTime();
  const magnitude = Math.abs(delta);

  if (magnitude < 15000) return 'agora';

  let unit: Intl.RelativeTimeFormatUnit = 'second';
  let divisor = 1000;
  for (const [stepUnit, stepDivisor] of RELATIVE_STEPS) {
    if (magnitude >= stepDivisor) {
      unit = stepUnit;
      divisor = stepDivisor;
    }
  }

  const amount = Math.round(delta / divisor);
  return relativeFormat({ numeric: 'auto', style: 'long' }).format(amount, unit);
}

export function formatNumber(value: NumberInput, decimals = 0): string {
  const parsed = toNumber(value);
  if (parsed === null) return HUB_NO_DATA;
  return numberFormat({
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(parsed);
}

export function formatCompact(value: NumberInput): string {
  const parsed = toNumber(value);
  if (parsed === null) return HUB_NO_DATA;
  return numberFormat({ notation: 'compact', maximumFractionDigits: 1 }).format(parsed);
}

export function formatPercent(value: NumberInput, decimals = 1): string {
  const parsed = toNumber(value);
  if (parsed === null) return HUB_NO_DATA;
  return numberFormat({
    style: 'percent',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(parsed);
}

export function formatCurrencyBRL(value: NumberInput, decimals = 2): string {
  const parsed = toNumber(value);
  if (parsed === null) return HUB_NO_DATA;
  return numberFormat({
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(parsed);
}

const BYTE_UNITS: readonly string[] = ['B', 'kB', 'MB', 'GB', 'TB', 'PB'] as const;

export function formatBytes(value: NumberInput, decimals = 1): string {
  const parsed = toNumber(value);
  if (parsed === null) return HUB_NO_DATA;
  if (parsed === 0) return '0 B';

  const negative = parsed < 0;
  const absolute = Math.abs(parsed);
  const exponent = Math.min(Math.floor(Math.log10(absolute) / 3), BYTE_UNITS.length - 1);
  const scaled = absolute / Math.pow(1000, exponent);
  const digits = exponent === 0 ? 0 : decimals;
  const text = numberFormat({
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(scaled);

  return `${negative ? '-' : ''}${text} ${BYTE_UNITS[exponent]}`;
}

export function formatDuration(milliseconds: NumberInput): string {
  const parsed = toNumber(milliseconds);
  if (parsed === null) return HUB_NO_DATA;

  const negative = parsed < 0;
  const total = Math.round(Math.abs(parsed));
  const sign = negative ? '-' : '';

  if (total < 1000) return `${sign}${total} ms`;

  const seconds = Math.floor(total / 1000) % 60;
  const minutes = Math.floor(total / 60000) % 60;
  const hours = Math.floor(total / 3600000) % 24;
  const days = Math.floor(total / 86400000);

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} d`);
  if (hours > 0) parts.push(`${hours} h`);
  if (minutes > 0) parts.push(`${minutes} min`);
  if (seconds > 0 && days === 0 && hours === 0) parts.push(`${seconds} s`);

  return sign + (parts.length > 0 ? parts.slice(0, 2).join(' ') : '0 s');
}

export function formatLatency(milliseconds: NumberInput): string {
  const parsed = toNumber(milliseconds);
  if (parsed === null) return HUB_NO_DATA;
  if (parsed < 1) {
    return `${numberFormat({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(parsed)} ms`;
  }
  if (parsed < 1000) {
    const digits = parsed < 10 ? 1 : 0;
    return `${numberFormat({ minimumFractionDigits: digits, maximumFractionDigits: digits }).format(parsed)} ms`;
  }
  return `${numberFormat({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(parsed / 1000)} s`;
}

export function shortId(value: string | null | undefined, size = 8): string {
  if (value === null || value === undefined) return HUB_NO_DATA;
  const trimmed = value.trim();
  if (trimmed.length === 0) return HUB_NO_DATA;
  const compact = trimmed.replace(/-/g, '');
  if (compact.length <= size) return trimmed;
  return compact.slice(0, size);
}
