import { languagesForRegion } from './country-locale';
import {
  DEFAULT_LOCALE,
  FALLBACK_LOCALE,
  LOCALE_CODES,
  LOCALES,
  LocaleCode,
  isLocaleCode,
} from './locale.model';

export type LocaleSource = 'url' | 'storage' | 'manual' | 'negotiated' | 'default';

export interface GeoHint {
  readonly countryCode: string | null;
  readonly regionCode?: string | null;
}

export interface NegotiationInput {
  readonly navigatorLanguages: readonly string[];
  readonly geo: GeoHint | null;
  readonly stored?: string | null;
  readonly urlLang?: string | null;
}

export interface LocaleScore {
  readonly locale: LocaleCode;
  readonly score: number;
  readonly reasons: readonly string[];
}

export interface NegotiationResult {
  readonly locale: LocaleCode;
  readonly source: LocaleSource;
  readonly confidence: number;
  readonly ranking: readonly LocaleScore[];
  readonly navigatorLanguages: readonly string[];
  readonly geoLanguages: readonly string[];
}

const GEO_BASE = 100;
const GEO_DECAY = 0.82;
const NAVIGATOR_BASE = 62;
const NAVIGATOR_DECAY = 0.78;
const REGION_MATCH_BONUS = 14;
const CONFIRMED_BY_NAVIGATOR_BONUS = 28;

const EXACT = 1;
const LANGUAGE_ONLY = 0.8;
const LANGUAGE_OTHER_REGION = 0.55;

export function parseTag(tag: string): { language: string; region: string | null } {
  const clean = tag.trim().replace('_', '-');
  if (!clean) return { language: '', region: null };
  const parts = clean.split('-');
  const language = parts[0].toLowerCase();
  const region = parts.slice(1).find((p) => p.length === 2 && /^[a-z]{2}$/i.test(p)) ?? null;
  return { language, region: region ? region.toUpperCase() : null };
}

export function readNavigatorLanguages(nav: Navigator = navigator): readonly string[] {
  const list: string[] = [];
  const push = (value: string | undefined | null) => {
    if (!value) return;
    const normalized = value.trim().replace('_', '-');
    if (normalized && !list.some((l) => l.toLowerCase() === normalized.toLowerCase())) {
      list.push(normalized);
    }
  };
  for (const lang of nav.languages ?? []) push(lang);
  push(nav.language);
  return list;
}

function matchFactor(
  tagLanguage: string,
  tagRegion: string | null,
  locale: LocaleCode,
): { factor: number; label: string } | null {
  const def = LOCALES[locale];
  if (tagLanguage !== def.language) return null;
  if (tagRegion === def.region) return { factor: EXACT, label: 'exato' };
  if (!tagRegion) return { factor: LANGUAGE_ONLY, label: 'idioma sem região' };
  return { factor: LANGUAGE_OTHER_REGION, label: 'idioma com outra região' };
}

export function negotiateLocale(input: NegotiationInput): NegotiationResult {
  const navigatorLanguages = input.navigatorLanguages.filter((t) => !!t && t !== '*');
  const geoLanguages = input.geo
    ? languagesForRegion(input.geo.countryCode, input.geo.regionCode ?? null)
    : [];

  const scores = new Map<LocaleCode, { score: number; reasons: string[] }>();
  for (const code of LOCALE_CODES) scores.set(code, { score: 0, reasons: [] });

  navigatorLanguages.forEach((tag, index) => {
    const { language, region } = parseTag(tag);
    const weight = NAVIGATOR_BASE * Math.pow(NAVIGATOR_DECAY, index);
    for (const code of LOCALE_CODES) {
      const match = matchFactor(language, region, code);
      if (!match) continue;
      const entry = scores.get(code)!;
      const points = weight * match.factor;
      entry.score += points;
      entry.reasons.push(`navegador[${index}] ${tag} · ${match.label} · +${points.toFixed(1)}`);
    }
  });

  geoLanguages.forEach((tag, index) => {
    const { language, region } = parseTag(tag);
    const weight = GEO_BASE * Math.pow(GEO_DECAY, index);
    for (const code of LOCALE_CODES) {
      const match = matchFactor(language, region, code);
      if (!match) continue;
      const entry = scores.get(code)!;
      const points = weight * match.factor;
      entry.score += points;
      entry.reasons.push(`geo[${index}] ${tag} · ${match.label} · +${points.toFixed(1)}`);
    }
  });

  const country = input.geo?.countryCode?.toUpperCase() ?? null;
  if (country) {
    for (const code of LOCALE_CODES) {
      if (LOCALES[code].region !== country) continue;
      const entry = scores.get(code)!;
      entry.score += REGION_MATCH_BONUS;
      entry.reasons.push(`geo país ${country} confirma a região · +${REGION_MATCH_BONUS}`);
    }
  }

  const idiomasDoPais = new Set(geoLanguages.map((tag) => parseTag(tag).language));
  const idiomasDoNavegador = new Set(navigatorLanguages.map((tag) => parseTag(tag).language));
  for (const code of LOCALE_CODES) {
    const idioma = LOCALES[code].language;
    if (!idiomasDoPais.has(idioma) || !idiomasDoNavegador.has(idioma)) continue;
    const entry = scores.get(code)!;
    entry.score += CONFIRMED_BY_NAVIGATOR_BONUS;
    entry.reasons.push(
      `navegador confirma ${idioma} entre os idiomas do país · +${CONFIRMED_BY_NAVIGATOR_BONUS}`,
    );
  }

  const ranking: LocaleScore[] = LOCALE_CODES.map((code) => ({
    locale: code,
    score: Number(scores.get(code)!.score.toFixed(2)),
    reasons: scores.get(code)!.reasons,
  }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  if (isLocaleCode(input.urlLang)) {
    return {
      locale: input.urlLang,
      source: 'url',
      confidence: 1,
      ranking,
      navigatorLanguages,
      geoLanguages,
    };
  }

  if (isLocaleCode(input.stored)) {
    return {
      locale: input.stored,
      source: 'storage',
      confidence: 1,
      ranking,
      navigatorLanguages,
      geoLanguages,
    };
  }

  if (!ranking.length) {
    const hasAnySignal = navigatorLanguages.length > 0 || geoLanguages.length > 0;
    return {
      locale: hasAnySignal ? FALLBACK_LOCALE : DEFAULT_LOCALE,
      source: 'default',
      confidence: 0,
      ranking,
      navigatorLanguages,
      geoLanguages,
    };
  }

  const winner = ranking[0];
  const runnerUp = ranking[1]?.score ?? 0;
  const confidence = winner.score <= 0 ? 0 : (winner.score - runnerUp) / winner.score;

  return {
    locale: winner.locale,
    source: 'negotiated',
    confidence: Number(confidence.toFixed(3)),
    ranking,
    navigatorLanguages,
    geoLanguages,
  };
}

export function resolveUrlLang(search: string): string | null {
  const params = new URLSearchParams(search);
  const raw = params.get('lang') ?? params.get('hl') ?? params.get('locale');
  if (!raw) return null;
  const normalized = raw.trim().replace('_', '-');
  if (isLocaleCode(normalized)) return normalized;
  const { language, region } = parseTag(normalized);
  const exact = LOCALE_CODES.find(
    (code) => LOCALES[code].language === language && LOCALES[code].region === region,
  );
  if (exact) return exact;
  return LOCALE_CODES.find((code) => LOCALES[code].language === language) ?? null;
}
