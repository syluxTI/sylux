import { Routes } from '@angular/router';

export const AQUILES_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./aquiles').then((m) => m.Aquiles),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'visao-geral' },
      {
        path: 'visao-geral',
        title: 'AquilesCRM · Visão geral',
        loadComponent: () => import('./pages/visao-geral').then((m) => m.AquilesVisaoGeral),
      },
      {
        path: 'contas',
        title: 'AquilesCRM · Contas',
        loadComponent: () => import('./pages/contas').then((m) => m.AquilesContas),
      },
      {
        path: 'pipelines',
        title: 'AquilesCRM · Pipelines',
        loadComponent: () => import('./pages/pipelines').then((m) => m.AquilesPipelines),
      },
      {
        path: 'sincronizacao',
        title: 'AquilesCRM · Sincronização',
        loadComponent: () => import('./pages/sincronizacao').then((m) => m.AquilesSincronizacao),
      },
      { path: '**', redirectTo: 'visao-geral' },
    ],
  },
];
