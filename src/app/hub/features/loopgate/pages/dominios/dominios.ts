import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { Teardown } from '../../../../../core/teardown';
import { killMotion, reveal, scramble } from '../../../../core';
import {
  HubButton,
  HubCard,
  HubCopy,
  HubNumberPipe,
  HubPage,
  HubRelativePipe,
  HubState,
  HubStatusPill,
  HubToolbar,
} from '../../../../shared';
import {
  LOOPGATE_DOMAIN_KIND_LABELS,
  LOOPGATE_DOMAIN_STATE_LABELS,
  LoopgateDomain,
  LoopgateDomainKind,
  LoopgateDomainState,
  domainServiceState,
} from '../../loopgate.model';
import { LoopgateService } from '../../loopgate.service';

@Component({
  selector: 'hub-loopgate-dominios',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HubPage,
    HubToolbar,
    HubState,
    HubCard,
    HubCopy,
    HubStatusPill,
    HubButton,
    HubNumberPipe,
    HubRelativePipe,
  ],
  styleUrl: './dominios.scss',
  template: `
    <hub-page
      eyebrow="Loopgate"
      title="Domínios"
      subtitle="Endereços em que os perfis são servidos e o estado de verificação de cada um."
    >
      <ng-container hub-page-actions>
        <button hub-button variant="line" size="sm" (click)="resource.reload()">Reverificar</button>
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <span class="dm__count">{{ domains().length | hubNumber }} domínios</span>
        </ng-container>
        <ng-container hub-toolbar-end>
          @if (resource.loadedAt(); as moment) {
            <span class="dm__stamp">Leitura {{ moment | hubRelative }}</span>
          }
        </ng-container>
      </hub-toolbar>

      <hub-state
        [state]="resource.state()"
        [error]="resource.error()"
        [empty]="empty()"
        emptyTitle="Nenhum domínio declarado"
        emptyDetail="A API do Loopgate não declarou endereço público, origem autorizada nem domínio de cookie."
        label="Domínios do Loopgate"
        [skeletonRows]="3"
        (retry)="resource.reload()"
      >
        <div class="dm" #scope>
          @for (domain of domains(); track domain.host + domain.kind) {
            <hub-card data-card [title]="kindLabel(domain.kind)" [subtitle]="stateLabel(domain.state)">
              <ng-container hub-card-actions>
                <hub-status-pill
                  [state]="pillState(domain.state)"
                  [label]="stateLabel(domain.state)"
                  [detail]="domain.detail ?? ''"
                />
              </ng-container>

              <p class="dm__host" data-host>{{ domain.host }}</p>
              <hub-copy [value]="domain.host" label="Copiar domínio" />

              <dl class="dm__facts">
                <div>
                  <dt>Transporte</dt>
                  <dd>{{ domain.secure ? 'HTTPS' : 'HTTP' }}</dd>
                </div>
                @if (domain.origin; as origin) {
                  <div>
                    <dt>Origem</dt>
                    <dd class="mono dm__break">{{ origin }}</dd>
                  </div>
                }
                @if (domain.profiles !== null) {
                  <div>
                    <dt>Perfis servidos</dt>
                    <dd class="mono">{{ domain.profiles | hubNumber }}</dd>
                  </div>
                }
                <div>
                  <dt>Última verificação</dt>
                  <dd>{{ domain.checkedAt | hubRelative }}</dd>
                </div>
              </dl>

              @if (domain.detail; as detail) {
                <p class="dm__detail">{{ detail }}</p>
              }
            </hub-card>
          }
        </div>
      </hub-state>
    </hub-page>
  `,
})
export class LoopgateDominios implements OnDestroy {
  private readonly service = inject(LoopgateService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  protected readonly resource = this.service.domainsResource();

  private readonly scope = viewChild<ElementRef<HTMLElement>>('scope');

  protected readonly domains = computed<readonly LoopgateDomain[]>(
    () => this.resource.data() ?? [],
  );

  protected readonly empty = computed(
    () => this.resource.state() === 'ready' && this.domains().length === 0,
  );

  constructor() {
    effect(() => {
      if (this.resource.state() !== 'ready') return;
      const list = this.domains();
      if (list.length === 0) return;
      this.teardown.raf(() => this.animate(list));
    });
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
    killMotion(this.host.nativeElement);
  }

  protected kindLabel(kind: LoopgateDomainKind): string {
    return LOOPGATE_DOMAIN_KIND_LABELS[kind];
  }

  protected stateLabel(state: LoopgateDomainState): string {
    return LOOPGATE_DOMAIN_STATE_LABELS[state];
  }

  protected pillState(state: LoopgateDomainState): ReturnType<typeof domainServiceState> {
    return domainServiceState(state);
  }

  private animate(list: readonly LoopgateDomain[]): void {
    const scope = this.scope()?.nativeElement;
    if (scope === undefined) return;

    const cards = Array.from(scope.querySelectorAll<HTMLElement>('[data-card]'));
    reveal(cards, { stagger: 0.07, y: 20 });

    const hosts = Array.from(scope.querySelectorAll<HTMLElement>('[data-host]'));
    hosts.forEach((element, index) => {
      const domain = list[index];
      if (domain === undefined) return;
      scramble(element, domain.host, { duration: 680 });
    });
  }
}
