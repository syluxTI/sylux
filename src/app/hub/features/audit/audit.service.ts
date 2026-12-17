import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient, Page } from '../../core';
import {
  AuditEvent,
  AuditEventDetail,
  AuditEventsQuery,
  OutboxEntry,
  OutboxQuery,
} from './audit.model';

type QueryParams = Record<string, string | number | boolean | null | undefined>;

export const AUDIT_EVENTS_PATH = '/audit/events';
export const AUDIT_OUTBOX_PATH = '/audit/outbox';
export const CORRELATED_PAGE_SIZE = 20;

function trimmed(value: string): string | null {
  const text = value.trim();
  return text.length === 0 ? null : text;
}

export function auditEventsParams(query: AuditEventsQuery): QueryParams {
  return {
    page: query.page,
    pageSize: query.pageSize,
    product: query.product,
    eventType: trimmed(query.eventType),
    actor: trimmed(query.actor),
    entityId: trimmed(query.entityId),
    correlationId: trimmed(query.correlationId),
    from: trimmed(query.from),
    to: trimmed(query.to),
    result: query.result,
  };
}

export function outboxParams(query: OutboxQuery): QueryParams {
  return {
    page: query.page,
    pageSize: query.pageSize,
    status: query.status,
  };
}

@Injectable({ providedIn: 'root' })
export class AuditService {
  private readonly api = inject(ApiClient);

  events(query: AuditEventsQuery): Observable<Page<AuditEvent>> {
    return this.api.get<Page<AuditEvent>>(AUDIT_EVENTS_PATH, { params: auditEventsParams(query) });
  }

  event(id: string): Observable<AuditEventDetail> {
    return this.api.get<AuditEventDetail>(`${AUDIT_EVENTS_PATH}/${encodeURIComponent(id)}`);
  }

  correlated(correlationId: string): Observable<Page<AuditEvent>> {
    return this.api.get<Page<AuditEvent>>(AUDIT_EVENTS_PATH, {
      params: { correlationId, page: 1, pageSize: CORRELATED_PAGE_SIZE },
    });
  }

  outbox(query: OutboxQuery): Observable<Page<OutboxEntry>> {
    return this.api.get<Page<OutboxEntry>>(AUDIT_OUTBOX_PATH, { params: outboxParams(query) });
  }
}
