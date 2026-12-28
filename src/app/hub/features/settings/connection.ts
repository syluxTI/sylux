import { API_BASE_URL_GLOBAL_KEY, API_BASE_URL_STORAGE_KEY, API_VERSION_PREFIX } from '../../core';

export type BaseUrlOrigin = 'global' | 'storage' | 'none';

export const BASE_URL_ORIGIN_LABELS: Readonly<Record<BaseUrlOrigin, string>> = {
  global: 'Variável global injetada na página',
  storage: 'Armazenamento local deste navegador',
  none: 'Nenhuma origem',
};

export const BASE_URL_ORIGIN_DETAILS: Readonly<Record<BaseUrlOrigin, string>> = {
  global: `window.${API_BASE_URL_GLOBAL_KEY} definido antes do bootstrap do app`,
  storage: `localStorage["${API_BASE_URL_STORAGE_KEY}"] gravado por esta tela`,
  none: 'Nenhum endereço de API foi informado até agora',
};

export interface BaseUrlCheck {
  readonly ok: boolean;
  readonly normalized: string | null;
  readonly message: string | null;
  readonly warning: string | null;
}

type ApiGlobalScope = { __SYLUX_API_BASE_URL__?: unknown };

export function checkBaseUrl(raw: string): BaseUrlCheck {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: false, normalized: null, message: 'Informe a URL base da API.', warning: null };
  }

  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
  const scheme = hasScheme ? trimmed.slice(0, trimmed.indexOf('://')).toLowerCase() : null;
  if (scheme !== null && scheme !== 'http' && scheme !== 'https') {
    return {
      ok: false,
      normalized: null,
      message: `Protocolo "${scheme}" não é aceito. Use http ou https.`,
      warning: null,
    };
  }

  const candidate = hasScheme ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      ok: false,
      normalized: null,
      message: 'Endereço inválido. Exemplo aceito: https://api.sylux.dev',
      warning: null,
    };
  }

  if (parsed.hostname.length === 0) {
    return { ok: false, normalized: null, message: 'Host ausente no endereço.', warning: null };
  }

  if (parsed.search.length > 0 || parsed.hash.length > 0) {
    return {
      ok: false,
      normalized: null,
      message: 'Remova parâmetros de consulta e fragmento da URL base.',
      warning: null,
    };
  }

  const path = parsed.pathname.replace(/\/+$/, '');
  const normalized = `${parsed.protocol}//${parsed.host}${path}`;

  const warnings: string[] = [];
  if (!hasScheme) warnings.push('Protocolo ausente: https foi assumido.');
  if (/\/v\d+$/i.test(path)) {
    warnings.push(`O sufixo ${API_VERSION_PREFIX} é acrescentado pelo cliente; remova-o da base.`);
  }
  if (
    parsed.protocol === 'http:' &&
    parsed.hostname !== 'localhost' &&
    parsed.hostname !== '127.0.0.1'
  ) {
    warnings.push('Em http a sessão por cookie Secure não trafega fora de localhost.');
  }

  return {
    ok: true,
    normalized,
    message: null,
    warning: warnings.length > 0 ? warnings.join(' ') : null,
  };
}

export function resolvedApiAddress(baseUrl: string | null): string | null {
  if (baseUrl === null) return null;
  return `${baseUrl}${API_VERSION_PREFIX}`;
}

export function readGlobalBaseUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const value = (window as unknown as ApiGlobalScope)[API_BASE_URL_GLOBAL_KEY];
  if (typeof value !== 'string') return null;
  return checkBaseUrl(value).normalized;
}

export function readStoredBaseUrl(): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const value = localStorage.getItem(API_BASE_URL_STORAGE_KEY);
    if (value === null) return null;
    return checkBaseUrl(value).normalized;
  } catch {
    return null;
  }
}

export function baseUrlOrigin(current: string | null): BaseUrlOrigin {
  if (current === null) return 'none';
  if (readGlobalBaseUrl() === current) return 'global';
  if (readStoredBaseUrl() === current) return 'storage';
  return 'none';
}

export function storageAvailable(): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    localStorage.getItem(API_BASE_URL_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
