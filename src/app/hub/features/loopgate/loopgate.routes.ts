import { Routes } from '@angular/router';

export const LOOPGATE_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./loopgate').then((m) => m.Loopgate),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'visao-geral' },
      {
        path: 'visao-geral',
        title: 'Loopgate · Visão geral',
        loadComponent: () => import('./pages/visao-geral/visao-geral').then((m) => m.LoopgateVisaoGeral),
      },
      {
        path: 'perfis',
        title: 'Loopgate · Perfis',
        loadComponent: () => import('./pages/perfis/perfis').then((m) => m.LoopgatePerfis),
      },
      {
        path: 'perfis/:id',
        title: 'Loopgate · Perfil',
        loadComponent: () =>
          import('./pages/perfil-detalhe/perfil-detalhe').then((m) => m.LoopgatePerfilDetalhe),
      },
      {
        path: 'links',
        title: 'Loopgate · Links',
        loadComponent: () => import('./pages/links/links').then((m) => m.LoopgateLinks),
      },
      {
        path: 'dominios',
        title: 'Loopgate · Domínios',
        loadComponent: () => import('./pages/dominios/dominios').then((m) => m.LoopgateDominios),
      },
    ],
  },
];
