import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  viewChildren,
} from '@angular/core';
import { gsap } from 'gsap';
import { Teardown } from '../../../../core/teardown';
import { SERVICE_STATE_LABELS, prefersReducedMotion } from '../../../core';
import { HubStatusPill, formatLatency } from '../../../shared';
import { IntegrationCheck, checkTone } from '../integrations.model';

interface CheckRow {
  readonly key: string;
  readonly name: string;
  readonly state: IntegrationCheck['state'];
  readonly stateLabel: string;
  readonly detail: string | null;
  readonly latency: string | null;
  readonly tone: string;
}

@Component({
  selector: 'hub-integration-checks',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HubStatusPill],
  styleUrl: './integration-checks.scss',
  template: `
    @if (rows().length === 0) {
      <p class="void">{{ emptyLabel() }}</p>
    } @else {
      <ul class="checks">
        @for (row of rows(); track row.key) {
          <li class="check" [attr.data-tone]="row.tone" #checkRow>
            <span class="mark" aria-hidden="true"></span>
            <span class="body">
              <span class="name">{{ row.name }}</span>
              @if (row.detail !== null) {
                <span class="detail">{{ row.detail }}</span>
              }
            </span>
            <span class="meta">
              @if (row.latency !== null) {
                <span class="latency">{{ row.latency }}</span>
              }
              <hub-status-pill [state]="row.state" [label]="row.stateLabel" />
            </span>
          </li>
        }
      </ul>
    }
  `,
})
export class IntegrationChecks implements OnDestroy {
  readonly checks = input.required<readonly IntegrationCheck[]>();
  readonly emptyLabel = input('Nenhuma verificação reportada pela API.');
  readonly animateRows = input(true);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();
  private readonly rowRefs = viewChildren<ElementRef<HTMLElement>>('checkRow');
  private tracked: HTMLElement[] = [];

  protected readonly rows = computed<readonly CheckRow[]>(() =>
    this.checks().map((check, index) => ({
      key: `${index}:${check.name}`,
      name: check.name,
      state: check.state,
      stateLabel: SERVICE_STATE_LABELS[check.state],
      detail: check.detail,
      latency: check.latencyMs === null ? null : formatLatency(check.latencyMs),
      tone: checkTone(check.state),
    })),
  );

  constructor() {
    effect(() => {
      const elements = this.rowRefs().map((ref) => ref.nativeElement);
      if (elements.length === 0) return;
      this.tracked = elements;
      if (!this.animateRows() || prefersReducedMotion()) {
        gsap.set(elements, { clearProps: 'opacity,transform' });
        return;
      }
      this.teardown.raf(() => {
        if (this.teardown.destroyed) return;
        gsap.fromTo(
          elements,
          { opacity: 0, x: -10 },
          {
            opacity: 1,
            x: 0,
            duration: 0.42,
            stagger: 0.045,
            ease: 'power3.out',
            overwrite: 'auto',
            clearProps: 'transform',
          },
        );
      });
    });
  }

  ngOnDestroy(): void {
    if (this.tracked.length > 0) gsap.killTweensOf(this.tracked);
    gsap.killTweensOf(this.host.nativeElement);
    this.tracked = [];
    this.teardown.dispose();
  }
}
