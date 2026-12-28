import { Injectable, computed, inject, signal } from '@angular/core';
import { GeoLocation, GeoService } from './geo.service';
import {
  DateStyleName,
  RegionalPreferences,
  formatBytes,
  formatCompact,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatList,
  formatMeasure,
  formatNumber,
  formatPercent,
  formatRelative,
  formatTime,
  regionalPreferences,
} from './locale-format';
import { I18N_SETTINGS } from './i18n.providers';
import {
  LocaleSource,
  NegotiationResult,
  negotiateLocale,
  readNavigatorLanguages,
  resolveUrlLang,
} from './locale-negotiation';
import {
  DEFAULT_LOCALE,
  FALLBACK_LOCALE,
  LOCALE_LIST,
  LOCALES,
  LocaleCode,
  LocaleDefinition,
  TranslationCatalog,
  isLocaleCode,
} from './locale.model';

export interface TranslateParams {
  readonly [key: string]: string | number | undefined | null;
}

const STORAGE_KEY = 'sylux.locale';

@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly geoService = inject(GeoService);
  private readonly options = inject(I18N_SETTINGS);

  private readonly catalogs = new Map<LocaleCode, TranslationCatalog>();
  private readonly missing = new Set<string>();

  private readonly localeSignal = signal<LocaleCode>(DEFAULT_LOCALE);
  private readonly catalogSignal = signal<TranslationCatalog>({});
  private readonly sourceSignal = signal<LocaleSource>('default');
  private readonly readySignal = signal(false);
  private readonly negotiationSignal = signal<NegotiationResult | null>(null);
  private readonly manualSignal = signal(false);

  readonly locale = this.localeSignal.asReadonly();
  readonly source = this.sourceSignal.asReadonly();
  readonly ready = this.readySignal.asReadonly();
  readonly negotiation = this.negotiationSignal.asReadonly();
  readonly isManual = this.manualSignal.asReadonly();
  readonly geo = this.geoService.location.asReadonly();
  readonly geoStatus = this.geoService.status.asReadonly();
  readonly availableLocales: readonly LocaleDefinition[] = LOCALE_LIST;

  readonly definition = computed<LocaleDefinition>(() => LOCALES[this.localeSignal()]);
  readonly dir = computed(() => this.definition().dir);
  readonly language = computed(() => this.definition().language);
  readonly region = computed(() => this.definition().region);

  readonly prefs = computed<RegionalPreferences>(() =>
    regionalPreferences(this.localeSignal(), this.geoService.location()),
  );

  readonly t = (key: string, params?: TranslateParams): string => {
    const catalog = this.catalogSignal();
    const resolved = this.lookup(catalog, key, params);
    if (resolved !== null) return this.interpolate(resolved, params);

    const fallback = this.catalogs.get(FALLBACK_LOCALE);
    const fromFallback = fallback ? this.lookup(fallback, key, params) : null;
    if (fromFallback !== null) return this.interpolate(fromFallback, params);

    const base = this.catalogs.get(DEFAULT_LOCALE);
    const fromBase = base ? this.lookup(base, key, params) : null;
    if (fromBase !== null) return this.interpolate(fromBase, params);

    this.reportMissing(key);
    return key;
  };

  readonly list = (key: string): readonly string[] => {
    const raw = this.t(key);
    if (raw === key) return [];
    return raw
      .split('|')
      .map((item) => item.trim())
      .filter(Boolean);
  };

  readonly has = (key: string): boolean => this.lookup(this.catalogSignal(), key) !== null;

  async init(): Promise<void> {
    const navigatorLanguages = readNavigatorLanguages();
    const stored = this.readStored();
    const urlLang = resolveUrlLang(location.search);
    const escolhido = isLocaleCode(urlLang) || isLocaleCode(stored);
    this.manualSignal.set(escolhido);

    const geo = escolhido ? null : await this.geoDentroDoPrazo();

    const resultado = negotiateLocale({
      navigatorLanguages,
      geo: geo ? { countryCode: geo.countryCode, regionCode: geo.regionCode } : null,
      stored,
      urlLang,
    });

    this.negotiationSignal.set(resultado);
    await this.apply(resultado.locale, resultado.source);
    this.readySignal.set(true);

    if (!escolhido && !geo) void this.refineWithGeo();
  }

  private async geoDentroDoPrazo(): Promise<GeoLocation | null> {
    const prazo = this.options.waitForGeoMs;
    const deteccao = this.geoService.detect();
    if (prazo <= 0) return null;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const limite = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), prazo);
    });
    try {
      return await Promise.race([deteccao, limite]);
    } finally {
      clearTimeout(timer);
    }
  }

  async setLocale(
    code: LocaleCode,
    options: { persist?: boolean; manual?: boolean } = {},
  ): Promise<void> {
    const persist = options.persist ?? true;
    const manual = options.manual ?? true;
    if (manual) this.manualSignal.set(true);
    if (persist) this.writeStored(code);
    await this.apply(code, manual ? 'manual' : 'negotiated');
  }

  async resetToDetected(): Promise<void> {
    this.clearStored();
    this.manualSignal.set(false);
    const geo = this.geoService.location() ?? (await this.geoService.detect());
    const result = negotiateLocale({
      navigatorLanguages: readNavigatorLanguages(),
      geo: geo ? { countryCode: geo.countryCode, regionCode: geo.regionCode } : null,
      stored: null,
      urlLang: null,
    });
    this.negotiationSignal.set(result);
    await this.apply(result.locale, result.source);
  }

  missingKeys(): readonly string[] {
    return [...this.missing];
  }

  formatDate(value: Date | number | string, style: DateStyleName = 'medium'): string {
    return formatDate(value, this.prefs(), style);
  }

  formatTime(value: Date | number | string, withSeconds = false): string {
    return formatTime(value, this.prefs(), withSeconds);
  }

  formatDateTime(value: Date | number | string, style: DateStyleName = 'medium'): string {
    return formatDateTime(value, this.prefs(), style);
  }

  formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
    return formatNumber(value, this.prefs(), options);
  }

  formatCompact(value: number): string {
    return formatCompact(value, this.prefs());
  }

  formatPercent(value: number, fractionDigits = 0): string {
    return formatPercent(value, this.prefs(), fractionDigits);
  }

  formatCurrency(value: number, currency?: string, options?: Intl.NumberFormatOptions): string {
    return formatCurrency(value, this.prefs(), currency, options);
  }

  formatRelative(value: number, unit: Intl.RelativeTimeFormatUnit): string {
    return formatRelative(value, unit, this.prefs());
  }

  formatList(
    items: readonly string[],
    type: 'conjunction' | 'disjunction' = 'conjunction',
  ): string {
    return formatList(items, this.prefs(), type);
  }

  formatMeasure(
    value: number,
    kind: 'length' | 'shortLength' | 'mass' | 'volume' | 'temperature' | 'speed',
    options?: Intl.NumberFormatOptions,
  ): string {
    return formatMeasure(value, kind, this.prefs(), options);
  }

  formatBytes(value: number): string {
    return formatBytes(value, this.prefs());
  }

  private async refineWithGeo(): Promise<void> {
    const geo = await this.geoService.detect();
    if (!geo) return;

    const result = negotiateLocale({
      navigatorLanguages: readNavigatorLanguages(),
      geo: { countryCode: geo.countryCode, regionCode: geo.regionCode },
      stored: this.readStored(),
      urlLang: resolveUrlLang(location.search),
    });
    this.negotiationSignal.set(result);

    if (this.manualSignal()) return;
    if (result.locale === this.localeSignal()) return;
    await this.apply(result.locale, result.source);
  }

  private async apply(code: LocaleCode, source: LocaleSource): Promise<void> {
    const catalog = await this.loadCatalog(code);
    this.catalogSignal.set(catalog);
    this.localeSignal.set(code);
    this.sourceSignal.set(source);
    this.applyDocumentAttributes(code);
    if (code !== FALLBACK_LOCALE) void this.loadCatalog(FALLBACK_LOCALE);
  }

  private async loadCatalog(code: LocaleCode): Promise<TranslationCatalog> {
    const cached = this.catalogs.get(code);
    if (cached) return cached;
    const catalog = await LOCALES[code].load();
    this.catalogs.set(code, catalog);
    return catalog;
  }

  private applyDocumentAttributes(code: LocaleCode): void {
    const def = LOCALES[code];
    const root = document.documentElement;
    root.lang = code;
    root.dir = def.dir;
    root.dataset['locale'] = code;
    root.dataset['lang'] = def.language;
    root.dataset['region'] = def.region;
    root.classList.toggle('rtl', def.dir === 'rtl');
    root.classList.toggle('ltr', def.dir === 'ltr');
  }

  private lookup(
    catalog: TranslationCatalog,
    key: string,
    params?: TranslateParams,
  ): string | null {
    const count = params?.['count'];
    if (typeof count === 'number') {
      const category = new Intl.PluralRules(this.localeSignal()).select(count);
      const plural = catalog[`${key}.${category}`] ?? catalog[`${key}.other`];
      if (typeof plural === 'string') return plural;
    }
    const direct = catalog[key];
    return typeof direct === 'string' ? direct : null;
  }

  private interpolate(template: string, params?: TranslateParams): string {
    if (!params) return template;
    return template.replace(/\{(\w+)\}/g, (match, name: string) => {
      const value = params[name];
      if (value === undefined || value === null) return match;
      return typeof value === 'number' ? this.formatNumber(value) : String(value);
    });
  }

  private reportMissing(key: string): void {
    if (this.missing.has(key)) return;
    this.missing.add(key);
    if (typeof ngDevMode !== 'undefined' && ngDevMode) {
      console.warn(`[i18n] chave ausente: ${key} (${this.localeSignal()})`);
    }
  }

  private readStored(): string | null {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      return isLocaleCode(value) ? value : null;
    } catch {
      return null;
    }
  }

  private writeStored(code: LocaleCode): void {
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      void 0;
    }
  }

  private clearStored(): void {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      void 0;
    }
  }
}

declare const ngDevMode: boolean | undefined;
