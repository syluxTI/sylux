import { IMPERIAL_COUNTRIES, TWELVE_HOUR_COUNTRIES, UK_HYBRID_COUNTRIES } from './country-locale';
import { LOCALES, LocaleCode, MeasurementSystem } from './locale.model';

export type DateStyleName = 'short' | 'medium' | 'long' | 'full';

export interface RegionalPreferences {
  readonly locale: LocaleCode;
  readonly hourCycle: 'h12' | 'h23';
  readonly measurement: MeasurementSystem;
  readonly currency: string;
  readonly timeZone: string | null;
  readonly firstDayOfWeek: 0 | 1;
}

const cache = new Map<
  string,
  Intl.DateTimeFormat | Intl.NumberFormat | Intl.RelativeTimeFormat | Intl.ListFormat
>();

function memo<
  T extends Intl.DateTimeFormat | Intl.NumberFormat | Intl.RelativeTimeFormat | Intl.ListFormat,
>(key: string, build: () => T): T {
  const hit = cache.get(key);
  if (hit) return hit as T;
  const built = build();
  cache.set(key, built);
  return built;
}

export function regionalPreferences(
  locale: LocaleCode,
  geo?: { countryCode?: string | null; timeZone?: string | null; currency?: string | null } | null,
): RegionalPreferences {
  const def = LOCALES[locale];
  const country = geo?.countryCode?.toUpperCase() ?? null;
  const hourCycle = country ? (TWELVE_HOUR_COUNTRIES.has(country) ? 'h12' : 'h23') : def.hourCycle;
  const measurement: MeasurementSystem = country
    ? IMPERIAL_COUNTRIES.has(country)
      ? 'imperial'
      : UK_HYBRID_COUNTRIES.has(country)
        ? 'uk'
        : 'metric'
    : def.measurement;
  return {
    locale,
    hourCycle,
    measurement,
    currency: def.currency,
    timeZone: geo?.timeZone ?? null,
    firstDayOfWeek: def.firstDayOfWeek,
  };
}

export function formatDate(
  value: Date | number | string,
  prefs: RegionalPreferences,
  style: DateStyleName = 'medium',
): string {
  const date = toDate(value);
  if (!date) return '';
  const key = `d:${prefs.locale}:${style}:${prefs.timeZone ?? '-'}`;
  return memo(
    key,
    () =>
      new Intl.DateTimeFormat(prefs.locale, {
        dateStyle: style,
        timeZone: prefs.timeZone ?? undefined,
      }),
  ).format(date);
}

export function formatTime(
  value: Date | number | string,
  prefs: RegionalPreferences,
  withSeconds = false,
): string {
  const date = toDate(value);
  if (!date) return '';
  const key = `t:${prefs.locale}:${prefs.hourCycle}:${withSeconds}:${prefs.timeZone ?? '-'}`;
  return memo(
    key,
    () =>
      new Intl.DateTimeFormat(prefs.locale, {
        hour: '2-digit',
        minute: '2-digit',
        second: withSeconds ? '2-digit' : undefined,
        hourCycle: prefs.hourCycle,
        timeZone: prefs.timeZone ?? undefined,
      }),
  ).format(date);
}

export function formatDateTime(
  value: Date | number | string,
  prefs: RegionalPreferences,
  style: DateStyleName = 'medium',
): string {
  const date = toDate(value);
  if (!date) return '';
  const key = `dt:${prefs.locale}:${style}:${prefs.hourCycle}:${prefs.timeZone ?? '-'}`;
  return memo(
    key,
    () =>
      new Intl.DateTimeFormat(prefs.locale, {
        dateStyle: style,
        timeStyle: 'short',
        hourCycle: prefs.hourCycle,
        timeZone: prefs.timeZone ?? undefined,
      }),
  ).format(date);
}

export function formatNumber(
  value: number,
  prefs: RegionalPreferences,
  options: Intl.NumberFormatOptions = {},
): string {
  if (!Number.isFinite(value)) return '';
  const key = `n:${prefs.locale}:${JSON.stringify(options)}`;
  return memo(key, () => new Intl.NumberFormat(prefs.locale, options)).format(value);
}

export function formatCompact(value: number, prefs: RegionalPreferences): string {
  return formatNumber(value, prefs, { notation: 'compact', maximumFractionDigits: 1 });
}

export function formatPercent(
  value: number,
  prefs: RegionalPreferences,
  fractionDigits = 0,
): string {
  return formatNumber(value, prefs, {
    style: 'percent',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

export function formatCurrency(
  value: number,
  prefs: RegionalPreferences,
  currency?: string,
  options: Intl.NumberFormatOptions = {},
): string {
  return formatNumber(value, prefs, {
    style: 'currency',
    currency: currency ?? prefs.currency,
    ...options,
  });
}

export function formatRelative(
  value: number,
  unit: Intl.RelativeTimeFormatUnit,
  prefs: RegionalPreferences,
): string {
  const key = `r:${prefs.locale}`;
  return memo(
    key,
    () => new Intl.RelativeTimeFormat(prefs.locale, { numeric: 'auto', style: 'long' }),
  ).format(value, unit);
}

export function formatList(
  items: readonly string[],
  prefs: RegionalPreferences,
  type: 'conjunction' | 'disjunction' = 'conjunction',
): string {
  const key = `l:${prefs.locale}:${type}`;
  return memo(key, () => new Intl.ListFormat(prefs.locale, { style: 'long', type })).format(items);
}

const UNIT_MAP: Record<string, { metric: string; imperial: string; uk: string; ratio: number }> = {
  length: { metric: 'kilometer', imperial: 'mile', uk: 'mile', ratio: 0.621371 },
  shortLength: { metric: 'centimeter', imperial: 'inch', uk: 'inch', ratio: 0.393701 },
  mass: { metric: 'kilogram', imperial: 'pound', uk: 'kilogram', ratio: 2.20462 },
  volume: { metric: 'liter', imperial: 'gallon', uk: 'liter', ratio: 0.264172 },
  temperature: { metric: 'celsius', imperial: 'fahrenheit', uk: 'celsius', ratio: 0 },
  speed: {
    metric: 'kilometer-per-hour',
    imperial: 'mile-per-hour',
    uk: 'mile-per-hour',
    ratio: 0.621371,
  },
};

export function formatMeasure(
  value: number,
  kind: keyof typeof UNIT_MAP,
  prefs: RegionalPreferences,
  options: Intl.NumberFormatOptions = {},
): string {
  const spec = UNIT_MAP[kind];
  const system = prefs.measurement;
  const unit = spec[system];
  const converted =
    system === 'metric' || unit === spec.metric
      ? value
      : kind === 'temperature'
        ? value * 1.8 + 32
        : value * spec.ratio;
  return formatNumber(converted, prefs, {
    style: 'unit',
    unit,
    unitDisplay: 'short',
    maximumFractionDigits: 1,
    ...options,
  });
}

export function formatBytes(value: number, prefs: RegionalPreferences): string {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'];
  let size = value;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index++;
  }
  return formatNumber(size, prefs, {
    style: 'unit',
    unit: units[index],
    unitDisplay: 'short',
    maximumFractionDigits: index === 0 ? 0 : 1,
  });
}

export function decimalSeparator(prefs: RegionalPreferences): string {
  return (
    new Intl.NumberFormat(prefs.locale).formatToParts(1.1).find((p) => p.type === 'decimal')
      ?.value ?? '.'
  );
}

export function groupSeparator(prefs: RegionalPreferences): string {
  return (
    new Intl.NumberFormat(prefs.locale).formatToParts(11111).find((p) => p.type === 'group')
      ?.value ?? ','
  );
}

function toDate(value: Date | number | string): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
