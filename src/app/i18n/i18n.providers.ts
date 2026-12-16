import {
  EnvironmentProviders,
  makeEnvironmentProviders,
  inject,
  provideAppInitializer,
} from '@angular/core';
import { DEFAULT_GEO_CONFIG, GEO_CONFIG, GeoConfig } from './geo.service';
import { I18nService } from './i18n.service';

export interface I18nOptions {
  readonly geo?: Partial<GeoConfig>;
}

export function provideI18n(options: I18nOptions = {}): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: GEO_CONFIG,
      useValue: { ...DEFAULT_GEO_CONFIG, ...(options.geo ?? {}) } satisfies GeoConfig,
    },
    provideAppInitializer(() => inject(I18nService).init()),
  ]);
}
