import { Injectable, inject } from '@angular/core';
import { ApiClient, ApiResource, Page, apiResource } from '../../core';
import {
  DashboardAuditEvent,
  DashboardOverview,
  ProductKey,
  ProductSummary,
  RECENT_AUDIT_PAGE_SIZE,
} from './dashboard.model';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly api = inject(ApiClient);

  createOverview(): ApiResource<DashboardOverview> {
    return apiResource<DashboardOverview>(() =>
      this.api.get<DashboardOverview>('/dashboard/overview'),
    );
  }

  createProductSummary(product: ProductKey): ApiResource<ProductSummary> {
    return apiResource<ProductSummary>(() =>
      this.api.get<ProductSummary>(`/products/${product}/summary`),
    );
  }

  createRecentAudit(
    pageSize: number = RECENT_AUDIT_PAGE_SIZE,
  ): ApiResource<Page<DashboardAuditEvent>> {
    return apiResource<Page<DashboardAuditEvent>>(() =>
      this.api.get<Page<DashboardAuditEvent>>('/audit/events', {
        params: { page: 1, pageSize },
      }),
    );
  }
}
