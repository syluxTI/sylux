export interface Page<T> {
  readonly items: readonly T[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

export interface PageQuery {
  readonly page: number;
  readonly pageSize: number;
}

export const DEFAULT_PAGE_SIZE = 25;

export const PAGE_SIZES: readonly number[] = [25, 50, 100] as const;

export function emptyPage<T>(pageSize: number = DEFAULT_PAGE_SIZE): Page<T> {
  return { items: [], page: 1, pageSize, total: 0 };
}

export function totalPages(page: Page<unknown>): number {
  if (page.pageSize <= 0) return 0;
  return Math.ceil(page.total / page.pageSize);
}
