import { Injectable, InjectionToken, inject, signal } from '@angular/core';

export interface GeoLocation {
  readonly countryCode: string | null;
  readonly countryName: string | null;
  readonly regionCode: string | null;
  readonly regionName: string | null;
  readonly city: string | null;
  readonly timeZone: string | null;
  readonly currency: string | null;
  readonly provider: string;
  readonly detectedAt: number;
}

export interface GeoProvider {
  readonly name: string;
  readonly url: string;
  readonly parse: (payload: unknown) => GeoLocation | null;
}

export interface GeoConfig {
  readonly enabled: boolean;
  readonly timeoutMs: number;
  readonly cacheTtlMs: number;
  readonly respectDoNotTrack: boolean;
  readonly storageKey: string;
  readonly providers: readonly GeoProvider[];
}

type Dict = Record<string, unknown>;

function asDict(value: unknown): Dict | null {
  return value && typeof value === 'object' ? (value as Dict) : null;
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function nested(value: unknown, key: string): string | null {
  const dict = asDict(value);
  return dict ? str(dict[key]) : null;
}

export const IPWHOIS_PROVIDER: GeoProvider = {
  name: 'ipwho.is',
  url: 'https://ipwho.is/?fields=success,country_code,country,region,region_code,city,timezone,currency',
  parse: (payload) => {
    const d = asDict(payload);
    if (!d || d['success'] === false) return null;
    const countryCode = str(d['country_code']);
    if (!countryCode) return null;
    return {
      countryCode: countryCode.toUpperCase(),
      countryName: str(d['country']),
      regionCode: str(d['region_code']),
      regionName: str(d['region']),
      city: str(d['city']),
      timeZone: str(d['timezone']) ?? nested(d['timezone'], 'id'),
      currency: str(d['currency']) ?? nested(d['currency'], 'code'),
      provider: 'ipwho.is',
      detectedAt: Date.now(),
    };
  },
};

export const IPAPI_PROVIDER: GeoProvider = {
  name: 'ipapi.co',
  url: 'https://ipapi.co/json/',
  parse: (payload) => {
    const d = asDict(payload);
    const countryCode = d ? str(d['country_code']) : null;
    if (!d || !countryCode) return null;
    return {
      countryCode: countryCode.toUpperCase(),
      countryName: str(d['country_name']),
      regionCode: str(d['region_code']),
      regionName: str(d['region']),
      city: str(d['city']),
      timeZone: str(d['timezone']),
      currency: str(d['currency']),
      provider: 'ipapi.co',
      detectedAt: Date.now(),
    };
  },
};

export const COUNTRY_IS_PROVIDER: GeoProvider = {
  name: 'api.country.is',
  url: 'https://api.country.is/',
  parse: (payload) => {
    const d = asDict(payload);
    const countryCode = d ? str(d['country']) : null;
    if (!countryCode) return null;
    return {
      countryCode: countryCode.toUpperCase(),
      countryName: null,
      regionCode: null,
      regionName: null,
      city: null,
      timeZone: null,
      currency: null,
      provider: 'api.country.is',
      detectedAt: Date.now(),
    };
  },
};

export const DEFAULT_GEO_CONFIG: GeoConfig = {
  enabled: true,
  timeoutMs: 2500,
  cacheTtlMs: 12 * 60 * 60 * 1000,
  respectDoNotTrack: false,
  storageKey: 'sylux.geo',
  providers: [IPWHOIS_PROVIDER, IPAPI_PROVIDER, COUNTRY_IS_PROVIDER],
};

export const GEO_CONFIG = new InjectionToken<GeoConfig>('SYLUX_GEO_CONFIG', {
  providedIn: 'root',
  factory: () => DEFAULT_GEO_CONFIG,
});

@Injectable({ providedIn: 'root' })
export class GeoService {
  private readonly config = inject(GEO_CONFIG);

  readonly location = signal<GeoLocation | null>(null);
  readonly status = signal<'idle' | 'loading' | 'ready' | 'unavailable' | 'disabled'>('idle');

  private pending: Promise<GeoLocation | null> | null = null;

  async detect(): Promise<GeoLocation | null> {
    if (this.pending) return this.pending;
    this.pending = this.run();
    const result = await this.pending;
    this.pending = null;
    return result;
  }

  clearCache(): void {
    try {
      localStorage.removeItem(this.config.storageKey);
    } catch {
      void 0;
    }
  }

  private async run(): Promise<GeoLocation | null> {
    if (!this.config.enabled || !this.isAllowed()) {
      this.status.set('disabled');
      return null;
    }

    const cached = this.readCache();
    if (cached) {
      this.location.set(cached);
      this.status.set('ready');
      return cached;
    }

    this.status.set('loading');
    for (const provider of this.config.providers) {
      const result = await this.query(provider);
      if (result) {
        this.location.set(result);
        this.status.set('ready');
        this.writeCache(result);
        return result;
      }
    }

    this.status.set('unavailable');
    return null;
  }

  private isAllowed(): boolean {
    if (typeof fetch !== 'function') return false;
    if (!this.config.respectDoNotTrack) return true;
    const nav = navigator as Navigator & { doNotTrack?: string; msDoNotTrack?: string };
    const win = window as Window & { doNotTrack?: string };
    const flags = [nav.doNotTrack, win.doNotTrack, nav.msDoNotTrack];
    return !flags.some((flag) => flag === '1' || flag === 'yes');
  }

  private async query(provider: GeoProvider): Promise<GeoLocation | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const response = await fetch(provider.url, {
        signal: controller.signal,
        credentials: 'omit',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) return null;
      return provider.parse(await response.json());
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private readCache(): GeoLocation | null {
    try {
      const raw = localStorage.getItem(this.config.storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as GeoLocation;
      if (!parsed?.countryCode) return null;
      if (Date.now() - (parsed.detectedAt ?? 0) > this.config.cacheTtlMs) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  private writeCache(location: GeoLocation): void {
    try {
      localStorage.setItem(this.config.storageKey, JSON.stringify(location));
    } catch {
      void 0;
    }
  }
}
