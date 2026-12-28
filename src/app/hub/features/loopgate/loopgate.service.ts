import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient, ApiResource, Page, apiResource } from '../../core';
import {
  LoopgateActivityEvent,
  LoopgateActivityQuery,
  LoopgateAnalytics,
  LoopgateDomain,
  LoopgateLinkQuery,
  LoopgateLinkRow,
  LoopgateMap,
  LoopgateOverview,
  LoopgateProfileDetail,
  LoopgateProfileQuery,
  LoopgateProfileSummary,
  LoopgateSocialKind,
  LoopgateUserDetail,
  LoopgateUserQuery,
  LoopgateUserRow,
} from './loopgate.model';

const USERS_PATH = '/loopgate/users';
const ACTIVITY_PATH = '/loopgate/activity';
const ANALYTICS_PATH = '/loopgate/analytics';
const MAP_PATH = '/loopgate/map';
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

  fetchUsers(query: LoopgateUserQuery): Observable<Page<LoopgateUserRow>> {
    return this.api.get<Page<LoopgateUserRow>>(USERS_PATH, {
      params: {
        page: query.page,
        pageSize: query.pageSize,
        q: query.search.trim().length > 0 ? query.search.trim() : null,
        state: query.state === 'all' ? null : query.state,
        sort: query.sort,
        direction: query.direction,
      },
    });
  }

  fetchUser(id: string): Observable<LoopgateUserDetail> {
    return this.api.get<LoopgateUserDetail>(`${USERS_PATH}/${encodeURIComponent(id)}`);
  }

  fetchUserActivity(
    id: string,
    query: LoopgateActivityQuery,
  ): Observable<Page<LoopgateActivityEvent>> {
    return this.api.get<Page<LoopgateActivityEvent>>(
      `${USERS_PATH}/${encodeURIComponent(id)}/activity`,
      { params: { page: query.page, pageSize: query.pageSize } },
    );
  }

  fetchActivity(query: LoopgateActivityQuery): Observable<Page<LoopgateActivityEvent>> {
    return this.api.get<Page<LoopgateActivityEvent>>(ACTIVITY_PATH, {
      params: {
        page: query.page,
        pageSize: query.pageSize,
        q: query.search.trim().length > 0 ? query.search.trim() : null,
      },
    });
  }

  suspendUser(id: string, reason: string): Observable<LoopgateUserDetail> {
    return this.api.post<LoopgateUserDetail>(`${USERS_PATH}/${encodeURIComponent(id)}/suspend`, {
      reason,
    });
  }

  reactivateUser(id: string): Observable<LoopgateUserDetail> {
    return this.api.post<LoopgateUserDetail>(
      `${USERS_PATH}/${encodeURIComponent(id)}/reactivate`,
      {},
    );
  }

  removeSocial(userId: string, kind: LoopgateSocialKind, socialId: string): Observable<void> {
    return this.api.del<void>(
      `${USERS_PATH}/${encodeURIComponent(userId)}/socials/${kind}/${encodeURIComponent(socialId)}`,
    );
  }

  fetchAnalytics(days: number): Observable<LoopgateAnalytics> {
    return this.api.get<LoopgateAnalytics>(ANALYTICS_PATH, { params: { days } });
  }

  fetchMap(): Observable<LoopgateMap> {
    return this.api.get<LoopgateMap>(MAP_PATH);
  }

  usersResource(query: () => LoopgateUserQuery): ApiResource<Page<LoopgateUserRow>> {
    return apiResource<Page<LoopgateUserRow>>(() => this.fetchUsers(query()), { auto: false });
  }

  userResource(id: () => string): ApiResource<LoopgateUserDetail> {
    return apiResource<LoopgateUserDetail>(() => this.fetchUser(id()), { auto: false });
  }

  activityResource(query: () => LoopgateActivityQuery): ApiResource<Page<LoopgateActivityEvent>> {
    return apiResource<Page<LoopgateActivityEvent>>(() => this.fetchActivity(query()), {
      auto: false,
    });
  }

  analyticsResource(days: () => number): ApiResource<LoopgateAnalytics> {
    return apiResource<LoopgateAnalytics>(() => this.fetchAnalytics(days()), { auto: false });
  }

  mapResource(): ApiResource<LoopgateMap> {
    return apiResource<LoopgateMap>(() => this.fetchMap());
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
