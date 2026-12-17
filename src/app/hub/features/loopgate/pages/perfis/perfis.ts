import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, map } from 'rxjs/operators';
import { Teardown } from '../../../../../core/teardown';
import { DEFAULT_PAGE_SIZE, killMotion, reveal, scramble } from '../../../../core';
import {
  HubButton,
  HubInput,
  HubNumberPipe,
  HubPage,
  HubPagination,
  HubRelativePipe,
  HubSelect,
  HubState,
  HubTable,
  HubToolbar,
} from '../../../../shared';
import {
  LOOPGATE_PROFILE_FILTERS,
  LOOPGATE_THEME_LABELS,
  LoopgateProfileFilter,
  LoopgateProfileQuery,
  LoopgateTheme,
} from '../../loopgate.model';
import { LoopgateService } from '../../loopgate.service';

const SEARCH_DEBOUNCE_MS = 320;

@Component({
  selector: 'hub-loopgate-perfis',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HubPage,
    HubToolbar,
    HubState,
    HubTable,
    HubPagination,
    HubButton,
    HubInput,
    HubSelect,
    HubNumberPipe,
    HubRelativePipe,
  ],
  styleUrl: './perfis.scss',
  template: `
    <hub-page
      eyebrow="Loopgate"
      title="Perfis"
      subtitle="Endereços públicos cadastrados, com contagem de telinhas e cliques."
    >
      <ng-container hub-page-actions>
        <button hub-button variant="line" size="sm" (click)="resource.reload()">Recarregar</button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <label class="perfis__search">
            <span class="perfis__searchLabel">Busca</span>
            <input
              hubInput
              type="search"
              name="busca"
              placeholder="username, nome ou chamada"
              autocomplete="off"
              [value]="search()"
              (input)="onSearch($event)"
            />
          </label>

          <label class="perfis__filter">
            <span class="perfis__searchLabel">Estado</span>
            <select hubSelect name="estado" (change)="onStatus($event)">
              @for (option of filters; track option.value) {
                <option [value]="option.value" [selected]="option.value === status()">
                  {{ option.label }}
                </option>
              }
            </select>
          </label>
        </ng-container>

        <ng-container hub-toolbar-end>
          <span class="perfis__count">{{ total() | hubNumber }} perfis</span>
        </ng-container>
      </hub-toolbar>

      <hub-state
        [state]="resource.state()"
        [error]="resource.error()"
        [empty]="empty()"
        emptyTitle="Nenhum perfil encontrado"
        emptyDetail="Ajuste a busca ou o filtro de estado para encontrar um endereço."
        label="Perfis do Loopgate"
        [skeletonRows]="8"
        (retry)="resource.reload()"
      >
        <div #scope>
          <hub-table [sticky]="true">
            <table>
              <caption class="perfis__caption">
                Perfis do Loopgate, ordenados pela API.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Endereço</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Tema</th>
                  <th scope="col" class="num">Links</th>
                  <th scope="col" class="num">Cliques</th>
                  <th scope="col" class="num">Visualizações</th>
                  <th scope="col">Atualizado</th>
                  <th scope="col"><span class="sr">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                @for (profile of items(); track profile.id) {
                  <tr data-row>
                    <th scope="row">
                      <a class="perfis__slug" [routerLink]="['..', 'perfis', profile.id]" data-slug>
                        {{ '@' + profile.username }}
                      </a>
                      <span class="perfis__name">{{ profile.displayName }}</span>
                    </th>
                    <td>
                      <span class="perfis__badge" [attr.data-on]="profile.isPublished ? '' : null">
                        {{ profile.isPublished ? 'Publicado' : 'Não publicado' }}
                      </span>
                    </td>
                    <td>{{ themeLabel(profile.theme) }}</td>
                    <td class="num">{{ profile.activeLinkCount | hubNumber }}/{{ profile.linkCount | hubNumber }}</td>
                    <td class="num">{{ profile.clicks | hubNumber }}</td>
                    <td class="num">{{ profile.views | hubNumber }}</td>
                    <td>{{ profile.updatedAt | hubRelative }}</td>
                    <td class="actions">
                      <a hub-button variant="ghost" size="sm" [routerLink]="['..', 'perfis', profile.id]">
                        Detalhe
                      </a>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </hub-table>

          <hub-pagination
            [page]="page()"
            [pageSize]="pageSize()"
            [total]="total()"
            (pageChange)="page.set($event)"
            (pageSizeChange)="onPageSize($event)"
          />
        </div>
      </hub-state>
    </hub-page>
  `,
})
export class LoopgatePerfis implements OnDestroy {
  private readonly service = inject(LoopgateService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();
  private readonly searchInput = new Subject<string>();

  protected readonly filters = LOOPGATE_PROFILE_FILTERS;

  protected readonly search = signal('');
  protected readonly status = signal<LoopgateProfileFilter>('all');
  protected readonly page = signal(1);
  protected readonly pageSize = signal(DEFAULT_PAGE_SIZE);

  private readonly scope = viewChild<ElementRef<HTMLElement>>('scope');

  protected readonly resource = this.service.profilesResource(() => this.query());

  protected readonly items = computed(() => this.resource.data()?.items ?? []);
  protected readonly total = computed(() => this.resource.data()?.total ?? 0);
  protected readonly empty = computed(
    () => this.resource.state() === 'ready' && this.items().length === 0,
  );

  constructor() {
    this.searchInput
      .pipe(
        map((value) => value.trim()),
        debounceTime(SEARCH_DEBOUNCE_MS),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((value) => {
        this.search.set(value);
        this.page.set(1);
      });

    effect(() => {
      this.search();
      this.status();
      this.page();
      this.pageSize();
      this.resource.reload();
    });

    effect(() => {
      if (this.resource.state() !== 'ready') return;
      this.items();
      this.teardown.raf(() => this.animateRows());
    });
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
    killMotion(this.host.nativeElement);
  }

  protected onSearch(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    this.searchInput.next(target.value);
  }

  protected onStatus(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    const value = target.value;
    if (value !== 'all' && value !== 'published' && value !== 'unpublished') return;
    this.status.set(value);
    this.page.set(1);
  }

  protected onPageSize(size: number): void {
    this.pageSize.set(size);
    this.page.set(1);
  }

  protected themeLabel(theme: LoopgateTheme): string {
    return LOOPGATE_THEME_LABELS[theme] ?? theme;
  }

  private query(): LoopgateProfileQuery {
    return untracked(() => ({
      page: this.page(),
      pageSize: this.pageSize(),
      search: this.search(),
      status: this.status(),
    }));
  }

  private animateRows(): void {
    const scope = this.scope()?.nativeElement;
    if (scope === undefined) return;

    const rows = Array.from(scope.querySelectorAll<HTMLElement>('[data-row]'));
    reveal(rows, { stagger: 0.035, y: 14, duration: 0.5 });

    for (const row of rows) {
      const slug = row.querySelector<HTMLElement>('[data-slug]');
      if (slug === null) continue;
      const text = slug.textContent;
      if (text === null) continue;
      scramble(slug, text.trim(), { duration: 520 });
    }
  }
}
