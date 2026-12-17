import { Injectable, Signal, computed, signal } from '@angular/core';

export const API_BASE_URL_STORAGE_KEY = 'sylux.api.baseUrl';
export const API_BASE_URL_GLOBAL_KEY = '__SYLUX_API_BASE_URL__';
export const API_VERSION_PREFIX = '/v1';

type ApiGlobalScope = { __SYLUX_API_BASE_URL__?: unknown };

export function normalizeBaseUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (parsed.hostname.length === 0) return null;
  const path = parsed.pathname.replace(/\/+$/, '');
  return `${parsed.protocol}//${parsed.host}${path}`;
}

function readGlobalBaseUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const value = (window as unknown as ApiGlobalScope)[API_BASE_URL_GLOBAL_KEY];
  if (typeof value !== 'string') return null;
  return normalizeBaseUrl(value);
}

function readStoredBaseUrl(): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const value = localStorage.getItem(API_BASE_URL_STORAGE_KEY);
    if (value === null) return null;
    return normalizeBaseUrl(value);
  } catch {
    return null;
  }
}

function resolveInitialBaseUrl(): string | null {
  return readGlobalBaseUrl() ?? readStoredBaseUrl() ?? null;
}

@Injectable({ providedIn: 'root' })
export class ApiConfigService {
  private readonly value = signal<string | null>(resolveInitialBaseUrl());

  readonly baseUrl: Signal<string | null> = this.value.asReadonly();
  readonly configured: Signal<boolean> = computed(() => this.value() !== null);

  setBaseUrl(url: string): void {
    const normalized = normalizeBaseUrl(url);
    if (normalized === null) {
      throw new Error('URL base inválida. Informe um endereço http ou https completo.');
    }
    this.persist(normalized);
    this.value.set(normalized);
  }

  clear(): void {
    this.persist(null);
    this.value.set(readGlobalBaseUrl());
  }

  url(path: string): string | null {
    const base = this.value();
    if (base === null) return null;
    const suffix = path.startsWith('/') ? path : `/${path}`;
    return `${base}${API_VERSION_PREFIX}${suffix}`;
  }

  private persist(normalized: string | null): void {
    if (typeof localStorage === 'undefined') return;
    try {
      if (normalized === null) localStorage.removeItem(API_BASE_URL_STORAGE_KEY);
      else localStorage.setItem(API_BASE_URL_STORAGE_KEY, normalized);
    } catch {
      return;
    }
  }
}
