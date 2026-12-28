import { Routes } from '@angular/router';

export const HORSEPASS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./horsepass').then((m) => m.Horsepass),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'visao-geral' },
      {
        path: 'visao-geral',
        title: 'HorsePass · Visão geral',
        loadComponent: () => import('./visao-geral/visao-geral').then((m) => m.HorsepassVisaoGeral),
      },
      {
        path: 'eventos',
        title: 'HorsePass · Eventos',
        loadComponent: () => import('./eventos/eventos').then((m) => m.HorsepassEventos),
      },
      {
        path: 'eventos/:id',
        title: 'HorsePass · Evento',
        loadComponent: () =>
          import('./evento-detalhe/evento-detalhe').then((m) => m.HorsepassEventoDetalhe),
      },
      {
        path: 'credenciamento',
        title: 'HorsePass · Credenciamento',
        loadComponent: () =>
          import('./credenciamento/credenciamento').then((m) => m.HorsepassCredenciamento),
      },
      {
        path: 'financeiro',
        title: 'HorsePass · Financeiro',
        loadComponent: () => import('./financeiro/financeiro').then((m) => m.HorsepassFinanceiro),
      },
      { path: '**', redirectTo: 'visao-geral' },
    ],
  },
];
