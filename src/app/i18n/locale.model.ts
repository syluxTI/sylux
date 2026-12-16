export const LOCALE_CODES = [
  'pt-BR',
  'en-US',
  'en-GB',
  'es-ES',
  'fr-FR',
  'de-DE',
  'ja-JP',
  'zh-CN',
] as const;

export type LocaleCode = (typeof LOCALE_CODES)[number];

export type TextDirection = 'ltr' | 'rtl';

export type MeasurementSystem = 'metric' | 'imperial' | 'uk';

export interface TranslationCatalog {
  readonly [key: string]: string;
}

export interface LocaleDefinition {
  readonly code: LocaleCode;
  readonly language: string;
  readonly region: string;
  readonly dir: TextDirection;
  readonly nativeName: string;
  readonly englishName: string;
  readonly flag: string;
  readonly currency: string;
  readonly hourCycle: 'h12' | 'h23';
  readonly measurement: MeasurementSystem;
  readonly firstDayOfWeek: 0 | 1;
  readonly ogLocale: string;
  readonly load: () => Promise<TranslationCatalog>;
}

export const DEFAULT_LOCALE: LocaleCode = 'pt-BR';

export const FALLBACK_LOCALE: LocaleCode = 'en-US';

export const LOCALES: Readonly<Record<LocaleCode, LocaleDefinition>> = {
  'pt-BR': {
    code: 'pt-BR',
    language: 'pt',
    region: 'BR',
    dir: 'ltr',
    nativeName: 'Português (Brasil)',
    englishName: 'Portuguese (Brazil)',
    flag: '🇧🇷',
    currency: 'BRL',
    hourCycle: 'h23',
    measurement: 'metric',
    firstDayOfWeek: 0,
    ogLocale: 'pt_BR',
    load: () => import('./translations/pt-BR').then((m) => m.ptBR),
  },
  'en-US': {
    code: 'en-US',
    language: 'en',
    region: 'US',
    dir: 'ltr',
    nativeName: 'English (United States)',
    englishName: 'English (United States)',
    flag: '🇺🇸',
    currency: 'USD',
    hourCycle: 'h12',
    measurement: 'imperial',
    firstDayOfWeek: 0,
    ogLocale: 'en_US',
    load: () => import('./translations/en-US').then((m) => m.enUS),
  },
  'en-GB': {
    code: 'en-GB',
    language: 'en',
    region: 'GB',
    dir: 'ltr',
    nativeName: 'English (United Kingdom)',
    englishName: 'English (United Kingdom)',
    flag: '🇬🇧',
    currency: 'GBP',
    hourCycle: 'h23',
    measurement: 'uk',
    firstDayOfWeek: 1,
    ogLocale: 'en_GB',
    load: () => import('./translations/en-GB').then((m) => m.enGB),
  },
  'es-ES': {
    code: 'es-ES',
    language: 'es',
    region: 'ES',
    dir: 'ltr',
    nativeName: 'Español (España)',
    englishName: 'Spanish (Spain)',
    flag: '🇪🇸',
    currency: 'EUR',
    hourCycle: 'h23',
    measurement: 'metric',
    firstDayOfWeek: 1,
    ogLocale: 'es_ES',
    load: () => import('./translations/es-ES').then((m) => m.esES),
  },
  'fr-FR': {
    code: 'fr-FR',
    language: 'fr',
    region: 'FR',
    dir: 'ltr',
    nativeName: 'Français (France)',
    englishName: 'French (France)',
    flag: '🇫🇷',
    currency: 'EUR',
    hourCycle: 'h23',
    measurement: 'metric',
    firstDayOfWeek: 1,
    ogLocale: 'fr_FR',
    load: () => import('./translations/fr-FR').then((m) => m.frFR),
  },
  'de-DE': {
    code: 'de-DE',
    language: 'de',
    region: 'DE',
    dir: 'ltr',
    nativeName: 'Deutsch (Deutschland)',
    englishName: 'German (Germany)',
    flag: '🇩🇪',
    currency: 'EUR',
    hourCycle: 'h23',
    measurement: 'metric',
    firstDayOfWeek: 1,
    ogLocale: 'de_DE',
    load: () => import('./translations/de-DE').then((m) => m.deDE),
  },
  'ja-JP': {
    code: 'ja-JP',
    language: 'ja',
    region: 'JP',
    dir: 'ltr',
    nativeName: '日本語 (日本)',
    englishName: 'Japanese (Japan)',
    flag: '🇯🇵',
    currency: 'JPY',
    hourCycle: 'h23',
    measurement: 'metric',
    firstDayOfWeek: 0,
    ogLocale: 'ja_JP',
    load: () => import('./translations/ja-JP').then((m) => m.jaJP),
  },
  'zh-CN': {
    code: 'zh-CN',
    language: 'zh',
    region: 'CN',
    dir: 'ltr',
    nativeName: '简体中文 (中国)',
    englishName: 'Chinese Simplified (China)',
    flag: '🇨🇳',
    currency: 'CNY',
    hourCycle: 'h23',
    measurement: 'metric',
    firstDayOfWeek: 1,
    ogLocale: 'zh_CN',
    load: () => import('./translations/zh-CN').then((m) => m.zhCN),
  },
};

export const RTL_LANGUAGES: ReadonlySet<string> = new Set([
  'ar',
  'arc',
  'ckb',
  'dv',
  'fa',
  'he',
  'ku',
  'ps',
  'sd',
  'ug',
  'ur',
  'yi',
]);

export function isLocaleCode(value: string | null | undefined): value is LocaleCode {
  return !!value && (LOCALE_CODES as readonly string[]).includes(value);
}

export function directionOf(language: string): TextDirection {
  return RTL_LANGUAGES.has(language.toLowerCase().split('-')[0]) ? 'rtl' : 'ltr';
}

export function localeDefinition(code: LocaleCode): LocaleDefinition {
  return LOCALES[code];
}

export const LOCALE_LIST: readonly LocaleDefinition[] = LOCALE_CODES.map((c) => LOCALES[c]);
