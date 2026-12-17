import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient, ApiResource, Page, apiResource } from '../../core';
import {
  LoopgateDomain,
  LoopgateLinkQuery,
  LoopgateLinkRow,
  LoopgateOverview,
  LoopgateProfileDetail,
  LoopgateProfileQuery,
  LoopgateProfileSummary,
} from './loopgate.model';

const OVERVIEW_PATH = '/loopgate/overview';
const PROFILES_PATH = '/loopgate/profiles';
const LINKS_PATH = '/loopgate/links';
const DOMAINS_PATH = '/loopgate/domains';

@Injectable({ providedIn: 'root' })
export class LoopgateService {
  private readonly api = inject(ApiClient);

  fetchOverview(): Observable<LoopgateOverview> {
    return this.api.get<LoopgateOverview>(OVERVIEW_PATH);
  }

  fetchProfiles(query: LoopgateProfileQuery): Observable<Page<LoopgateProfileSummary>> {
    return this.api.get<Page<LoopgateProfileSummary>>(PROFILES_PATH, {
      params: {
        page: query.page,
        pageSize: query.pageSize,
        q: query.search.trim().length > 0 ? query.search.trim() : null,
        status: query.status === 'all' ? null : query.status,
      },
    });
  }

  fetchProfile(id: string): Observable<LoopgateProfileDetail> {
    return this.api.get<LoopgateProfileDetail>(`${PROFILES_PATH}/${encodeURIComponent(id)}`);
  }

  fetchLinks(query: LoopgateLinkQuery): Observable<Page<LoopgateLinkRow>> {
    return this.api.get<Page<LoopgateLinkRow>>(LINKS_PATH, {
      params: {
        page: query.page,
        pageSize: query.pageSize,
        sort: query.sort,
        direction: query.direction,
        platform: query.platform,
        active: query.activeOnly ? true : null,
      },
    });
  }

  fetchDomains(): Observable<readonly LoopgateDomain[]> {
    return this.api.get<readonly LoopgateDomain[]>(DOMAINS_PATH);
  }

  overviewResource(): ApiResource<LoopgateOverview> {
    return apiResource<LoopgateOverview>(() => this.fetchOverview());
  }

  profilesResource(query: () => LoopgateProfileQuery): ApiResource<Page<LoopgateProfileSummary>> {
    return apiResource<Page<LoopgateProfileSummary>>(() => this.fetchProfiles(query()), {
      auto: false,
    });
  }

  profileResource(id: () => string): ApiResource<LoopgateProfileDetail> {
    return apiResource<LoopgateProfileDetail>(() => this.fetchProfile(id()), { auto: false });
  }

  linksResource(query: () => LoopgateLinkQuery): ApiResource<Page<LoopgateLinkRow>> {
    return apiResource<Page<LoopgateLinkRow>>(() => this.fetchLinks(query()), { auto: false });
  }

  domainsResource(): ApiResource<readonly LoopgateDomain[]> {
    return apiResource<readonly LoopgateDomain[]>(() => this.fetchDomains());
  }
}
