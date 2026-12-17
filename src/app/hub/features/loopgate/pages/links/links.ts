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
import { RouterLink } from '@angular/router';
import { Teardown } from '../../../../../core/teardown';
import { DEFAULT_PAGE_SIZE, killMotion, pulse, reveal, scramble } from '../../../../core';
import {
  HubButton,
  HubCopy,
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
  LOOPGATE_PLATFORMS,
  LOOPGATE_TILE_SIZE_LABELS,
  LOOPGATE_TRAILER_STATUS_LABELS,
  LoopgateLinkQuery,
  LoopgateLinkRow,
  LoopgateLinkSort,
  LoopgatePlatform,
  LoopgateSortDirection,
  LoopgateTileSize,
  LoopgateTrailerStatus,
  linkTitle,
  platformLabel,
} from '../../loopgate.model';
import { LoopgateService } from '../../loopgate.service';

interface SortColumn {
  readonly key: LoopgateLinkSort;
  readonly label: string;
  readonly numeric: boolean;
}

const COLUMNS: readonly SortColumn[] = [
  { key: 'username', label: 'Perfil', numeric: false },
  { key: 'platform', label: 'Plataforma', numeric: false },
  { key: 'position', label: 'Posição', numeric: true },
  { key: 'clicks', label: 'Cliques', numeric: true },
  { key: 'updatedAt', label: 'Atualizado', numeric: false },
];

@Component({
  selector: 'hub-loopgate-links',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HubPage,
    HubToolbar,
    HubState,
    HubTable,
    HubPagination,
    HubCopy,
    HubButton,
    HubSelect,
    HubNumberPipe,
    HubRelativePipe,
  ],
  styleUrl: './links.scss',
  template: `
    <hub-page
      eyebrow="Loopgate"
      title="Links"
      subtitle="Visão agregada das telinhas de todos os perfis, ordenada pelo servidor."
    >
      <ng-container hub-page-actions>
        <button hub-button variant="line" size="sm" (click)="resource.reload()">Recarregar</button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <label class="lk__filter">
            <span class="lk__filterLabel">Plataforma</span>
            <select hubSelect name="plataforma" (change)="onPlatform($event)">
              <option value="" [selected]="platform() === null">Todas</option>
              @for (option of platforms; track option) {
                <option [value]="option" [selected]="option === platform()">
                  {{ label(option) }}
                </option>
              }
            </select>
          </label>

          <label class="lk__filter">
            <span class="lk__filterLabel">Entrega</span>
            <select hubSelect name="entrega" (change)="onActive($event)">
              <option value="all" [selected]="!activeOnly()">Todas as telinhas</option>
              <option value="active" [selected]="activeOnly()">Somente ativas</option>
            </select>
          </label>
        </ng-container>

        <ng-container hub-toolbar-end>
          <span class="lk__count">{{ total() | hubNumber }} links</span>
        </ng-container>
      </hub-toolbar>

      <hub-state
        [state]="resource.state()"
        [error]="resource.error()"
        [empty]="empty()"
        emptyTitle="Nenhum link encontrado"
        emptyDetail="Nenhuma telinha corresponde à plataforma e ao estado de entrega escolhidos."
        label="Links do Loopgate"
        [skeletonRows]="8"
        (retry)="resource.reload()"
      >
        <div #scope>
          <hub-table [sticky]="true">
            <table>
              <caption class="sr">Links agregados do Loopgate.</caption>
              <thead>
                <tr>
                  @for (column of columns; track column.key) {
                    <th
                      scope="col"
                      [class.num]="column.numeric"
                      [attr.aria-sort]="ariaSort(column.key)"
                    >
                      <button type="button" class="lk__sort" (click)="toggleSort(column.key)">
                        {{ column.label }}
                        <span class="lk__arrow" aria-hidden="true">{{ arrow(column.key) }}</span>
                      </button>
                    </th>
                  }
                  <th scope="col">Destino</th>
                  <th scope="col">Tile</th>
                  <th scope="col">Trailer</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                @for (link of items(); track link.id) {
                  <tr data-row>
                    <th scope="row">
                      <a class="lk__slug" [routerLink]="['..', 'perfis', link.profileId]">
                        {{ '@' + link.username }}
                      </a>
                      <span class="lk__name">{{ link.displayName }}</span>
                    </th>
                    <td>
                      <span class="lk__platform">{{ label(link.platform) }}</span>
                      <span class="lk__title">{{ title(link) }}</span>
                    </td>
                    <td class="num">{{ link.position }}</td>
                    <td class="num">{{ link.clicks | hubNumber }}</td>
                    <td>{{ link.updatedAt | hubRelative }}</td>
                    <td class="lk__url" data-url>
                      <span class="mono" data-url-text>{{ link.url }}</span>
                      <span class="lk__copy" (click)="confirmCopy($event, link.url)">
                        <hub-copy [value]="link.url" label="Copiar URL" />
                      </span>
                    </td>
                    <td>{{ tileLabel(link.tileSize) }}</td>
                    <td>{{ trailerLabel(link.trailerStatus) }}</td>
                    <td>{{ link.isActive ? 'Ativa' : 'Inativa' }}</td>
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
export class LoopgateLinks implements OnDestroy {
  private readonly service = inject(LoopgateService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  protected readonly columns = COLUMNS;
  protected readonly platforms = LOOPGATE_PLATFORMS;

  protected readonly page = signal(1);
  protected readonly pageSize = signal(DEFAULT_PAGE_SIZE);
  protected readonly sort = signal<LoopgateLinkSort>('clicks');
  protected readonly direction = signal<LoopgateSortDirection>('desc');
  protected readonly platform = signal<LoopgatePlatform | null>(null);
  protected readonly activeOnly = signal(false);

  private readonly scope = viewChild<ElementRef<HTMLElement>>('scope');

  protected readonly resource = this.service.linksResource(() => this.query());

  protected readonly items = computed(() => this.resource.data()?.items ?? []);
  protected readonly total = computed(() => this.resource.data()?.total ?? 0);
  protected readonly empty = computed(
    () => this.resource.state() === 'ready' && this.items().length === 0,
  );

  constructor() {
    effect(() => {
      this.page();
      this.pageSize();
      this.sort();
      this.direction();
      this.platform();
      this.activeOnly();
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

  protected label(platform: LoopgatePlatform): string {
    return platformLabel(platform);
  }

  protected title(link: LoopgateLinkRow): string {
    return linkTitle(link);
  }

  protected tileLabel(size: LoopgateTileSize): string {
    return LOOPGATE_TILE_SIZE_LABELS[size];
  }

  protected trailerLabel(status: LoopgateTrailerStatus | null): string {
    return status === null ? '—' : LOOPGATE_TRAILER_STATUS_LABELS[status];
  }

  protected ariaSort(key: LoopgateLinkSort): string | null {
    if (this.sort() !== key) return null;
    return this.direction() === 'asc' ? 'ascending' : 'descending';
  }

  protected arrow(key: LoopgateLinkSort): string {
    if (this.sort() !== key) return '';
    return this.direction() === 'asc' ? '↑' : '↓';
  }

  protected toggleSort(key: LoopgateLinkSort): void {
    if (this.sort() === key) {
      this.direction.update((current) => (current === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sort.set(key);
      this.direction.set(key === 'clicks' ? 'desc' : 'asc');
    }
    this.page.set(1);
  }

  protected onPlatform(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    const value = target.value;
    const match = LOOPGATE_PLATFORMS.find((item) => item === value) ?? null;
    this.platform.set(match);
    this.page.set(1);
  }

  protected onActive(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    this.activeOnly.set(target.value === 'active');
    this.page.set(1);
  }

  protected onPageSize(size: number): void {
    this.pageSize.set(size);
    this.page.set(1);
  }

  protected confirmCopy(event: Event, url: string): void {
    const target = event.currentTarget;
    if (!(target instanceof HTMLElement)) return;
    const cell = target.closest<HTMLElement>('[data-url]');
    if (cell === null) return;
    pulse(cell);
    const text = cell.querySelector<HTMLElement>('[data-url-text]');
    if (text !== null) scramble(text, url, { duration: 440 });
  }

  private query(): LoopgateLinkQuery {
    return untracked(() => ({
      page: this.page(),
      pageSize: this.pageSize(),
      sort: this.sort(),
      direction: this.direction(),
      platform: this.platform(),
      activeOnly: this.activeOnly(),
    }));
  }

  private animateRows(): void {
    const scope = this.scope()?.nativeElement;
    if (scope === undefined) return;
    const rows = Array.from(scope.querySelectorAll<HTMLElement>('[data-row]'));
    reveal(rows, { stagger: 0.03, y: 14, duration: 0.5 });
  }
}
