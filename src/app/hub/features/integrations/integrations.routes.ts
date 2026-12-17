import { Routes } from '@angular/router';

export const INTEGRATIONS_ROUTES: Routes = [
  {
    path: '',
    title: 'Integrações · SYLUX',
    loadComponent: () =>
      import('./integrations-overview/integrations-overview').then((m) => m.IntegrationsOverview),
  },
  {
    path: ':id',
    title: 'Conexão · SYLUX',
    loadComponent: () =>
      import('./integration-detail/integration-detail').then((m) => m.IntegrationDetail),
  },
];
