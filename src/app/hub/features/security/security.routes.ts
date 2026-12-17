import { Routes } from '@angular/router';

export const SECURITY_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./security').then((m) => m.Security),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'sessoes' },
      {
        path: 'sessoes',
        title: 'Sessões administrativas · Segurança',
        loadComponent: () => import('./sessions/security-sessions').then((m) => m.SecuritySessions),
      },
      {
        path: 'autenticacao',
        title: 'Auditoria de autenticação · Segurança',
        loadComponent: () =>
          import('./auth-events/security-auth-events').then((m) => m.SecurityAuthEvents),
      },
      {
        path: 'limites',
        title: 'Rate limiting · Segurança',
        loadComponent: () =>
          import('./rate-limits/security-rate-limits').then((m) => m.SecurityRateLimits),
      },
      {
        path: 'politicas',
        title: 'Políticas aplicadas · Segurança',
        loadComponent: () => import('./posture/security-posture').then((m) => m.SecurityPostureView),
      },
      { path: '**', redirectTo: 'sessoes' },
    ],
  },
];
