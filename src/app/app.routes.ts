import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    data: { seoKey: 'hub' },
    loadComponent: () => import('./pages/hub/hub').then((m) => m.Hub),
  },
  {
    path: 'orbit',
    data: { seoKey: 'orbit' },
    loadComponent: () => import('./pages/orbit/orbit').then((m) => m.Orbit),
  },
  {
    path: 'paper',
    data: { seoKey: 'paper' },
    loadComponent: () => import('./pages/paper/paper').then((m) => m.Paper),
  },
  {
    path: 'flux',
    data: { seoKey: 'flux' },
    loadComponent: () => import('./pages/flux/flux').then((m) => m.Flux),
  },
  {
    path: 'grid',
    data: { seoKey: 'grid' },
    loadComponent: () => import('./pages/grid/grid').then((m) => m.Grid),
  },
  {
    path: 'echo',
    data: { seoKey: 'echo' },
    loadComponent: () => import('./pages/echo/echo').then((m) => m.Echo),
  },
  {
    path: 'horsepass',
    data: { seoKey: 'horsepass' },
    loadComponent: () => import('./pages/horsepass/horsepass').then((m) => m.HorsePass),
  },
  {
    path: 'aquiles',
    data: { seoKey: 'aquiles' },
    loadComponent: () => import('./pages/aquiles/aquiles').then((m) => m.Aquiles),
  },
  {
    path: 'hub',
    loadChildren: () => import('./hub/hub.routes').then((m) => m.HUB_ROUTES),
  },
  {
    path: '**',
    data: { seoKey: 'notFound' },
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFound),
  },
];
