import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
} from '@angular/core';
import {
  HubButton,
  HubMetric,
  HubPage,
  HubState,
  HubStatusPill,
  HubToolbar,
} from '../../../shared';
import { killMotion, reveal } from '../../../core';
import { ServiceState } from '../../../core/models/service-status';
import { Teardown } from '../../../../core/teardown';
import {
  BACKEND_IS_THE_ONLY_AUTHORITY,
  NOTHING_SECRET_IS_RENDERED,
  POSTURE_VERDICT_LABELS,
  PostureItem,
  PostureVerdict,
  posturePoints,
  postureSummary,
} from '../security.model';
import { SecurityService } from '../security.service';

const VERDICT_STATES: Readonly<Record<PostureVerdict, ServiceState>> = {
  applied: 'online',
  degraded: 'degraded',
  notApplied: 'offline',
  unknown: 'unconfigured',
};

@Component({
  selector: 'hub-security-posture',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [HubPage, HubToolbar, HubState, HubStatusPill, HubMetric, HubButton],
  styleUrl: './security-posture.scss',
  template: `
    <hub-page
      eyebrow="Segurança"
      title="Políticas aplicadas"
      subtitle="Verificação do que o backend declara estar efetivamente em vigor. Campo não informado nunca é apresentado como conforme."
    >
      <ng-container hub-page-actions>
        <button hub-button variant="ghost" size="sm" type="button" (click)="reload()">
          Recarregar
        </button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <span class="posture__tally">
            {{ items().length }} item(ns) verificado(s) · {{ summary().unknown }} sem resposta do
            backend
          </span>
        </ng-container>
        <ng-container hub-toolbar-end>
          <span class="posture__note">{{ secrecyNotice }}</span>
        </ng-container>
      </hub-toolbar>

      <hub-state
        label="Políticas de segurança"
        [state]="resource.state()"
        [error]="resource.error()"
        [empty]="isEmpty()"
        emptyTitle="Nenhuma política informada"
        emptyDetail="O backend respondeu sem nenhum campo de postura de segurança."
        [skeletonRows]="9"
        (retry)="reload()"
      >
        <div class="posture__metrics">
          <hub-metric label="Aplicados" [value]="summary().applied" />
          <hub-metric label="Com ressalva" [value]="summary().degraded" />
          <hub-metric label="Não aplicados" [value]="summary().notApplied" />
          <hub-metric
            label="Não informados"
            [value]="summary().unknown"
            hint="O backend não respondeu sobre estes itens"
          />
        </div>

        <ul class="posture__list">
          @for (item of items(); track item.key) {
            <li class="posture__item" [attr.data-verdict]="item.verdict">
              <div class="posture__itemHead">
                <span class="posture__itemLabel">{{ item.label }}</span>
                <hub-status-pill
                  [state]="verdictStates[item.verdict]"
                  [label]="verdictLabels[item.verdict]"
                />
              </div>
              <p class="posture__itemValue">{{ item.value }}</p>
              <p class="posture__itemHint">{{ item.hint }}</p>
            </li>
          }
        </ul>
      </hub-state>

      <p class="posture__authority">{{ authorityNotice }}</p>
    </hub-page>
  `,
})
export class SecurityPostureView implements OnDestroy {
  private readonly service = inject(SecurityService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  protected readonly verdictStates = VERDICT_STATES;
  protected readonly verdictLabels = POSTURE_VERDICT_LABELS;
  protected readonly authorityNotice = BACKEND_IS_THE_ONLY_AUTHORITY;
  protected readonly secrecyNotice = NOTHING_SECRET_IS_RENDERED;

  protected readonly resource = this.service.postureResource();

  protected readonly items = computed<readonly PostureItem[]>(() =>
    posturePoints(this.resource.data()),
  );

  protected readonly summary = computed(() => postureSummary(this.items()));
  protected readonly isEmpty = computed(() => this.items().length === 0);

  constructor() {
    effect(() => {
      const items = this.items();
      if (items.length === 0) return;
      this.teardown.raf(() => {
        reveal(Array.from(this.host.nativeElement.querySelectorAll('.posture__item')), {
          y: 12,
          stagger: 0.055,
        });
      });
    });

    this.teardown.onDispose(() => killMotion(this.host.nativeElement));
  }

  protected reload(): void {
    this.resource.reload();
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
  }
}
