import { ServiceState, ServiceStatus } from '../../core';

export const LOOPGATE_PLATFORMS = [
  'INSTAGRAM',
  'TIKTOK',
  'YOUTUBE',
  'X',
  'LINKEDIN',
  'GITHUB',
  'WHATSAPP',
  'TELEGRAM',
  'FACEBOOK',
  'THREADS',
  'PINTEREST',
  'SPOTIFY',
  'TWITCH',
  'DISCORD',
  'BEHANCE',
  'DRIBBBLE',
  'MEDIUM',
  'SUBSTACK',
  'EMAIL',
  'WEBSITE',
  'CUSTOM',
] as const;

export type LoopgatePlatform = (typeof LOOPGATE_PLATFORMS)[number];

export const LOOPGATE_PLATFORM_LABELS: Readonly<Record<LoopgatePlatform, string>> = {
  INSTAGRAM: 'Instagram',
  TIKTOK: 'TikTok',
  YOUTUBE: 'YouTube',
  X: 'X',
  LINKEDIN: 'LinkedIn',
  GITHUB: 'GitHub',
  WHATSAPP: 'WhatsApp',
  TELEGRAM: 'Telegram',
  FACEBOOK: 'Facebook',
  THREADS: 'Threads',
  PINTEREST: 'Pinterest',
  SPOTIFY: 'Spotify',
  TWITCH: 'Twitch',
  DISCORD: 'Discord',
  BEHANCE: 'Behance',
  DRIBBBLE: 'Dribbble',
  MEDIUM: 'Medium',
  SUBSTACK: 'Substack',
  EMAIL: 'E-mail',
  WEBSITE: 'Site',
  CUSTOM: 'Link',
};

export type LoopgateTheme = 'LIGHT' | 'DARK' | 'SYSTEM';

export const LOOPGATE_THEME_LABELS: Readonly<Record<LoopgateTheme, string>> = {
  LIGHT: 'Claro',
  DARK: 'Escuro',
  SYSTEM: 'Sistema',
};

export type LoopgateTileSize = 'S' | 'W' | 'T' | 'L';

export const LOOPGATE_TILE_SIZE_LABELS: Readonly<Record<LoopgateTileSize, string>> = {
  S: 'Pequena',
  W: 'Larga',
  T: 'Alta',
  L: 'Grande',
};

export type LoopgateCoverType = 'IMAGE' | 'VIDEO';

export const LOOPGATE_COVER_TYPE_LABELS: Readonly<Record<LoopgateCoverType, string>> = {
  IMAGE: 'Imagem',
  VIDEO: 'Vídeo',
};

export type LoopgateTrailerStatus = 'PENDING' | 'READY' | 'FAILED';

export const LOOPGATE_TRAILER_STATUS_LABELS: Readonly<Record<LoopgateTrailerStatus, string>> = {
  PENDING: 'Em fila',
  READY: 'Pronto',
  FAILED: 'Falhou',
};

export type LoopgateBackgroundStyle = 'AURORA' | 'GRADIENT' | 'SOLID' | 'IMAGE';

export const LOOPGATE_BACKGROUND_STYLE_LABELS: Readonly<Record<LoopgateBackgroundStyle, string>> = {
  AURORA: 'Aurora',
  GRADIENT: 'Gradiente',
  SOLID: 'Cor sólida',
  IMAGE: 'Imagem',
};

export type LoopgateRole = 'USER' | 'ADMIN';

export type LoopgatePlanCode = 'FREE_TRIAL' | 'MONTHLY' | 'ANNUAL';

export const LOOPGATE_PLAN_LABELS: Readonly<Record<LoopgatePlanCode, string>> = {
  FREE_TRIAL: 'Teste gratuito',
  MONTHLY: 'Mensal',
  ANNUAL: 'Anual',
};

export type LoopgateSubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'EXPIRED' | 'CANCELED';

export const LOOPGATE_SUBSCRIPTION_STATUS_LABELS: Readonly<
  Record<LoopgateSubscriptionStatus, string>
> = {
  TRIALING: 'Em teste',
  ACTIVE: 'Ativa',
  EXPIRED: 'Expirada',
  CANCELED: 'Cancelada',
};

export interface LoopgateBackground {
  readonly style: LoopgateBackgroundStyle;
  readonly colors: readonly string[];
  readonly imageUrl: string | null;
  readonly overlay: number;
  readonly angle: number | null;
}

export interface LoopgateSubscription {
  readonly plan: LoopgatePlanCode;
  readonly status: LoopgateSubscriptionStatus;
  readonly startedAt: string;
  readonly currentPeriodEnd: string;
  readonly trialUsedAt: string | null;
  readonly canceledAt: string | null;
}

export interface LoopgateAccount {
  readonly id: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly name: string | null;
  readonly avatarUrl: string | null;
  readonly role: LoopgateRole;
  readonly lastLoginAt: string | null;
  readonly createdAt: string;
  readonly deletedAt: string | null;
  readonly subscription: LoopgateSubscription | null;
}

export interface LoopgateProfileSummary {
  readonly id: string;
  readonly username: string;
  readonly displayName: string;
  readonly headline: string | null;
  readonly avatarUrl: string | null;
  readonly theme: LoopgateTheme;
  readonly accentColor: string;
  readonly isPublished: boolean;
  readonly views: number;
  readonly linkCount: number;
  readonly activeLinkCount: number;
  readonly clicks: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LoopgateProfileLink {
  readonly id: string;
  readonly platform: LoopgatePlatform;
  readonly label: string | null;
  readonly handle: string | null;
  readonly url: string;
  readonly position: number;
  readonly tileSize: LoopgateTileSize;
  readonly isActive: boolean;
  readonly clicks: number;
  readonly coverUrl: string | null;
  readonly coverType: LoopgateCoverType;
  readonly coverMuted: boolean;
  readonly autoCoverUrl: string | null;
  readonly autoCoverType: LoopgateCoverType | null;
  readonly autoCoverSource: string | null;
  readonly autoCoverAt: string | null;
  readonly previewFetchedAt: string | null;
  readonly trailerStatus: LoopgateTrailerStatus | null;
  readonly trailerSource: string | null;
  readonly trailerModel: string | null;
  readonly trailerError: string | null;
  readonly trailerUpdatedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LoopgateClickEvent {
  readonly id: string;
  readonly linkId: string;
  readonly referrer: string | null;
  readonly userAgent: string | null;
  readonly createdAt: string;
}

export interface LoopgateClickBucket {
  readonly date: string;
  readonly clicks: number;
}

export interface LoopgateProfileDetail {
  readonly profile: LoopgateProfileSummary;
  readonly bio: string | null;
  readonly tasteNotes: string | null;
  readonly background: LoopgateBackground | null;
  readonly publicUrl: string | null;
  readonly account: LoopgateAccount | null;
  readonly links: readonly LoopgateProfileLink[];
  readonly clicksSeries: readonly LoopgateClickBucket[];
  readonly recentClicks: readonly LoopgateClickEvent[];
}

export interface LoopgateLinkRow {
  readonly id: string;
  readonly profileId: string;
  readonly username: string;
  readonly displayName: string;
  readonly platform: LoopgatePlatform;
  readonly label: string | null;
  readonly handle: string | null;
  readonly url: string;
  readonly position: number;
  readonly tileSize: LoopgateTileSize;
  readonly isActive: boolean;
  readonly clicks: number;
  readonly coverType: LoopgateCoverType;
  readonly hasCover: boolean;
  readonly autoCoverSource: string | null;
  readonly previewFetchedAt: string | null;
  readonly trailerStatus: LoopgateTrailerStatus | null;
  readonly lastClickAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LoopgateProfileCounts {
  readonly total: number;
  readonly published: number;
  readonly unpublished: number;
}

export interface LoopgateLinkCounts {
  readonly total: number;
  readonly active: number;
  readonly withCover: number;
  readonly withTrailer: number;
}

export interface LoopgateClickCounts {
  readonly total: number;
  readonly last24h: number | null;
  readonly last7d: number | null;
}

export interface LoopgateOverview {
  readonly status: ServiceStatus;
  readonly publicUrl: string | null;
  readonly profiles: LoopgateProfileCounts;
  readonly links: LoopgateLinkCounts;
  readonly clicks: LoopgateClickCounts;
  readonly views: number;
  readonly clicksSeries: readonly LoopgateClickBucket[];
  readonly trailersByStatus: Readonly<Partial<Record<LoopgateTrailerStatus, number>>>;
  readonly topPlatforms: readonly LoopgatePlatformUsage[];
  readonly claudeEnabled: boolean | null;
}

export interface LoopgatePlatformUsage {
  readonly platform: LoopgatePlatform;
  readonly links: number;
  readonly clicks: number;
}

export type LoopgateDomainKind = 'public' | 'origin' | 'cookie';

export const LOOPGATE_DOMAIN_KIND_LABELS: Readonly<Record<LoopgateDomainKind, string>> = {
  public: 'Endereço público',
  origin: 'Origem autorizada',
  cookie: 'Domínio de cookie',
};

export type LoopgateDomainState = 'verified' | 'pending' | 'failed' | 'unknown';

export const LOOPGATE_DOMAIN_STATE_LABELS: Readonly<Record<LoopgateDomainState, string>> = {
  verified: 'Verificado',
  pending: 'Verificando',
  failed: 'Falhou',
  unknown: 'Sem verificação',
};

const DOMAIN_STATE_TO_SERVICE_STATE: Readonly<Record<LoopgateDomainState, ServiceState>> = {
  verified: 'online',
  pending: 'checking',
  failed: 'offline',
  unknown: 'unconfigured',
};

export function domainServiceState(state: LoopgateDomainState): ServiceState {
  return DOMAIN_STATE_TO_SERVICE_STATE[state];
}

export interface LoopgateDomain {
  readonly host: string;
  readonly kind: LoopgateDomainKind;
  readonly origin: string | null;
  readonly secure: boolean;
  readonly state: LoopgateDomainState;
  readonly checkedAt: string | null;
  readonly detail: string | null;
  readonly profiles: number | null;
}

export type LoopgateProfileFilter = 'all' | 'published' | 'unpublished';

export const LOOPGATE_PROFILE_FILTERS: readonly {
  readonly value: LoopgateProfileFilter;
  readonly label: string;
}[] = [
  { value: 'all', label: 'Todos os perfis' },
  { value: 'published', label: 'Publicados' },
  { value: 'unpublished', label: 'Não publicados' },
];

export interface LoopgateProfileQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly search: string;
  readonly status: LoopgateProfileFilter;
}

export type LoopgateLinkSort = 'clicks' | 'position' | 'platform' | 'updatedAt' | 'username';

export type LoopgateSortDirection = 'asc' | 'desc';

export interface LoopgateLinkQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly sort: LoopgateLinkSort;
  readonly direction: LoopgateSortDirection;
  readonly platform: LoopgatePlatform | null;
  readonly activeOnly: boolean;
}

export function platformLabel(platform: LoopgatePlatform): string {
  return LOOPGATE_PLATFORM_LABELS[platform] ?? platform;
}

export function linkTitle(link: { label: string | null; handle: string | null; platform: LoopgatePlatform }): string {
  if (link.label !== null && link.label.length > 0) return link.label;
  if (link.handle !== null && link.handle.length > 0) return link.handle;
  return platformLabel(link.platform);
}

export function clickSeriesValues(series: readonly LoopgateClickBucket[]): readonly number[] {
  return series.map((bucket) => bucket.clicks);
}

export type LoopgateAccountState = 'active' | 'suspended' | 'deleted';

export const LOOPGATE_ACCOUNT_STATE_LABELS: Readonly<Record<LoopgateAccountState, string>> = {
  active: 'Ativa',
  suspended: 'Desativada',
  deleted: 'Excluída',
};

export type LoopgateUserFilter = 'all' | LoopgateAccountState;

export const LOOPGATE_USER_FILTERS: readonly {
  readonly value: LoopgateUserFilter;
  readonly label: string;
}[] = [
  { value: 'all', label: 'Todas as contas' },
  { value: 'active', label: 'Ativas' },
  { value: 'suspended', label: 'Desativadas' },
  { value: 'deleted', label: 'Excluídas' },
];

export type LoopgateUserSort = 'createdAt' | 'lastSeenAt' | 'totalSeconds' | 'clicks' | 'views';

export interface LoopgateUserQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly search: string;
  readonly state: LoopgateUserFilter;
  readonly sort: LoopgateUserSort;
  readonly direction: LoopgateSortDirection;
}

export interface LoopgateUserRow {
  readonly id: string;
  readonly email: string;
  readonly name: string | null;
  readonly avatarUrl: string | null;
  readonly username: string | null;
  readonly displayName: string | null;
  readonly role: LoopgateRole;
  readonly state: LoopgateAccountState;
  readonly plan: LoopgatePlanCode | null;
  readonly subscriptionStatus: LoopgateSubscriptionStatus | null;
  readonly createdAt: string;
  readonly lastLoginAt: string | null;
  readonly lastSeenAt: string | null;
  readonly totalSeconds: number;
  readonly linkCount: number;
  readonly clicks: number;
  readonly views: number;
  readonly country: string | null;
  readonly city: string | null;
}

export type LoopgateSocialKind = 'link' | 'icon';

export const LOOPGATE_SOCIAL_KIND_LABELS: Readonly<Record<LoopgateSocialKind, string>> = {
  link: 'Telinha',
  icon: 'Ícone',
};

export interface LoopgateSocial {
  readonly id: string;
  readonly kind: LoopgateSocialKind;
  readonly platform: LoopgatePlatform;
  readonly label: string | null;
  readonly handle: string | null;
  readonly url: string;
  readonly isActive: boolean;
  readonly clicks: number;
  readonly createdAt: string;
}

export interface LoopgateUsageBucket {
  readonly date: string;
  readonly seconds: number;
}

export interface LoopgateUsage {
  readonly totalSeconds: number;
  readonly last7dSeconds: number;
  readonly last30dSeconds: number;
  readonly activeDays: number;
  readonly series: readonly LoopgateUsageBucket[];
}

export interface LoopgateAccessLocation {
  readonly id: string;
  readonly country: string | null;
  readonly region: string | null;
  readonly city: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly firstSeenAt: string;
  readonly lastSeenAt: string;
  readonly hits: number;
}

export interface LoopgateActivityEvent {
  readonly id: string;
  readonly userId: string;
  readonly userName: string | null;
  readonly userEmail: string | null;
  readonly type: string;
  readonly label: string;
  readonly method: string | null;
  readonly path: string | null;
  readonly status: number | null;
  readonly ip: string | null;
  readonly country: string | null;
  readonly city: string | null;
  readonly userAgent: string | null;
  readonly createdAt: string;
}

export type LoopgateReferralStatus = 'VISITED' | 'JOINED' | 'CONVERTED';

export const LOOPGATE_REFERRAL_STATUS_LABELS: Readonly<Record<LoopgateReferralStatus, string>> = {
  VISITED: 'Visitou',
  JOINED: 'Entrou pelo convite',
  CONVERTED: 'Assinou',
};

export interface LoopgateReferralPeer {
  readonly userId: string;
  readonly name: string | null;
  readonly username: string | null;
  readonly avatarUrl: string | null;
  readonly status: LoopgateReferralStatus;
  readonly at: string;
}

export interface LoopgateVisitBucket {
  readonly date: string;
  readonly visits: number;
}

export interface LoopgateUserDetail {
  readonly user: LoopgateUserRow;
  readonly emailVerified: boolean;
  readonly providers: readonly string[];
  readonly suspendedAt: string | null;
  readonly suspendedReason: string | null;
  readonly deletedAt: string | null;
  readonly profileId: string | null;
  readonly publicUrl: string | null;
  readonly headline: string | null;
  readonly bio: string | null;
  readonly isPublished: boolean | null;
  readonly socials: readonly LoopgateSocial[];
  readonly usage: LoopgateUsage;
  readonly locations: readonly LoopgateAccessLocation[];
  readonly invitedBy: LoopgateReferralPeer | null;
  readonly invited: readonly LoopgateReferralPeer[];
  readonly clicksSeries: readonly LoopgateClickBucket[];
  readonly visitsSeries: readonly LoopgateVisitBucket[];
  readonly recentActivity: readonly LoopgateActivityEvent[];
}

export interface LoopgateActivityQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly search: string;
}

export const LOOPGATE_ANALYTICS_RANGES: readonly { readonly value: number; readonly label: string }[] = [
  { value: 7, label: '7 dias' },
  { value: 30, label: '30 dias' },
  { value: 90, label: '90 dias' },
];

export interface LoopgateAnalyticsBucket {
  readonly date: string;
  readonly landingVisits: number;
  readonly profileVisits: number;
  readonly clicks: number;
  readonly signups: number;
  readonly activeSeconds: number;
}

export interface LoopgateAnalyticsTotals {
  readonly landingVisits: number;
  readonly profileVisits: number;
  readonly clicks: number;
  readonly signups: number;
  readonly uniqueVisitors: number;
  readonly activeUsers: number;
  readonly activeSeconds: number;
}

export interface LoopgateTopProfile {
  readonly userId: string;
  readonly profileId: string;
  readonly username: string;
  readonly displayName: string;
  readonly avatarUrl: string | null;
  readonly visits: number;
  readonly clicks: number;
}

export interface LoopgateReferrerUsage {
  readonly host: string;
  readonly visits: number;
}

export interface LoopgateCountryUsage {
  readonly country: string;
  readonly visits: number;
  readonly users: number;
}

export interface LoopgateAnalytics {
  readonly days: number;
  readonly totals: LoopgateAnalyticsTotals;
  readonly series: readonly LoopgateAnalyticsBucket[];
  readonly topProfiles: readonly LoopgateTopProfile[];
  readonly topReferrers: readonly LoopgateReferrerUsage[];
  readonly countries: readonly LoopgateCountryUsage[];
  readonly platforms: readonly LoopgatePlatformUsage[];
}

export interface LoopgateMapSocial {
  readonly platform: LoopgatePlatform;
  readonly handle: string | null;
  readonly url: string;
}

export interface LoopgateMapNode {
  readonly userId: string;
  readonly name: string | null;
  readonly email: string;
  readonly username: string | null;
  readonly avatarUrl: string | null;
  readonly state: LoopgateAccountState;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly country: string | null;
  readonly region: string | null;
  readonly city: string | null;
  readonly createdAt: string;
  readonly lastSeenAt: string | null;
  readonly totalSeconds: number;
  readonly socials: readonly LoopgateMapSocial[];
}

export interface LoopgateMapEdge {
  readonly hostId: string;
  readonly guestId: string;
  readonly status: LoopgateReferralStatus;
  readonly at: string;
}

export interface LoopgateMap {
  readonly nodes: readonly LoopgateMapNode[];
  readonly edges: readonly LoopgateMapEdge[];
  readonly generatedAt: string;
}

export function userTitle(user: {
  name: string | null;
  displayName?: string | null;
  email: string;
}): string {
  if (user.displayName && user.displayName.length > 0) return user.displayName;
  if (user.name !== null && user.name.length > 0) return user.name;
  return user.email;
}
