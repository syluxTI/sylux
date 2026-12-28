import { languagesForCountry, languagesForRegion } from './country-locale';
import {
  formatCurrency,
  formatDate,
  formatNumber,
  formatTime,
  regionalPreferences,
} from './locale-format';
import { negotiateLocale, parseTag, resolveUrlLang } from './locale-negotiation';
import {
  DEFAULT_LOCALE,
  LOCALES,
  LOCALE_CODES,
  LocaleCode,
  TranslationCatalog,
} from './locale.model';

async function loadAll(): Promise<Record<LocaleCode, TranslationCatalog>> {
  const entries = await Promise.all(
    LOCALE_CODES.map(async (code) => [code, await LOCALES[code].load()] as const),
  );
  return Object.fromEntries(entries) as Record<LocaleCode, TranslationCatalog>;
}

const PLURAL_SUFFIXES = ['zero', 'one', 'two', 'few', 'many', 'other'];

function splitPluralKey(key: string): { base: string; category: string | null } {
  const dot = key.lastIndexOf('.');
  if (dot < 0) return { base: key, category: null };
  const tail = key.slice(dot + 1);
  return PLURAL_SUFFIXES.includes(tail)
    ? { base: key.slice(0, dot), category: tail }
    : { base: key, category: null };
}

function expectedKeys(base: string[], code: LocaleCode): string[] {
  const categories = new Intl.PluralRules(code).resolvedOptions().pluralCategories as string[];
  const out = new Set<string>();
  for (const key of base) {
    const { base: plain, category } = splitPluralKey(key);
    if (!category) {
      out.add(key);
      continue;
    }
    for (const c of categories) out.add(`${plain}.${c}`);
  }
  return [...out];
}

describe('catálogos de tradução', () => {
  it('cobre em cada idioma todas as chaves do português', async () => {
    const catalogs = await loadAll();
    const base = Object.keys(catalogs[DEFAULT_LOCALE]).sort();
    for (const code of LOCALE_CODES) {
      const missing = expectedKeys(base, code).filter((key) => !(key in catalogs[code]));
      expect({ code, missing }).toEqual({ code, missing: [] });
    }
  });

  it('não declara chaves fora do catálogo de referência', async () => {
    const catalogs = await loadAll();
    const base = new Set(Object.keys(catalogs[DEFAULT_LOCALE]).map((k) => splitPluralKey(k).base));
    for (const code of LOCALE_CODES) {
      const extra = Object.keys(catalogs[code])
        .map((k) => splitPluralKey(k).base)
        .filter((k) => !base.has(k));
      expect({ code, extra }).toEqual({ code, extra: [] });
    }
  });

  it('não deixa valores vazios em nenhum idioma', async () => {
    const catalogs = await loadAll();
    for (const code of LOCALE_CODES) {
      const empty = Object.entries(catalogs[code])
        .filter(([, value]) => !value || !String(value).trim())
        .map(([key]) => key);
      expect({ code, empty }).toEqual({ code, empty: [] });
    }
  });

  it('mantém os mesmos marcadores de interpolação em todos os idiomas', async () => {
    const catalogs = await loadAll();
    const tokens = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const [key, value] of Object.entries(catalogs[DEFAULT_LOCALE])) {
      const expected = tokens(value);
      if (!expected.length) continue;
      const { base, category } = splitPluralKey(key);
      for (const code of LOCALE_CODES) {
        const categories = new Intl.PluralRules(code).resolvedOptions()
          .pluralCategories as string[];
        const candidates = category ? categories.map((c) => `${base}.${c}`) : [key];
        for (const candidate of candidates) {
          const translated = catalogs[code][candidate];
          if (translated === undefined) continue;
          expect({ key: candidate, code, tokens: tokens(translated) }).toEqual({
            key: candidate,
            code,
            tokens: expected,
          });
        }
      }
    }
  });
});

describe('negociação de locale', () => {
  it('deixa o país do IP decidir o idioma', () => {
    const resultado = negotiateLocale({
      navigatorLanguages: ['pt-BR', 'pt'],
      geo: { countryCode: 'US', regionCode: 'CA' },
    });
    expect(resultado.locale).toBe('en-US');
    expect(resultado.source).toBe('negotiated');
  });

  it('usa o país também quando o navegador fala outro idioma suportado', () => {
    expect(
      negotiateLocale({
        navigatorLanguages: ['en-US', 'en'],
        geo: { countryCode: 'JP' },
      }).locale,
    ).toBe('ja-JP');
    expect(
      negotiateLocale({
        navigatorLanguages: ['ja-JP'],
        geo: { countryCode: 'BR' },
      }).locale,
    ).toBe('pt-BR');
  });

  it('usa o navegador para escolher a variante regional do mesmo idioma', () => {
    expect(negotiateLocale({ navigatorLanguages: ['en'], geo: { countryCode: 'GB' } }).locale).toBe(
      'en-GB',
    );
    expect(negotiateLocale({ navigatorLanguages: ['en'], geo: { countryCode: 'US' } }).locale).toBe(
      'en-US',
    );
  });

  it('usa o navegador para desempatar em país com mais de um idioma', () => {
    expect(
      negotiateLocale({ navigatorLanguages: ['fr-FR'], geo: { countryCode: 'CH' } }).locale,
    ).toBe('fr-FR');
    expect(
      negotiateLocale({ navigatorLanguages: ['de-DE'], geo: { countryCode: 'CH' } }).locale,
    ).toBe('de-DE');
    expect(
      negotiateLocale({
        navigatorLanguages: ['fr-CA'],
        geo: { countryCode: 'CA', regionCode: 'QC' },
      }).locale,
    ).toBe('fr-FR');
  });

  it('cai no navegador quando o país não tem idioma atendido', () => {
    expect(
      negotiateLocale({ navigatorLanguages: ['de-DE'], geo: { countryCode: 'RU' } }).locale,
    ).toBe('de-DE');
    expect(
      negotiateLocale({ navigatorLanguages: ['pt-BR'], geo: { countryCode: 'PL' } }).locale,
    ).toBe('pt-BR');
  });

  it('respeita a escolha salva e o parâmetro da URL acima do IP', () => {
    expect(
      negotiateLocale({
        navigatorLanguages: ['de-DE'],
        geo: { countryCode: 'JP' },
        stored: 'ja-JP',
      }).locale,
    ).toBe('ja-JP');
    expect(
      negotiateLocale({
        navigatorLanguages: ['de-DE'],
        geo: { countryCode: 'JP' },
        stored: 'ja-JP',
        urlLang: 'fr-FR',
      }).locale,
    ).toBe('fr-FR');
  });

  it('usa o padrão quando não há nenhum sinal', () => {
    const resultado = negotiateLocale({ navigatorLanguages: [], geo: null });
    expect(resultado.locale).toBe(DEFAULT_LOCALE);
    expect(resultado.source).toBe('default');
  });

  it('interpreta códigos de idioma soltos na URL', () => {
    expect(resolveUrlLang('?lang=pt-br')).toBe('pt-BR');
    expect(resolveUrlLang('?lang=de')).toBe('de-DE');
    expect(resolveUrlLang('?hl=zh-CN')).toBe('zh-CN');
    expect(resolveUrlLang('?lang=xx')).toBeNull();
    expect(resolveUrlLang('')).toBeNull();
  });

  it('separa idioma e região de uma tag BCP-47', () => {
    expect(parseTag('pt-BR')).toEqual({ language: 'pt', region: 'BR' });
    expect(parseTag('zh-Hans-CN')).toEqual({ language: 'zh', region: 'CN' });
    expect(parseTag('ja')).toEqual({ language: 'ja', region: null });
  });
});

describe('sinais regionais', () => {
  it('conhece o idioma predominante dos países atendidos', () => {
    expect(languagesForCountry('BR')[0]).toBe('pt-BR');
    expect(languagesForCountry('JP')[0]).toBe('ja-JP');
    expect(languagesForCountry('zz')).toEqual([]);
  });

  it('refina o idioma por subdivisão quando a região é conhecida', () => {
    expect(languagesForRegion('CA', 'QC')[0]).toBe('fr-CA');
    expect(languagesForRegion('ES', 'CT')[0]).toBe('ca');
  });
});

describe('formatação regional', () => {
  it('troca separadores decimais e de milhares conforme o locale', () => {
    expect(formatNumber(1234567.89, regionalPreferences('pt-BR'))).toBe('1.234.567,89');
    expect(formatNumber(1234567.89, regionalPreferences('en-US'))).toBe('1,234,567.89');
    expect(formatNumber(1234567.89, regionalPreferences('de-DE'))).toBe('1.234.567,89');
  });

  it('usa relógio de 12 horas onde a região espera 12 horas', () => {
    const noon = new Date(Date.UTC(2026, 0, 15, 15, 30));
    const us = formatTime(noon, { ...regionalPreferences('en-US'), timeZone: 'UTC' });
    const br = formatTime(noon, { ...regionalPreferences('pt-BR'), timeZone: 'UTC' });
    expect(us).toMatch(/PM/i);
    expect(br).toContain('15:30');
  });

  it('ordena a data conforme a convenção de cada região', () => {
    const date = new Date(Date.UTC(2026, 11, 16, 12, 0));
    const prefs = (code: LocaleCode) => ({ ...regionalPreferences(code), timeZone: 'UTC' });
    expect(formatDate(date, prefs('pt-BR'), 'short')).toBe('16/12/2026');
    expect(formatDate(date, prefs('en-US'), 'short')).toBe('12/16/26');
    expect(formatDate(date, prefs('en-GB'), 'short')).toBe('16/12/2026');
  });

  it('mantém a moeda da transação e localiza apenas a apresentação', () => {
    const brl = formatCurrency(890, regionalPreferences('pt-BR'), 'BRL', {
      maximumFractionDigits: 0,
    });
    const brlForGerman = formatCurrency(890, regionalPreferences('de-DE'), 'BRL', {
      maximumFractionDigits: 0,
    });
    expect(brl).toContain('890');
    expect(brlForGerman).toContain('890');
    expect(brlForGerman).toMatch(/R\$|BRL/);
  });

  it('adapta o sistema de medidas ao país detectado', () => {
    expect(regionalPreferences('en-US', { countryCode: 'US' }).measurement).toBe('imperial');
    expect(regionalPreferences('en-GB', { countryCode: 'GB' }).measurement).toBe('uk');
    expect(regionalPreferences('pt-BR', { countryCode: 'BR' }).measurement).toBe('metric');
  });
});
