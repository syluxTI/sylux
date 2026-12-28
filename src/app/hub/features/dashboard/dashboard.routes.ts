import { Routes } from '@angular/router';

export const DASHBOARD_ROUTES: Routes = [
  {
    path: '',
    title: 'Visão geral · Sylux',
    loadComponent: () => import('./dashboard').then((m) => m.Dashboard),
  },
];
