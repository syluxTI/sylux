import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Teardown } from '../../../../core/teardown';
import { prefersReducedMotion } from '../../../core';
import { HubButton, HubEmpty } from '../../../shared';
import {
  DIFF_KIND_SIGNS,
  DiffField,
  DiffMode,
  DiffReport,
  StateSnapshot,
  diffStates,
} from './state-diff';

gsap.registerPlugin(ScrollTrigger);

export const DIFF_SCROLL_THRESHOLD = 28;

const MODE_LABELS: Readonly<Record<DiffMode, string>> = {
  created: 'Criação',
  deleted: 'Remoção',
  updated: 'Alteração',
  unavailable: 'Indisponível',
};

@Component({
  selector: 'hub-audit-diff',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HubButton, HubEmpty],
  styleUrl: './audit-diff.scss',
  host: { class: 'hub-audit-diff' },
  template: `
    <header class="diff__head">
      <span class="diff__mode" [attr.data-mode]="report().mode">{{ modeLabel() }}</span>
      <span class="diff__counts">
        <span class="diff__count" data-kind="added">+{{ report().counts.added }}</span>
        <span class="diff__count" data-kind="removed">-{{ report().counts.removed }}</span>
        <span class="diff__count" data-kind="changed">~{{ report().counts.changed }}</span>
      </span>
      @if (report().counts.unchanged > 0) {
        <button hub-button variant="ghost" size="sm" type="button" (click)="toggleUnchanged()">
          {{ showUnchanged() ? 'Ocultar' : 'Mostrar' }} {{ report().counts.unchanged }} inalterados
        </button>
      }
    </header>

    @if (report().mode === 'unavailable') {
      <hub-empty
        title="Sem estados para comparar"
        detail="O evento não trouxe estado anterior nem estado posterior. Não há diff a exibir."
      />
    } @else {
      @if (report().missingBefore) {
        <p class="diff__note" data-kind="added">
          Criação: não existe estado anterior. Todos os campos abaixo foram introduzidos por este
          evento.
        </p>
      }
      @if (report().missingAfter) {
        <p class="diff__note" data-kind="removed">
          Remoção: não existe estado posterior. Todos os campos abaixo deixaram de existir após este
          evento.
        </p>
      }

      @if (visible().length === 0) {
        <p class="diff__note">
          Os dois estados foram recebidos e nenhum campo difere entre eles.
        </p>
      } @else {
        <ol class="diff__list">
          @for (field of visible(); track field.path) {
            <li class="diff__row" [attr.data-kind]="field.kind">
              <span class="diff__sign" aria-hidden="true">{{ signs[field.kind] }}</span>
              <span class="diff__path">{{ field.path }}</span>
              <span class="diff__values">
                @if (field.before !== null) {
                  <span class="diff__before">{{ field.before }}</span>
                }
                @if (field.before !== null && field.after !== null) {
                  <span class="diff__arrow" aria-hidden="true">→</span>
                }
                @if (field.after !== null) {
                  <span class="diff__after">{{ field.after }}</span>
                }
              </span>
            </li>
          }
        </ol>
      }
    }
  `,
})
export class HubAuditDiff implements OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly td = new Teardown();

  private context: gsap.Context | null = null;

  readonly before = input<StateSnapshot>(null);
  readonly after = input<StateSnapshot>(null);

  protected readonly signs = DIFF_KIND_SIGNS;
  protected readonly showUnchanged = signal(false);

  protected readonly report = computed<DiffReport>(() => diffStates(this.before(), this.after()));

  protected readonly modeLabel = computed(() => MODE_LABELS[this.report().mode]);

  protected readonly visible = computed<readonly DiffField[]>(() => {
    const fields = this.report().fields;
    if (this.showUnchanged()) return fields;
    return fields.filter((field) => field.kind !== 'unchanged');
  });

  constructor() {
    effect(() => {
      const count = this.visible().length;
      if (count === 0) return;
      this.td.raf(() => this.animate(count));
    });
  }

  ngOnDestroy(): void {
    this.context?.revert();
    this.context = null;
    this.td.dispose();
  }

  protected toggleUnchanged(): void {
    this.showUnchanged.update((value) => !value);
  }

  private animate(count: number): void {
    if (prefersReducedMotion()) return;
    const root = this.host.nativeElement;
    const rows = Array.from(root.querySelectorAll<HTMLElement>('.diff__row'));
    if (rows.length === 0) return;

    this.context?.revert();
    this.context = gsap.context(() => {
      if (count <= DIFF_SCROLL_THRESHOLD) {
        gsap.fromTo(
          rows,
          { opacity: 0, x: -10 },
          {
            opacity: 1,
            x: 0,
            duration: 0.32,
            ease: 'power2.out',
            stagger: 0.035,
            clearProps: 'opacity,transform',
          },
        );
        return;
      }

      gsap.set(rows, { opacity: 0, x: -10 });
      ScrollTrigger.batch(rows, {
        start: 'top 97%',
        onEnter: (batch) =>
          gsap.to(batch, {
            opacity: 1,
            x: 0,
            duration: 0.32,
            ease: 'power2.out',
            stagger: 0.035,
            overwrite: true,
            clearProps: 'opacity,transform',
          }),
      });
      ScrollTrigger.refresh();
    }, root);
  }
}
