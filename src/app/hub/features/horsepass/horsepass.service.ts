import { Injectable, Signal, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient, ApiResource, Page, apiResource } from '../../core';
import {
  HorsepassAccreditation,
  HorsepassEventDetail,
  HorsepassEventListItem,
  HorsepassEventsQuery,
  HorsepassOverview,
  HorsepassTransactionsPage,
  HorsepassTransactionsQuery,
} from './horsepass.model';

export const HORSEPASS_OVERVIEW_PATH = '/horsepass/overview';
export const HORSEPASS_EVENTS_PATH = '/horsepass/events';
export const HORSEPASS_ACCREDITATION_PATH = '/horsepass/accreditation';
export const HORSEPASS_TRANSACTIONS_PATH = '/horsepass/transactions';

@Injectable({ providedIn: 'root' })
export class HorsepassService {
  private readonly api = inject(ApiClient);

  overview(): Observable<HorsepassOverview> {
    return this.api.get<HorsepassOverview>(HORSEPASS_OVERVIEW_PATH);
  }

  events(query: HorsepassEventsQuery): Observable<Page<HorsepassEventListItem>> {
    return this.api.get<Page<HorsepassEventListItem>>(HORSEPASS_EVENTS_PATH, {
      params: {
        page: query.page,
        pageSize: query.pageSize,
        search: query.search.trim(),
        status: query.status,
      },
    });
  }

  event(id: string): Observable<HorsepassEventDetail> {
    return this.api.get<HorsepassEventDetail>(`${HORSEPASS_EVENTS_PATH}/${encodeURIComponent(id)}`);
  }

  accreditation(): Observable<HorsepassAccreditation> {
    return this.api.get<HorsepassAccreditation>(HORSEPASS_ACCREDITATION_PATH);
  }

  transactions(query: HorsepassTransactionsQuery): Observable<HorsepassTransactionsPage> {
    return this.api.get<HorsepassTransactionsPage>(HORSEPASS_TRANSACTIONS_PATH, {
      params: {
        page: query.page,
        pageSize: query.pageSize,
        search: query.search.trim(),
        period: query.period,
        reconciliation: query.reconciliation,
        method: query.method,
      },
    });
  }

  overviewResource(): ApiResource<HorsepassOverview> {
    return apiResource<HorsepassOverview>(() => this.overview());
  }

  accreditationResource(): ApiResource<HorsepassAccreditation> {
    return apiResource<HorsepassAccreditation>(() => this.accreditation());
  }

  eventsResource(query: Signal<HorsepassEventsQuery>): ApiResource<Page<HorsepassEventListItem>> {
    return apiResource<Page<HorsepassEventListItem>>(() => this.events(query()), { auto: false });
  }

  eventResource(id: Signal<string>): ApiResource<HorsepassEventDetail> {
    return apiResource<HorsepassEventDetail>(() => this.event(id()), { auto: false });
  }

  transactionsResource(
    query: Signal<HorsepassTransactionsQuery>,
  ): ApiResource<HorsepassTransactionsPage> {
    return apiResource<HorsepassTransactionsPage>(() => this.transactions(query()), {
      auto: false,
    });
  }
}
