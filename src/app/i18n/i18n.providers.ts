import {
  EnvironmentProviders,
  InjectionToken,
  makeEnvironmentProviders,
  inject,
  provideAppInitializer,
} from '@angular/core';
import { DEFAULT_GEO_CONFIG, GEO_CONFIG, GeoConfig } from './geo.service';
import { I18nService } from './i18n.service';

export interface I18nSettings {
  readonly waitForGeoMs: number;
}

export interface I18nOptions {
  readonly geo?: Partial<GeoConfig>;
  readonly waitForGeoMs?: number;
}

export const DEFAULT_I18N_SETTINGS: I18nSettings = {
  waitForGeoMs: 1200,
};

export const I18N_SETTINGS = new InjectionToken<I18nSettings>('SYLUX_I18N_SETTINGS', {
  providedIn: 'root',
  factory: () => DEFAULT_I18N_SETTINGS,
});

export function provideI18n(options: I18nOptions = {}): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: GEO_CONFIG,
      useValue: { ...DEFAULT_GEO_CONFIG, ...(options.geo ?? {}) } satisfies GeoConfig,
    },
    {
      provide: I18N_SETTINGS,
      useValue: {
        ...DEFAULT_I18N_SETTINGS,
        ...(options.waitForGeoMs === undefined ? {} : { waitForGeoMs: options.waitForGeoMs }),
      } satisfies I18nSettings,
    },
    provideAppInitializer(() => inject(I18nService).init()),
  ]);
}
