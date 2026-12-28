import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged, skip } from 'rxjs/operators';
import { Teardown } from '../../../../core/teardown';
import { DEFAULT_PAGE_SIZE, countTo, killMotion, prefersReducedMotion, reveal } from '../../../core';
import {
  HubButton,
  HubCopy,
  HubDateTimePipe,
  HubField,
  HubInput,
  HubPage,
  HubPagination,
  HubSelect,
  HubShortIdPipe,
  HubState,
  HubTable,
  HubToggle,
  HubToolbar,
} from '../../../shared';
import {
  AQUILES_ACCOUNT_ORDERING_LABELS,
  AQUILES_UFS,
  AquilesAccount,
  AquilesAccountOrdering,
  AquilesAccountQuery,
  AquilesSortDirection,
} from '../aquiles.model';
import { AquilesService } from '../aquiles.service';

const ORDERINGS: readonly AquilesAccountOrdering[] = ['nome', 'atualizadoEm', 'criadoEm'] as const;

@Component({
  selector: 'hub-aquiles-contas',
  imports: [
    HubPage,
    HubToolbar,
    HubState,
    HubTable,
    HubPagination,
    HubField,
    HubInput,
    HubSelect,
    HubToggle,
    HubButton,
    HubCopy,
    HubDateTimePipe,
    HubShortIdPipe,
  ],
  template: `
    <hub-page
      eyebrow="AquilesCRM"
      title="Contas"
      subtitle="Empresas do CRM, com responsável, segmento e quantidade de contatos vinculados."
    >
      <ng-container hub-page-actions>
        <button hub-button variant="line" size="sm" type="button" (click)="res.reload()">
          Atualizar
        </button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <hub-field label="Buscar" hint="Nome, CNPJ, site ou e-mail" for="aquiles-contas-busca">
            <input
              hubInput
              id="aquiles-contas-busca"
              type="search"
              autocomplete="off"
              placeholder="Buscar empresa"
              [value]="rawTerm()"
              (input)="onSearch($event)"
            />
          </hub-field>

          <hub-field label="UF" for="aquiles-contas-uf">
            <select hubSelect id="aquiles-contas-uf" [value]="uf() ?? ''" (change)="onUf($event)">
              <option value="">Todas</option>
              @for (sigla of ufs; track sigla) {
                <option [value]="sigla">{{ sigla }}</option>
              }
            </select>
          </hub-field>

          <hub-field label="Ordenar por" for="aquiles-contas-ordem">
            <select
              hubSelect
              id="aquiles-contas-ordem"
              [value]="ordering()"
              (change)="onOrdering($event)"
            >
              @for (option of orderings; track option) {
                <option [value]="option">{{ orderingLabel(option) }}</option>
              }
            </select>
          </hub-field>
        </ng-container>

        <ng-container hub-toolbar-end>
          <hub-toggle label="Sem responsável" [(checked)]="unassigned" />
          <span class="contas__count" #counter aria-live="polite"></span>
        </ng-container>
      </hub-toolbar>

      <hub-state
        [state]="res.state()"
        [error]="res.error()"
        [empty]="empty()"
        emptyTitle="Nenhuma conta encontrada"
        emptyDetail="Nenhuma empresa do AquilesCRM corresponde aos filtros atuais."
        label="contas do AquilesCRM"
        [skeletonRows]="8"
        (retry)="res.reload()"
      >
        <div class="contas">
          <hub-table [sticky]="true">
            <table>
              <caption class="contas__caption">
                Empresas cadastradas no AquilesCRM
              </caption>
              <thead>
                <tr>
                  <th scope="col">Empresa</th>
                  <th scope="col">CNPJ</th>
                  <th scope="col">Segmento</th>
                  <th scope="col">Local</th>
                  <th scope="col">Responsável</th>
                  <th scope="col" class="contas__num">Contatos</th>
                  <th scope="col">Atualizada</th>
                  <th scope="col">Identificador</th>
                </tr>
              </thead>
              <tbody #rows>
                @for (account of items(); track account.id) {
                  <tr>
                    <th scope="row">
                      <span class="contas__name">{{ account.nome }}</span>
                      @if (account.site; as site) {
                        <span class="contas__site">{{ site }}</span>
                      }
                    </th>
                    <td class="contas__mono">{{ account.cnpjFormatado ?? account.cnpj ?? '—' }}</td>
                    <td>{{ account.segmento ?? '—' }}</td>
                    <td>{{ place(account) }}</td>
                    <td>
                      @if (account.responsavel; as owner) {
                        <span class="contas__owner">{{ owner.nome }}</span>
                        @if (owner.rotuloPapel; as role) {
                          <span class="contas__role">{{ role }}</span>
                        }
                      } @else {
                        <span class="contas__unassigned">Sem responsável</span>
                      }
                    </td>
                    <td class="contas__num contas__mono">{{ account.quantidadeContatos }}</td>
                    <td class="contas__mono">{{ account.atualizadoEm | hubDateTime }}</td>
                    <td>
                      <hub-copy [value]="account.id" [label]="account.id | hubShortId" />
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
            (pageChange)="onPage($event)"
            (pageSizeChange)="onPageSize($event)"
          />
        </div>
      </hub-state>
    </hub-page>
  `,
  styleUrl: './contas.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AquilesContas implements OnDestroy {
  private readonly service = inject(AquilesService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  private readonly rows = viewChild<ElementRef<HTMLElement>>('rows');
  private readonly counter = viewChild<ElementRef<HTMLElement>>('counter');

  readonly ufs = AQUILES_UFS;
  readonly orderings = ORDERINGS;

  readonly rawTerm = signal('');
  readonly term = signal<string | null>(null);
  readonly uf = signal<string | null>(null);
  readonly ordering = signal<AquilesAccountOrdering>('nome');
  readonly direction = signal<AquilesSortDirection>('asc');
  readonly unassigned = signal(false);
  readonly page = signal(1);
  readonly pageSize = signal(DEFAULT_PAGE_SIZE);

  readonly query = computed<AquilesAccountQuery>(() => ({
    page: this.page(),
    pageSize: this.pageSize(),
    busca: this.term(),
    uf: this.uf(),
    etiqueta: null,
    semResponsavel: this.unassigned() ? true : null,
    ordenarPor: this.ordering(),
    ordem: this.direction(),
  }));

  readonly res = this.service.accountsResource(() => this.query());

  readonly items = computed<readonly AquilesAccount[]>(() => this.res.data()?.items ?? []);
  readonly total = computed(() => this.res.data()?.total ?? 0);
  readonly empty = computed(() => this.res.data() !== null && this.items().length === 0);

  constructor() {
    toObservable(this.rawTerm)
      .pipe(debounceTime(320), distinctUntilChanged(), skip(1), takeUntilDestroyed())
      .subscribe((value) => {
        const trimmed = value.trim();
        this.term.set(trimmed === '' ? null : trimmed);
        this.page.set(1);
        this.res.reload();
      });

    toObservable(this.unassigned)
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => {
        this.page.set(1);
        this.res.reload();
      });

    effect(() => {
      const data = this.res.data();
      if (data === null) return;
      const total = data.total;
      this.teardown.raf(() => this.play(total));
    });
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
    killMotion(this.host.nativeElement);
  }

  orderingLabel(option: AquilesAccountOrdering): string {
    return AQUILES_ACCOUNT_ORDERING_LABELS[option];
  }

  place(account: AquilesAccount): string {
    const city = account.cidade;
    const uf = account.uf;
    if (city !== null && uf !== null) return `${city} · ${uf}`;
    return city ?? uf ?? '—';
  }

  onSearch(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.rawTerm.set(input.value);
  }

  onUf(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.uf.set(select.value === '' ? null : select.value);
    this.page.set(1);
    this.res.reload();
  }

  onOrdering(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const value = select.value as AquilesAccountOrdering;
    this.ordering.set(value);
    this.direction.set(value === 'nome' ? 'asc' : 'desc');
    this.page.set(1);
    this.res.reload();
  }

  onPage(page: number): void {
    this.page.set(page);
    this.res.reload();
  }

  onPageSize(size: number): void {
    this.pageSize.set(size);
    this.page.set(1);
    this.res.reload();
  }

  private play(total: number): void {
    const reduced = prefersReducedMotion();

    const counter = this.counter();
    if (counter !== undefined) {
      if (reduced || total === 0) {
        counter.nativeElement.textContent = `${total} contas`;
      } else {
        countTo(counter.nativeElement, total, { duration: 700, suffix: ' contas' });
      }
    }

    if (reduced) return;

    const body = this.rows();
    if (body !== undefined) {
      reveal(Array.from(body.nativeElement.children), { y: 8, stagger: 0.03, duration: 0.45 });
    }
  }
}
