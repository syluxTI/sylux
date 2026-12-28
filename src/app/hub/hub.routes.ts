import { Routes } from '@angular/router';
import { hubAuthGuard } from './core/auth/hub-auth.guard';
import { HubShell } from './shell/hub-shell';

export const HUB_ROUTES: Routes = [
  {
    path: 'entrar',
    loadComponent: () => import('./shell/login/hub-login').then((m) => m.HubLogin),
  },
  {
    path: '',
    component: HubShell,
    canActivate: [hubAuthGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadChildren: () =>
          import('./features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES),
      },
      {
        path: 'aquiles',
        loadChildren: () => import('./features/aquiles/aquiles.routes').then((m) => m.AQUILES_ROUTES),
      },
      {
        path: 'loopgate',
        loadChildren: () =>
          import('./features/loopgate/loopgate.routes').then((m) => m.LOOPGATE_ROUTES),
      },
      {
        path: 'horsepass',
        loadChildren: () =>
          import('./features/horsepass/horsepass.routes').then((m) => m.HORSEPASS_ROUTES),
      },
      {
        path: 'auditoria',
        loadChildren: () => import('./features/audit/audit.routes').then((m) => m.AUDIT_ROUTES),
      },
      {
        path: 'integracoes',
        loadChildren: () =>
          import('./features/integrations/integrations.routes').then((m) => m.INTEGRATIONS_ROUTES),
      },
      {
        path: 'configuracoes',
        loadChildren: () =>
          import('./features/settings/settings.routes').then((m) => m.SETTINGS_ROUTES),
      },
      {
        path: 'seguranca',
        loadChildren: () =>
          import('./features/security/security.routes').then((m) => m.SECURITY_ROUTES),
      },
      { path: '**', redirectTo: 'dashboard' },
    ],
  },
];
