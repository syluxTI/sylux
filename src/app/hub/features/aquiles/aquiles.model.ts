import { ServiceStatus } from '../../core';

export type AquilesRole = 'ADMIN' | 'C_LEVEL' | 'LIDER' | 'MEMBRO';

export type AquilesSectorKey = string;

export interface AquilesUserRef {
  readonly id: string;
  readonly nome: string;
  readonly papel: AquilesRole;
  readonly rotuloPapel: string | null;
  readonly ativo: boolean;
}

export interface AquilesAccount {
  readonly id: string;
  readonly nome: string;
  readonly cnpj: string | null;
  readonly cnpjFormatado: string | null;
  readonly site: string | null;
  readonly email: string | null;
  readonly telefone: string | null;
  readonly segmento: string | null;
  readonly cidade: string | null;
  readonly uf: string | null;
  readonly responsavel: AquilesUserRef | null;
  readonly etiquetas: readonly string[];
  readonly quantidadeContatos: number;
  readonly criadoEm: string;
  readonly atualizadoEm: string;
}

export type AquilesAccountOrdering = 'nome' | 'criadoEm' | 'atualizadoEm';
export type AquilesSortDirection = 'asc' | 'desc';

export interface AquilesAccountQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly busca: string | null;
  readonly uf: string | null;
  readonly etiqueta: string | null;
  readonly semResponsavel: boolean | null;
  readonly ordenarPor: AquilesAccountOrdering;
  readonly ordem: AquilesSortDirection;
}

export const AQUILES_ACCOUNT_ORDERING_LABELS: Readonly<
  Record<AquilesAccountOrdering, string>
> = {
  nome: 'Nome',
  criadoEm: 'Cadastro',
  atualizadoEm: 'Atualização',
};

export const AQUILES_UFS: readonly string[] = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
] as const;

export type AquilesStageKind = 'ABERTA' | 'GANHO' | 'PERDIDO';

export const AQUILES_STAGE_KIND_LABELS: Readonly<Record<AquilesStageKind, string>> = {
  ABERTA: 'Aberta',
  GANHO: 'Ganho',
  PERDIDO: 'Perdido',
};

export type AquilesPipelineVisibility = 'SETOR' | 'RESTRITA';

export const AQUILES_VISIBILITY_LABELS: Readonly<Record<AquilesPipelineVisibility, string>> = {
  SETOR: 'Setor dono',
  RESTRITA: 'Restrita',
};

export interface AquilesStage {
  readonly id: string;
  readonly funilId: string;
  readonly nome: string;
  readonly chave: string | null;
  readonly ordem: number;
  readonly tipo: AquilesStageKind;
  readonly prazoDias: number | null;
  readonly probabilidade: number | null;
  readonly negociosAtuais: number | null;
  readonly valorAtual: string | null;
  readonly parados: number | null;
}

export interface AquilesPipelineMetrics {
  readonly negociosCriados: number;
  readonly negociosAbertos: number;
  readonly negociosGanhos: number;
  readonly negociosPerdidos: number;
  readonly taxaDeGanho: number | null;
  readonly cicloMedioDias: number | null;
  readonly parados: number;
}

export interface AquilesPipeline {
  readonly id: string;
  readonly nome: string;
  readonly area: AquilesSectorKey;
  readonly nomeSetor: string | null;
  readonly descricao: string | null;
  readonly visibilidade: AquilesPipelineVisibility;
  readonly base: boolean;
  readonly ativo: boolean;
  readonly ordem: number;
  readonly etapas: readonly AquilesStage[];
  readonly metricas: AquilesPipelineMetrics | null;
}

export type AquilesActorKind = 'USUARIO' | 'SISTEMA' | 'WEBHOOK' | 'AUTOMACAO' | 'IA';

export const AQUILES_ACTOR_LABELS: Readonly<Record<AquilesActorKind, string>> = {
  USUARIO: 'Usuário',
  SISTEMA: 'Sistema',
  WEBHOOK: 'Webhook',
  AUTOMACAO: 'Automação',
  IA: 'IA',
};

export interface AquilesTimelineEvent {
  readonly id: string;
  readonly acao: string;
  readonly entidade: string;
  readonly entidadeId: string | null;
  readonly resumo: string;
  readonly tipoAtor: AquilesActorKind;
  readonly atorDescricao: string | null;
  readonly criadoEm: string;
}

export interface AquilesCounts {
  readonly contatos: number;
  readonly empresas: number;
  readonly negociosAbertos: number;
  readonly negociosGanhos: number;
  readonly negociosPerdidos: number;
  readonly atividadesPendentes: number;
  readonly funisAtivos: number;
  readonly usuariosAtivos: number;
}

export type AquilesIntegrationState = 'ATIVA' | 'INATIVA' | 'PRECISA_ATENCAO';

export const AQUILES_INTEGRATION_LABELS: Readonly<Record<AquilesIntegrationState, string>> = {
  ATIVA: 'Ativa',
  INATIVA: 'Inativa',
  PRECISA_ATENCAO: 'Precisa de atenção',
};

export interface AquilesOverview {
  readonly integracao: ServiceStatus;
  readonly situacao: AquilesIntegrationState | null;
  readonly instancia: string | null;
  readonly versao: string | null;
  readonly contagens: AquilesCounts | null;
  readonly ultimaSincronizacaoEm: string | null;
  readonly recentes: readonly AquilesTimelineEvent[];
}

export interface AquilesQueue {
  readonly nome: string;
  readonly pendentes: number;
  readonly ativas: number;
  readonly falhasRecentes: number;
  readonly maisAntigaParadaSegundos: number | null;
  readonly travada: boolean;
}

export interface AquilesInboundSummary {
  readonly total24h: number;
  readonly erros24h: number;
  readonly ultimoRecebimentoEm: string | null;
  readonly aguardandoProcessamento: number;
}

export interface AquilesOutboundSummary {
  readonly pendentes: number;
  readonly falhas: number;
  readonly entregues24h: number;
  readonly proximaTentativaEm: string | null;
  readonly falhasConsecutivas: number;
  readonly desativadoAutomaticamenteEm: string | null;
}

export interface AquilesSyncError {
  readonly id: string;
  readonly contexto: string;
  readonly mensagem: string;
  readonly criadoEm: string;
}

export type AquilesSyncRunState = 'OCIOSO' | 'NA_FILA' | 'EXECUTANDO' | 'FALHOU';

export const AQUILES_RUN_LABELS: Readonly<Record<AquilesSyncRunState, string>> = {
  OCIOSO: 'Ociosa',
  NA_FILA: 'Na fila',
  EXECUTANDO: 'Executando',
  FALHOU: 'Falhou',
};

export interface AquilesSyncState {
  readonly estado: AquilesSyncRunState;
  readonly ultimaExecucaoEm: string | null;
  readonly ultimaDuracaoMs: number | null;
  readonly correlationId: string | null;
  readonly entrada: AquilesInboundSummary;
  readonly saida: AquilesOutboundSummary;
  readonly filas: readonly AquilesQueue[];
  readonly erros: readonly AquilesSyncError[];
}

export interface AquilesSyncRun {
  readonly estado: AquilesSyncRunState;
  readonly aceitoEm: string;
  readonly correlationId: string | null;
}

export function pipelineDealCount(pipeline: AquilesPipeline): number | null {
  const counted = pipeline.etapas.filter((etapa) => etapa.negociosAtuais !== null);
  if (counted.length === 0) return null;
  return counted.reduce((total, etapa) => total + (etapa.negociosAtuais ?? 0), 0);
}

export function queuePending(queues: readonly AquilesQueue[]): number {
  return queues.reduce((total, queue) => total + queue.pendentes, 0);
}

export function queueStalled(queues: readonly AquilesQueue[]): boolean {
  return queues.some((queue) => queue.travada);
}

export function syncInProgress(state: AquilesSyncState | null): boolean {
  if (state === null) return false;
  return state.estado === 'NA_FILA' || state.estado === 'EXECUTANDO';
}
