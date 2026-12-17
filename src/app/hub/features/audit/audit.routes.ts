import { Routes } from '@angular/router';

export const AUDIT_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./audit').then((m) => m.Audit),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'eventos' },
      {
        path: 'eventos',
        title: 'Auditoria · Eventos',
        loadComponent: () => import('./events/audit-events').then((m) => m.AuditEvents),
      },
      {
        path: 'eventos/:id',
        title: 'Auditoria · Evento',
        loadComponent: () =>
          import('./event-detail/audit-event-detail').then((m) => m.AuditEventDetailScreen),
      },
      {
        path: 'outbox',
        title: 'Auditoria · Outbox',
        loadComponent: () => import('./outbox/audit-outbox').then((m) => m.AuditOutbox),
      },
    ],
  },
];
