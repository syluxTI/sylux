import { Page, ServiceStatus } from '../../core';

export type HorsepassRole = 'ADMIN' | 'LEADER' | 'CASHIER' | 'SELLER' | 'CREDENTIALER';

export const HORSEPASS_ROLE_LABELS: Readonly<Record<HorsepassRole, string>> = {
  ADMIN: 'Admin',
  LEADER: 'Líder',
  CASHIER: 'Caixa',
  SELLER: 'Vendedor',
  CREDENTIALER: 'Credenciador',
};

export type HorsepassEventStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

export const HORSEPASS_EVENT_STATUS_LABELS: Readonly<Record<HorsepassEventStatus, string>> = {
  DRAFT: 'Rascunho',
  ACTIVE: 'Ativo',
  ARCHIVED: 'Arquivado',
};

export type HorsepassTicketStatus = 'PENDING' | 'VALIDATED' | 'REVOKED';

export const HORSEPASS_TICKET_STATUS_LABELS: Readonly<Record<HorsepassTicketStatus, string>> = {
  PENDING: 'Sem check-in',
  VALIDATED: 'Credenciado',
  REVOKED: 'Não autorizado',
};

export type HorsepassTicketTier = 'VIP' | 'GOLD' | 'SILVER';

export const HORSEPASS_TICKET_TIER_LABELS: Readonly<Record<HorsepassTicketTier, string>> = {
  VIP: 'VIP',
  GOLD: 'Gold',
  SILVER: 'Silver',
};

export type HorsepassTicketSource = 'SPREADSHEET' | 'EDUZZ' | 'TYPEFORM' | 'MANUAL';

export const HORSEPASS_TICKET_SOURCE_LABELS: Readonly<Record<HorsepassTicketSource, string>> = {
  SPREADSHEET: 'Planilha',
  EDUZZ: 'Eduzz',
  TYPEFORM: 'Typeform',
  MANUAL: 'Incluído no credenciamento',
};

export type HorsepassTicketOrigin = 'SALE' | 'COURTESY';

export const HORSEPASS_TICKET_ORIGIN_LABELS: Readonly<Record<HorsepassTicketOrigin, string>> = {
  SALE: 'Venda',
  COURTESY: 'Cortesia',
};

export type HorsepassValidationOutcome = 'APPROVED' | 'DUPLICATE' | 'REVOKED';

export const HORSEPASS_VALIDATION_OUTCOME_LABELS: Readonly<
  Record<HorsepassValidationOutcome, string>
> = {
  APPROVED: 'Check-in feito',
  DUPLICATE: 'Já fez check-in hoje',
  REVOKED: 'Sem autorização',
};

export type HorsepassValidationMethod =
  | 'QR_NATIVE'
  | 'QR_EXTERNAL'
  | 'SHORT_CODE'
  | 'MANUAL_SEARCH';

export const HORSEPASS_VALIDATION_METHOD_LABELS: Readonly<
  Record<HorsepassValidationMethod, string>
> = {
  QR_NATIVE: 'QR Code',
  QR_EXTERNAL: 'QR do crachá',
  SHORT_CODE: 'Código digitado',
  MANUAL_SEARCH: 'Manual',
};

export type HorsepassIncidentKind =
  | 'INVALID_QR'
  | 'ALREADY_USED_TODAY'
  | 'NOT_IN_BASE'
  | 'DATA_CORRECTED';

export const HORSEPASS_INCIDENT_KIND_LABELS: Readonly<Record<HorsepassIncidentKind, string>> = {
  INVALID_QR: 'QR inválido',
  ALREADY_USED_TODAY: 'QR já usado hoje',
  NOT_IN_BASE: 'Pessoa fora da base',
  DATA_CORRECTED: 'Cadastro corrigido',
};

export type HorsepassPaymentMethod = 'PIX' | 'CREDIT' | 'DEBIT' | 'TRANSFER' | 'CASH';

export const HORSEPASS_PAYMENT_METHOD_LABELS: Readonly<Record<HorsepassPaymentMethod, string>> = {
  PIX: 'Pix',
  CREDIT: 'Crédito',
  DEBIT: 'Débito',
  TRANSFER: 'Transferência',
  CASH: 'Dinheiro',
};

export type HorsepassReconciliationStatus = 'REGISTERED' | 'CHECKED' | 'DIVERGENT';

export const HORSEPASS_RECONCILIATION_LABELS: Readonly<
  Record<HorsepassReconciliationStatus, string>
> = {
  REGISTERED: 'Registrado',
  CHECKED: 'Conferido',
  DIVERGENT: 'Divergente',
};

export type HorsepassOrderStatus =
  | 'OPEN'
  | 'CLOSED'
  | 'FORM_FILLED'
  | 'PAYMENT_REVIEW'
  | 'PAID'
  | 'CONTRACT_SIGNED'
  | 'CANCELED';

export const HORSEPASS_ORDER_STATUS_LABELS: Readonly<Record<HorsepassOrderStatus, string>> = {
  OPEN: 'Aberto',
  CLOSED: 'Fechado',
  FORM_FILLED: 'Formulário preenchido',
  PAYMENT_REVIEW: 'Pago, aguardando aprovação',
  PAID: 'Pago',
  CONTRACT_SIGNED: 'Contrato assinado',
  CANCELED: 'Cancelado',
};

export type HorsepassReportPeriod = 'DAY1' | 'DAY2' | 'POST' | 'ALL';

export const HORSEPASS_REPORT_PERIOD_LABELS: Readonly<Record<HorsepassReportPeriod, string>> = {
  DAY1: 'Dia 1',
  DAY2: 'Dia 2',
  POST: 'Pós-evento',
  ALL: 'Consolidado',
};

export const HORSEPASS_REPORT_PERIODS: readonly HorsepassReportPeriod[] = [
  'ALL',
  'DAY1',
  'DAY2',
  'POST',
] as const;

export interface HorsepassEventDay {
  readonly date: string;
  readonly dayIndex: number | null;
  readonly isLive: boolean;
}

export interface HorsepassEvent {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly description: string | null;
  readonly venue: string | null;
  readonly status: HorsepassEventStatus;
  readonly isDefault: boolean;
  readonly startsAt: string | null;
  readonly endsAt: string | null;
  readonly timezone: string;
  readonly days: readonly string[];
  readonly capacity: number | null;
  readonly expectedAttendance: number | null;
  readonly cashierLocation: string | null;
  readonly goalWindowStart: string | null;
  readonly goalWindowEnd: string | null;
  readonly externalQrRequiresConfirmation: boolean;
  readonly today: HorsepassEventDay | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface HorsepassEventListItem extends HorsepassEvent {
  readonly ticketCount: number | null;
  readonly presentToday: number | null;
  readonly validatedCount: number | null;
}

export interface HorsepassTicketCategory {
  readonly id: string;
  readonly name: string;
  readonly tier: HorsepassTicketTier | null;
  readonly ticketCount: number;
  readonly activeTodayCount: number;
}

export interface HorsepassHourlyCount {
  readonly hour: number;
  readonly count: number;
}

export interface HorsepassCheckinBreakdown {
  readonly present: number | null;
  readonly expected: number | null;
  readonly arrivalsByHour: readonly HorsepassHourlyCount[];
  readonly peakHour: number | null;
  readonly qrShare: number | null;
  readonly manualShare: number | null;
}

export interface HorsepassValidationBreakdown {
  readonly approved: number | null;
  readonly duplicate: number | null;
  readonly revoked: number | null;
  readonly byMethod: readonly HorsepassMethodCount[];
}

export interface HorsepassMethodCount {
  readonly method: HorsepassValidationMethod;
  readonly count: number;
}

export interface HorsepassEventDetail {
  readonly event: HorsepassEvent;
  readonly categories: readonly HorsepassTicketCategory[];
  readonly checkins: HorsepassCheckinBreakdown | null;
  readonly validations: HorsepassValidationBreakdown | null;
  readonly generatedAt: string | null;
}

export interface HorsepassMilestone {
  readonly id: string;
  readonly amountCents: number;
  readonly prize: string;
  readonly sortOrder: number;
  readonly reachedAt: string | null;
}

export interface HorsepassGoalStatus {
  readonly eventId: string;
  readonly windowStart: string | null;
  readonly windowEnd: string | null;
  readonly paidCents: number;
  readonly paidOrders: number;
  readonly paidItems: number;
  readonly targetCents: number | null;
  readonly milestones: readonly HorsepassMilestone[];
  readonly updatedAt: string;
}

export interface HorsepassSalesTotals {
  readonly paidCents: number | null;
  readonly paidItems: number | null;
  readonly awaitingPaymentCount: number | null;
  readonly awaitingPaymentCents: number | null;
  readonly directPaidCents: number | null;
}

export interface HorsepassOverview {
  readonly integration: ServiceStatus;
  readonly event: HorsepassEvent | null;
  readonly period: HorsepassReportPeriod | null;
  readonly checkins: HorsepassCheckinBreakdown | null;
  readonly sales: HorsepassSalesTotals | null;
  readonly goal: HorsepassGoalStatus | null;
  readonly generatedAt: string | null;
}

export interface HorsepassValidationRecord {
  readonly id: string;
  readonly outcome: HorsepassValidationOutcome;
  readonly method: HorsepassValidationMethod;
  readonly createdAt: string;
  readonly eventDay: string;
  readonly entryPoint: string | null;
  readonly ticketId: string;
  readonly ticketCategory: string | null;
  readonly customerName: string;
  readonly customerDocumentMasked: string;
  readonly validatedByName: string;
}

export interface HorsepassIncident {
  readonly id: string;
  readonly kind: HorsepassIncidentKind;
  readonly eventDay: string;
  readonly personName: string | null;
  readonly note: string | null;
  readonly entryPoint: string | null;
  readonly reportedByName: string;
  readonly createdAt: string;
}

export interface HorsepassCredentialerCount {
  readonly userId: string;
  readonly displayName: string;
  readonly count: number;
}

export interface HorsepassEntryPointCount {
  readonly entryPoint: string | null;
  readonly count: number;
}

export interface HorsepassIncidentCount {
  readonly kind: HorsepassIncidentKind;
  readonly count: number;
}

export type HorsepassPrintJobStatus = 'PENDING' | 'PRINTING' | 'PRINTED' | 'FAILED' | 'EXPIRED';

export const HORSEPASS_PRINT_JOB_STATUS_LABELS: Readonly<Record<HorsepassPrintJobStatus, string>> =
  {
    PENDING: 'Na fila',
    PRINTING: 'Imprimindo',
    PRINTED: 'Impressa',
    FAILED: 'Falhou',
    EXPIRED: 'Expirada',
  };

export interface HorsepassPrintQueue {
  readonly pending: number;
  readonly printing: number;
  readonly failed: number;
  readonly stationsOnline: number;
}

export interface HorsepassAccreditation {
  readonly integration: ServiceStatus;
  readonly event: HorsepassEvent | null;
  readonly eventDay: string | null;
  readonly presentToday: number | null;
  readonly expected: number | null;
  readonly printQueue: HorsepassPrintQueue | null;
  readonly byCredentialer: readonly HorsepassCredentialerCount[];
  readonly byEntryPoint: readonly HorsepassEntryPointCount[];
  readonly byMethod: readonly HorsepassMethodCount[];
  readonly incidents: readonly HorsepassIncidentCount[];
  readonly recent: readonly HorsepassValidationRecord[];
  readonly generatedAt: string | null;
}

export interface HorsepassTransaction {
  readonly id: string;
  readonly orderId: string;
  readonly orderNumber: number;
  readonly orderStatus: HorsepassOrderStatus;
  readonly customerName: string;
  readonly sellerDisplayName: string | null;
  readonly method: HorsepassPaymentMethod;
  readonly amountCents: number;
  readonly installments: number;
  readonly acquirer: string | null;
  readonly transactionId: string | null;
  readonly payerName: string | null;
  readonly payerDocumentMasked: string | null;
  readonly reconciliation: HorsepassReconciliationStatus;
  readonly reconciledByName: string | null;
  readonly reconciledAt: string | null;
  readonly reconciliationNote: string | null;
  readonly rejectedAt: string | null;
  readonly registeredByName: string;
  readonly createdAt: string;
}

export interface HorsepassTransactionTotals {
  readonly amountCents: number | null;
  readonly registeredCount: number | null;
  readonly checkedCount: number | null;
  readonly divergentCount: number | null;
  readonly balanceReceivableCents: number | null;
  readonly balanceReceivableOrders: number | null;
  readonly pendingCents: number | null;
  readonly refundedCents: number | null;
}

export interface HorsepassTransactionsPage extends Page<HorsepassTransaction> {
  readonly totals: HorsepassTransactionTotals | null;
}

export interface HorsepassEventsQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly search: string;
  readonly status: HorsepassEventStatus | null;
}

export interface HorsepassTransactionsQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly search: string;
  readonly period: HorsepassReportPeriod;
  readonly reconciliation: HorsepassReconciliationStatus | null;
  readonly method: HorsepassPaymentMethod | null;
}
