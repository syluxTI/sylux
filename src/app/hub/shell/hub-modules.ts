export interface HubModule {
  readonly path: string;
  readonly label: string;
  readonly hint: string;
  readonly shortcut: string;
  readonly code: string;
}

export const HUB_MODULES: readonly HubModule[] = [
  {
    path: '/hub/dashboard',
    label: 'Dashboard',
    hint: 'Indicadores do ecossistema',
    shortcut: '1',
    code: 'DSH',
  },
  {
    path: '/hub/aquiles',
    label: 'AquilesCRM',
    hint: 'Relacionamento e pipeline',
    shortcut: '2',
    code: 'AQL',
  },
  {
    path: '/hub/loopgate',
    label: 'Loopgate',
    hint: 'Contas, analytics e mapa',
    shortcut: '3',
    code: 'LPG',
  },
  {
    path: '/hub/horsepass',
    label: 'Horsepass',
    hint: 'Credenciamento e financeiro',
    shortcut: '4',
    code: 'HRP',
  },
  {
    path: '/hub/auditoria',
    label: 'Auditoria',
    hint: 'Eventos e outbox',
    shortcut: '5',
    code: 'AUD',
  },
  {
    path: '/hub/integracoes',
    label: 'Integrações',
    hint: 'Conexões externas',
    shortcut: '6',
    code: 'INT',
  },
  {
    path: '/hub/configuracoes',
    label: 'Configurações',
    hint: 'Parâmetros globais',
    shortcut: '7',
    code: 'CFG',
  },
  {
    path: '/hub/seguranca',
    label: 'Segurança',
    hint: 'Sessões e limites',
    shortcut: '8',
    code: 'SEC',
  },
];
