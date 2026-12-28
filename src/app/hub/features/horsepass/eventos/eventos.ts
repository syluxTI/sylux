import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged, map } from 'rxjs/operators';
import { DEFAULT_PAGE_SIZE, killMotion } from '../../../core';
import {
  HubButton,
  HubDateTimePipe,
  HubField,
  HubInput,
  HubPage,
  HubPagination,
  HubSelect,
  HubState,
  HubTable,
  HubToolbar,
} from '../../../shared';
import { Teardown } from '../../../../core/teardown';
import { HorsepassService } from '../horsepass.service';
import {
  HORSEPASS_EVENT_STATUS_LABELS,
  HorsepassEventStatus,
  HorsepassEventsQuery,
} from '../horsepass.model';
import { enterScreen, revealRows } from '../motion/horsepass-motion';

const SEARCH_DEBOUNCE_MS = 350;

@Component({
  selector: 'hub-horsepass-eventos',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HubPage,
    HubToolbar,
    HubState,
    HubTable,
    HubPagination,
    HubField,
    HubInput,
    HubSelect,
    HubButton,
    HubDateTimePipe,
  ],
  templateUrl: './eventos.html',
  styleUrl: './eventos.scss',
})
export class HorsepassEventos implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly service = inject(HorsepassService);
  private readonly teardown = new Teardown();

  protected readonly statusOptions: readonly HorsepassEventStatus[] = [
    'ACTIVE',
    'DRAFT',
    'ARCHIVED',
  ];

  protected readonly statusLabels = HORSEPASS_EVENT_STATUS_LABELS;

  protected readonly searchInput = signal('');

  private readonly query = signal<HorsepassEventsQuery>({
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
    search: '',
    status: null,
  });

  protected readonly current = this.query.asReadonly();

  protected readonly res = this.service.eventsResource(this.query);

  protected readonly page = computed(() => this.res.data());

  protected readonly vazio = computed(() => (this.page()?.items.length ?? 0) === 0);

  constructor() {
    toObservable(this.searchInput)
      .pipe(
        map((value) => value.trim()),
        debounceTime(SEARCH_DEBOUNCE_MS),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((search) => {
        this.query.update((current) => ({ ...current, search, page: 1 }));
      });

    effect(() => {
      this.query();
      this.res.reload();
    });

    effect(() => {
      if (this.res.state() !== 'ready') return;
      this.teardown.raf(() => revealRows(this.host.nativeElement, this.teardown));
    });
  }

  ngAfterViewInit(): void {
    enterScreen(this.host.nativeElement, this.teardown);
  }

  ngOnDestroy(): void {
    killMotion(this.host.nativeElement);
    this.teardown.dispose();
  }

  protected onStatus(value: string): void {
    const status = this.statusOptions.find((option) => option === value) ?? null;
    this.query.update((current) => ({ ...current, status, page: 1 }));
  }

  protected onPage(page: number): void {
    this.query.update((current) => ({ ...current, page }));
  }

  protected onPageSize(pageSize: number): void {
    this.query.update((current) => ({ ...current, pageSize, page: 1 }));
  }

  protected clear(): void {
    this.searchInput.set('');
    this.query.update((current) => ({ ...current, status: null, page: 1 }));
  }
}
