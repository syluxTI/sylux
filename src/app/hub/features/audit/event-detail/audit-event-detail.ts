import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { gsap } from 'gsap';
import { Teardown } from '../../../../core/teardown';
import {
  Page,
  apiResource,
  killMotion,
  prefersReducedMotion,
  pulse,
  scramble,
} from '../../../core';
import {
  HubButton,
  HubCard,
  HubCopy,
  HubDateTimePipe,
  HubPage,
  HubRelativePipe,
  HubShortIdPipe,
  HubState,
  HubTable,
} from '../../../shared';
import {
  AUDIT_PRODUCT_LABELS,
  AUDIT_RESULT_LABELS,
  AUDIT_RESULT_TONES,
  AuditEvent,
  AuditEventDetail,
} from '../audit.model';
import { AuditService } from '../audit.service';
import { HubAuditDiff } from '../diff/audit-diff';

interface MetadataEntry {
  readonly key: string;
  readonly value: string;
}

function renderMetadata(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  try {
    return JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    return String(value);
  }
}

@Component({
  selector: 'hub-audit-event-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HubPage,
    HubCard,
    HubState,
    HubTable,
    HubButton,
    HubCopy,
    HubAuditDiff,
    HubDateTimePipe,
    HubRelativePipe,
    HubShortIdPipe,
  ],
  styleUrl: './audit-event-detail.scss',
  template: `
    <hub-page eyebrow="Auditoria · Evento" [title]="heading()" [subtitle]="subheading()">
      <ng-container hub-page-actions>
        <a hub-button variant="ghost" size="sm" routerLink=".." queryParamsHandling="preserve">
          Voltar aos eventos
        </a>
        <button hub-button variant="line" size="sm" type="button" (click)="event.reload()">
          Recarregar
        </button>
      </ng-container>

      <hub-state
        [state]="event.state()"
        [error]="event.error()"
        label="evento de auditoria"
        [skeletonRows]="6"
        (retry)="event.reload()"
      >
        @if (detail(); as item) {
          <div class="detail">
            <hub-card title="Identificação" subtitle="Registro imutável persistido no PostgreSQL">
              <dl class="ident" (click)="onCopyPulse($event)">
                <div class="ident__row">
                  <dt>UUID do evento</dt>
                  <dd>
                    <span class="ident__mono" data-scramble>{{ item.id }}</span>
                    <hub-copy [value]="item.id" label="Copiar UUID" />
                  </dd>
                </div>
                <div class="ident__row">
                  <dt>Correlation ID</dt>
                  <dd>
                    <span class="ident__mono" data-scramble>{{ item.correlationId }}</span>
                    <hub-copy [value]="item.correlationId" label="Copiar correlation ID" />
                  </dd>
                </div>
                <div class="ident__row">
                  <dt>Produto de origem</dt>
                  <dd>{{ productLabels[item.product] }}</dd>
                </div>
                <div class="ident__row">
                  <dt>Tipo de evento</dt>
                  <dd><span class="ident__mono">{{ item.eventType }}</span></dd>
                </div>
                <div class="ident__row">
                  <dt>Entidade</dt>
                  <dd>
                    <span>{{ item.entityType }}</span>
                    <span class="ident__mono" data-scramble>{{ item.entityId }}</span>
                    <hub-copy [value]="item.entityId" label="Copiar entidade" />
                  </dd>
                </div>
                <div class="ident__row">
                  <dt>Responsável</dt>
                  <dd>{{ item.actor }}</dd>
                </div>
                <div class="ident__row">
                  <dt>Resultado</dt>
                  <dd>
                    <span class="ident__result" [attr.data-tone]="resultTones[item.result]">
                      {{ resultLabels[item.result] }}
                    </span>
                  </dd>
                </div>
                <div class="ident__row">
                  <dt>Ocorrido em</dt>
                  <dd>
                    <span class="ident__mono">{{ item.occurredAt | hubDateTime: true }}</span>
                    <span class="ident__rel">{{ item.occurredAt | hubRelative }}</span>
                  </dd>
                </div>
              </dl>
            </hub-card>

            <hub-card
              title="Estado anterior e posterior"
              subtitle="Comparação campo a campo, inclusive em objetos aninhados"
            >
              <hub-audit-diff [before]="item.before" [after]="item.after" />
            </hub-card>

            <hub-card title="Metadados" subtitle="Contexto registrado junto ao evento">
              @if (metadata().length === 0) {
                <p class="detail__note">
                  O evento foi registrado sem metadados. Nada a exibir aqui.
                </p>
              } @else {
                <dl class="meta">
                  @for (entry of metadata(); track entry.key) {
                    <div class="meta__row">
                      <dt>{{ entry.key }}</dt>
                      <dd>{{ entry.value }}</dd>
                    </div>
                  }
                </dl>
              }
            </hub-card>

            <hub-card
              title="Eventos correlacionados"
              subtitle="Mesma operação, identificada pelo correlation ID"
            >
              <hub-state
                [state]="correlated.state()"
                [error]="correlated.error()"
                [empty]="correlatedEmpty()"
                emptyTitle="Nenhum outro evento nesta correlação"
                emptyDetail="Este é o único evento registrado com este correlation ID."
                [skeletonRows]="3"
                label="eventos correlacionados"
                (retry)="correlated.reload()"
              >
                <hub-table [dense]="true">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Produto</th>
                        <th scope="col">Tipo</th>
                        <th scope="col">Responsável</th>
                        <th scope="col">Resultado</th>
                        <th scope="col">Horário</th>
                        <th scope="col">Evento</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (related of correlatedItems(); track related.id) {
                        <tr>
                          <td>{{ productLabels[related.product] }}</td>
                          <td>
                            <a
                              class="detail__link"
                              [routerLink]="['..', related.id]"
                              queryParamsHandling="preserve"
                              >{{ related.eventType }}</a
                            >
                          </td>
                          <td>{{ related.actor }}</td>
                          <td>
                            <span class="ident__result" [attr.data-tone]="resultTones[related.result]">
                              {{ resultLabels[related.result] }}
                            </span>
                          </td>
                          <td>
                            <span class="ident__mono">{{ related.occurredAt | hubDateTime: true }}</span>
                          </td>
                          <td><span class="ident__mono">{{ related.id | hubShortId }}</span></td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </hub-table>
              </hub-state>
            </hub-card>
          </div>
        }
      </hub-state>
    </hub-page>
  `,
})
export class AuditEventDetailScreen implements OnDestroy {
  private readonly audit = inject(AuditService);
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly td = new Teardown();

  private readonly params = toSignal(this.route.paramMap, { requireSync: true });

  private context: gsap.Context | null = null;
  private scrambled = '';

  protected readonly productLabels = AUDIT_PRODUCT_LABELS;
  protected readonly resultLabels = AUDIT_RESULT_LABELS;
  protected readonly resultTones = AUDIT_RESULT_TONES;

  protected readonly eventId = computed(() => this.params().get('id') ?? '');

  protected readonly event = apiResource<AuditEventDetail>(() => this.audit.event(this.eventId()), {
    auto: false,
  });

  protected readonly detail = computed<AuditEventDetail | null>(() => this.event.data());

  private readonly correlationId = computed(() => this.detail()?.correlationId ?? '');

  protected readonly correlated = apiResource<Page<AuditEvent>>(
    () => this.audit.correlated(this.correlationId()),
    { auto: false },
  );

  protected readonly correlatedItems = computed<readonly AuditEvent[]>(() => {
    const items = this.correlated.data()?.items ?? [];
    const current = this.eventId();
    return items.filter((item) => item.id !== current);
  });

  protected readonly correlatedEmpty = computed(
    () => this.correlated.state() === 'ready' && this.correlatedItems().length === 0,
  );

  protected readonly heading = computed(() => this.detail()?.eventType ?? 'Evento de auditoria');

  protected readonly subheading = computed(() => {
    const item = this.detail();
    if (item === null) return 'Carregando o registro solicitado.';
    return `${AUDIT_PRODUCT_LABELS[item.product]} · ${item.entityType}`;
  });

  protected readonly metadata = computed<readonly MetadataEntry[]>(() => {
    const item = this.detail();
    if (item === null) return [];
    return Object.entries(item.metadata).map(([key, value]) => ({
      key,
      value: renderMetadata(value),
    }));
  });

  constructor() {
    effect(() => {
      if (this.eventId() === '') return;
      this.event.reload();
    });

    effect(() => {
      if (this.correlationId() === '') return;
      this.correlated.reload();
    });

    effect(() => {
      const item = this.detail();
      if (item === null) return;
      if (this.scrambled === item.id) return;
      this.scrambled = item.id;
      this.td.raf(() => {
        this.revealCards();
        this.scrambleIdentifiers();
      });
    });
  }

  ngOnDestroy(): void {
    this.context?.revert();
    this.context = null;
    killMotion(this.host.nativeElement);
    this.td.dispose();
  }

  protected onCopyPulse(event: Event): void {
    if (prefersReducedMotion()) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const row = target.closest('.ident__row');
    if (row === null) return;
    pulse(row);
  }

  private revealCards(): void {
    if (prefersReducedMotion()) return;
    this.context?.revert();
    this.context = gsap.context(() => {
      gsap.from('hub-card', {
        opacity: 0,
        y: 16,
        duration: 0.5,
        ease: 'power3.out',
        stagger: 0.08,
      });
    }, this.host.nativeElement);
  }

  private scrambleIdentifiers(): void {
    if (prefersReducedMotion()) return;
    const targets = Array.from(
      this.host.nativeElement.querySelectorAll<HTMLElement>('[data-scramble]'),
    );
    for (const target of targets) {
      const text = target.textContent ?? '';
      if (text.trim() === '') continue;
      scramble(target, text);
    }
  }
}
