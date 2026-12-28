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
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, map } from 'rxjs/operators';
import { Teardown } from '../../../../../core/teardown';
import { DEFAULT_PAGE_SIZE, killMotion, reveal } from '../../../../core';
import {
  HubButton,
  HubInput,
  HubNumberPipe,
  HubPage,
  HubPagination,
  HubState,
  HubToolbar,
} from '../../../../shared';
import { LoopgateActivityTable } from '../../components/activity-table';
import { LoopgateActivityQuery } from '../../loopgate.model';
import { LoopgateService } from '../../loopgate.service';

const SEARCH_DEBOUNCE_MS = 320;

@Component({
  selector: 'hub-loopgate-atividade',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HubPage,
    HubToolbar,
    HubState,
    HubPagination,
    HubButton,
    HubInput,
    HubNumberPipe,
    LoopgateActivityTable,
  ],
  styleUrl: './atividade.scss',
  template: `
    <hub-page
      eyebrow="Loopgate"
      title="Atividade"
      subtitle="Registro das ações feitas no aplicativo por todas as contas, da mais recente para a mais antiga."
    >
      <ng-container hub-page-actions>
        <button hub-button variant="line" size="sm" (click)="resource.reload()">Recarregar</button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <label class="lg-field lg-field--grow">
            <span class="lg-label">Busca</span>
            <input
              hubInput
              type="search"
              name="busca"
              placeholder="usuário, e-mail, ação ou caminho"
              autocomplete="off"
              [value]="search()"
              (input)="onSearch($event)"
            />
          </label>
        </ng-container>
        <ng-container hub-toolbar-end>
          <span class="lg-count">{{ total() | hubNumber }} eventos</span>
        </ng-container>
      </hub-toolbar>

      <hub-state
        [state]="resource.state()"
        [error]="resource.error()"
        [empty]="empty()"
        emptyTitle="Nenhum evento encontrado"
        emptyDetail="Os eventos aparecem aqui conforme as contas usam o aplicativo."
        label="Atividade do Loopgate"
        [skeletonRows]="10"
        (retry)="resource.reload()"
      >
        <div #scope>
          <lg-activity-table [events]="items()" [showUser]="true" [sticky]="true" />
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
export class LoopgateAtividade implements OnDestroy {
  private readonly service = inject(LoopgateService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();
  private readonly searchInput = new Subject<string>();

  protected readonly search = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = signal(DEFAULT_PAGE_SIZE);

  private readonly scope = viewChild<ElementRef<HTMLElement>>('scope');

  protected readonly resource = this.service.activityResource(() => this.query());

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

  protected onPageSize(size: number): void {
    this.pageSize.set(size);
    this.page.set(1);
  }

  private query(): LoopgateActivityQuery {
    return untracked(() => ({
      page: this.page(),
      pageSize: this.pageSize(),
      search: this.search(),
    }));
  }

  private animateRows(): void {
    const scope = this.scope()?.nativeElement;
    if (scope === undefined) return;
    const rows = Array.from(scope.querySelectorAll<HTMLElement>('[data-row]'));
    reveal(rows, { stagger: 0.02, y: 10, duration: 0.4 });
  }
}
