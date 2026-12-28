import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { EnvironmentProviders, ErrorHandler, makeEnvironmentProviders } from '@angular/core';
import { HubErrorHandler } from './errors/hub-error-handler';
import { correlationInterceptor } from './http/correlation';

export function provideHub(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideHttpClient(withInterceptors([correlationInterceptor]), withFetch()),
    { provide: ErrorHandler, useClass: HubErrorHandler },
  ]);
}
