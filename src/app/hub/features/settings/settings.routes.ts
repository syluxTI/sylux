import { Routes } from '@angular/router';

export const SETTINGS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./settings').then((m) => m.Settings),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'conexao' },
      {
        path: 'conexao',
        title: 'Conexão com a API · SYLUX',
        loadComponent: () => import('./conexao/conexao').then((m) => m.SettingsConexao),
      },
      {
        path: 'plataforma',
        title: 'Plataforma · Configurações · SYLUX',
        loadComponent: () => import('./plataforma/plataforma').then((m) => m.SettingsPlataforma),
      },
      {
        path: 'cache',
        title: 'Cache · Configurações · SYLUX',
        loadComponent: () => import('./cache/cache').then((m) => m.SettingsCache),
      },
      {
        path: 'sessoes',
        title: 'Sessões e limites · Configurações · SYLUX',
        loadComponent: () => import('./sessoes/sessoes').then((m) => m.SettingsSessoes),
      },
      {
        path: 'retencao',
        title: 'Retenção · Configurações · SYLUX',
        loadComponent: () => import('./retencao/retencao').then((m) => m.SettingsRetencao),
      },
      {
        path: 'processamento',
        title: 'Processamento · Configurações · SYLUX',
        loadComponent: () =>
          import('./processamento/processamento').then((m) => m.SettingsProcessamento),
      },
      { path: '**', redirectTo: 'conexao' },
    ],
  },
];
