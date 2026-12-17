import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient, ApiResource, Page, apiResource } from '../../core';
import {
  AquilesAccount,
  AquilesAccountQuery,
  AquilesOverview,
  AquilesPipeline,
  AquilesSyncRun,
  AquilesSyncState,
} from './aquiles.model';

export const AQUILES_OVERVIEW_PATH = '/aquiles/overview';
export const AQUILES_ACCOUNTS_PATH = '/aquiles/accounts';
export const AQUILES_PIPELINES_PATH = '/aquiles/pipelines';
export const AQUILES_SYNC_PATH = '/aquiles/sync';

type QueryParams = Record<string, string | number | boolean | null | undefined>;

function accountParams(query: AquilesAccountQuery): QueryParams {
  return {
    page: query.page,
    pageSize: query.pageSize,
    busca: query.busca,
    uf: query.uf,
    etiqueta: query.etiqueta,
    semResponsavel: query.semResponsavel,
    ordenarPor: query.ordenarPor,
    ordem: query.ordem,
  };
}

@Injectable({ providedIn: 'root' })
export class AquilesService {
  private readonly api = inject(ApiClient);

  overview(): Observable<AquilesOverview> {
    return this.api.get<AquilesOverview>(AQUILES_OVERVIEW_PATH);
  }

  accounts(query: AquilesAccountQuery): Observable<Page<AquilesAccount>> {
    return this.api.get<Page<AquilesAccount>>(AQUILES_ACCOUNTS_PATH, {
      params: accountParams(query),
    });
  }

  pipelines(): Observable<readonly AquilesPipeline[]> {
    return this.api.get<readonly AquilesPipeline[]>(AQUILES_PIPELINES_PATH);
  }

  sync(): Observable<AquilesSyncState> {
    return this.api.get<AquilesSyncState>(AQUILES_SYNC_PATH);
  }

  runSync(): Observable<AquilesSyncRun> {
    return this.api.post<AquilesSyncRun>(AQUILES_SYNC_PATH);
  }

  overviewResource(): ApiResource<AquilesOverview> {
    return apiResource<AquilesOverview>(() => this.overview());
  }

  accountsResource(query: () => AquilesAccountQuery): ApiResource<Page<AquilesAccount>> {
    return apiResource<Page<AquilesAccount>>(() => this.accounts(query()));
  }

  pipelinesResource(): ApiResource<readonly AquilesPipeline[]> {
    return apiResource<readonly AquilesPipeline[]>(() => this.pipelines());
  }

  syncResource(): ApiResource<AquilesSyncState> {
    return apiResource<AquilesSyncState>(() => this.sync());
  }
}
