export {
  API_BASE_URL_GLOBAL_KEY,
  API_BASE_URL_STORAGE_KEY,
  API_VERSION_PREFIX,
  ApiConfigService,
  normalizeBaseUrl,
} from './config/api-config.service';

export {
  ApiClient,
  DEFAULT_TIMEOUT_MS,
  MAX_RETRIES,
  toApiError,
} from './http/api-client.service';
export type { ApiParamValue, ApiRequestOptions } from './http/api-client.service';

export { API_ERROR_TITLES, ApiError } from './http/api-error';
export type { ApiErrorDetail, ApiErrorKind } from './http/api-error';

export { CORRELATION_HEADER, correlationInterceptor, newCorrelationId } from './http/correlation';

export { LOAD_STATES, isSettled } from './http/load-state';
export type { LoadState } from './http/load-state';

export { apiResource } from './http/resource';
export type { ApiResource } from './http/resource';

export { DEFAULT_PAGE_SIZE, PAGE_SIZES, emptyPage, totalPages } from './models/pagination';
export type { Page, PageQuery } from './models/pagination';

export { SERVICE_STATE_LABELS, UNCONFIGURED_STATUS } from './models/service-status';
export type { ServiceState, ServiceStatus } from './models/service-status';

export { AUTH_STATE_LABELS, WILDCARD_PERMISSION } from './auth/admin-session.model';
export type {
  AdminSession,
  AuthState,
  MfaChallenge,
  MfaEnrollment,
} from './auth/admin-session.model';
export { AuthService } from './auth/auth.service';
export { HUB_LOGIN_PATH, hubAuthGuard } from './auth/hub-auth.guard';
export { hubPermission } from './auth/hub-permission.guard';

export { NOTIFICATION_DEFAULT_TIMEOUT_MS, NotificationStore } from './notifications/notification.store';
export type { Notification, NotificationTone } from './notifications/notification.store';

export { HubErrorHandler } from './errors/hub-error-handler';

export {
  STATUS_POLL_INTERVAL_MS,
  STATUS_TIMEOUT_MS,
  PlatformStatusService,
} from './status/platform-status.service';

export { provideHub } from './hub.providers';

export {
  countTo,
  killMotion,
  prefersReducedMotion,
  pulse,
  reveal,
  scramble,
} from './motion/motion';
export { createAmbientScene } from './motion/ambient-scene';
export type { AmbientScene } from './motion/ambient-scene';
