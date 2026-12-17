import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { PAGE_SIZES, totalPages } from '../../../core/models/pagination';
import { formatNumber } from '../../format/format';
import { HubButton } from '../hub-button/hub-button';
import { HubSelect } from '../hub-select/hub-select';

@Component({
  selector: 'hub-pagination',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HubButton, HubSelect],
  templateUrl: './hub-pagination.html',
  styleUrl: './hub-pagination.scss',
})
export class HubPagination {
  readonly page = input.required<number>();
  readonly pageSize = input.required<number>();
  readonly total = input.required<number>();

  readonly pageChange = output<number>();
  readonly pageSizeChange = output<number>();

  protected readonly sizes = PAGE_SIZES;

  protected readonly pages = computed(() =>
    totalPages({ items: [], page: this.page(), pageSize: this.pageSize(), total: this.total() }),
  );

  protected readonly first = computed(() =>
    this.total() === 0 ? 0 : (this.page() - 1) * this.pageSize() + 1,
  );

  protected readonly last = computed(() => Math.min(this.page() * this.pageSize(), this.total()));

  protected readonly canPrev = computed(() => this.page() > 1);

  protected readonly canNext = computed(() => this.page() < this.pages());

  protected readonly rangeText = computed(() => {
    if (this.total() === 0) return 'Nenhum registro';
    return `${formatNumber(this.first())}-${formatNumber(this.last())} de ${formatNumber(this.total())}`;
  });

  protected readonly pageText = computed(() =>
    this.pages() === 0 ? '' : `${formatNumber(this.page())} / ${formatNumber(this.pages())}`,
  );

  protected goTo(page: number): void {
    const target = Math.min(Math.max(page, 1), Math.max(this.pages(), 1));
    if (target === this.page()) return;
    this.pageChange.emit(target);
  }

  protected changeSize(event: Event): void {
    const element = event.target as HTMLSelectElement | null;
    if (!element) return;
    const size = Number(element.value);
    if (!Number.isFinite(size) || size === this.pageSize()) return;
    this.pageSizeChange.emit(size);
  }
}
