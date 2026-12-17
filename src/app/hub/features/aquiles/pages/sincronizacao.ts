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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { Teardown } from '../../../../core/teardown';
import {
  ApiError,
  NotificationStore,
  killMotion,
  prefersReducedMotion,
  pulse,
  reveal,
  scramble,
} from '../../../core';
import {
  HubButton,
  HubCard,
  HubDateTimePipe,
  HubMetric,
  HubPage,
  HubRelativePipe,
  HubState,
  HubTable,
  HubToolbar,
  formatDuration,
} from '../../../shared';
import {
  AQUILES_RUN_LABELS,
  AquilesQueue,
  AquilesSyncRun,
  AquilesSyncState,
  queuePending,
  queueStalled,
  syncInProgress,
} from '../aquiles.model';
import { AquilesService } from '../aquiles.service';

type RunOutcome =
  | { readonly ok: true; readonly run: AquilesSyncRun }
  | { readonly ok: false; readonly error: unknown };

@Component({
  selector: 'hub-aquiles-sincronizacao',
  imports: [
    HubPage,
    HubToolbar,
    HubState,
    HubCard,
    HubTable,
    HubMetric,
    HubButton,
    HubDateTimePipe,
    HubRelativePipe,
  ],
  template: `
    <hub-page
      eyebrow="AquilesCRM"
      title="Sincronização"
      subtitle="Recebimentos de webhook, entregas de saída e filas de processamento do CRM."
    >
      <ng-container hub-page-actions>
        @if (confirming()) {
          <span class="sync__confirm">Disparar uma sincronização agora?</span>
          <button
            hub-button
            variant="ghost"
            size="sm"
            type="button"
            [disabled]="running()"
            (click)="cancel()"
          >
            Cancelar
          </button>
          <button
            hub-button
            variant="danger"
            size="sm"
            type="button"
            [loading]="running()"
            (click)="confirm()"
          >
            Confirmar
          </button>
        } @else {
          <button hub-button variant="line" size="sm" type="button" (click)="res.reload()">
            Atualizar
          </button>
          <button
            hub-button
            variant="solid"
            size="sm"
            type="button"
            [disabled]="!canRun()"
            (click)="ask()"
          >
            Sincronizar agora
          </button>
        }
      </ng-container>

      <hub-toolbar>
        <ng-container hub-toolbar-start>
          <span class="sync__state" #runState [attr.data-run]="runCode()">{{ runLabel() }}</span>
          <span class="sync__sep">·</span>
          <span class="sync__when">
            @if (state()?.ultimaExecucaoEm; as em) {
              última execução {{ em | hubRelative }}
            } @else {
              nenhuma execução registrada
            }
          </span>
          @if (stalledQueues()) {
            <span class="sync__warn">fila travada</span>
          }
        </ng-container>
        <ng-container hub-toolbar-end>
          <span class="sync__corr" #corr></span>
        </ng-container>
      </hub-toolbar>

      <hub-state
        [state]="res.state()"
        [error]="res.error()"
        [empty]="empty()"
        emptyTitle="Sem estado de sincronização"
        emptyDetail="A API não devolveu filas, recebimentos nem entregas para o AquilesCRM."
        label="sincronização do AquilesCRM"
        [skeletonRows]="5"
        (retry)="res.reload()"
      >
        @if (state(); as s) {
          <div class="sync" #panels>
            <div class="sync__metrics">
              <hub-metric
                label="Pendentes na fila"
                [value]="pending()"
                hint="Jobs aguardando processamento"
              />
              <hub-metric label="Entradas 24 h" [value]="s.entrada.total24h" hint="Recebimentos" />
              <hub-metric label="Erros de entrada" [value]="s.entrada.erros24h" />
              <hub-metric label="Entregas pendentes" [value]="s.saida.pendentes" />
              <hub-metric label="Entregas falhadas" [value]="s.saida.falhas" />
              <hub-metric
                label="Última duração"
                [value]="durationText()"
                hint="Tempo da execução anterior"
              />
            </div>

            <div class="sync__grid">
              <hub-card title="Entrada" subtitle="Webhooks recebidos pelo CRM">
                <dl class="sync__facts">
                  <div class="sync__fact">
                    <dt>Último recebimento</dt>
                    <dd>
                      @if (s.entrada.ultimoRecebimentoEm; as em) {
                        <span class="sync__mono">{{ em | hubDateTime }}</span>
                      } @else {
                        —
                      }
                    </dd>
                  </div>
                  <div class="sync__fact">
                    <dt>Aguardando processamento</dt>
                    <dd class="sync__mono">{{ s.entrada.aguardandoProcessamento }}</dd>
                  </div>
                  <div class="sync__fact">
                    <dt>Erros nas últimas 24 h</dt>
                    <dd class="sync__mono">{{ s.entrada.erros24h }}</dd>
                  </div>
                </dl>
              </hub-card>

              <hub-card title="Saída" subtitle="Entregas para os webhooks configurados">
                <dl class="sync__facts">
                  <div class="sync__fact">
                    <dt>Entregues 24 h</dt>
                    <dd class="sync__mono">{{ s.saida.entregues24h }}</dd>
                  </div>
                  <div class="sync__fact">
                    <dt>Próxima tentativa</dt>
                    <dd>
                      @if (s.saida.proximaTentativaEm; as em) {
                        <span class="sync__mono">{{ em | hubDateTime }}</span>
                      } @else {
                        —
                      }
                    </dd>
                  </div>
                  <div class="sync__fact">
                    <dt>Falhas consecutivas</dt>
                    <dd class="sync__mono">{{ s.saida.falhasConsecutivas }}</dd>
                  </div>
                  <div class="sync__fact">
                    <dt>Desativado automaticamente</dt>
                    <dd>
                      @if (s.saida.desativadoAutomaticamenteEm; as em) {
                        <span class="sync__mono sync__mono--hot">{{ em | hubDateTime }}</span>
                      } @else {
                        —
                      }
                    </dd>
                  </div>
                </dl>
              </hub-card>
            </div>

            <hub-card title="Filas" subtitle="Processamento assíncrono do CRM">
              @if (s.filas.length === 0) {
                <p class="sync__none">A API não devolveu filas para este produto.</p>
              } @else {
                <hub-table [dense]="true">
                  <table>
                    <caption class="sync__caption">
                      Filas de processamento
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Fila</th>
                        <th scope="col" class="sync__num">Pendentes</th>
                        <th scope="col" class="sync__num">Ativas</th>
                        <th scope="col" class="sync__num">Falhas recentes</th>
                        <th scope="col" class="sync__num">Mais antiga parada</th>
                        <th scope="col">Situação</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (queue of s.filas; track queue.nome) {
                        <tr>
                          <th scope="row" class="sync__mono">{{ queue.nome }}</th>
                          <td class="sync__num sync__mono">{{ queue.pendentes }}</td>
                          <td class="sync__num sync__mono">{{ queue.ativas }}</td>
                          <td class="sync__num sync__mono">{{ queue.falhasRecentes }}</td>
                          <td class="sync__num sync__mono">{{ stalledFor(queue) }}</td>
                          <td>{{ queue.travada ? 'Travada' : 'Normal' }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </hub-table>
              }
            </hub-card>

            <hub-card title="Erros recentes" subtitle="O que a sincronização registrou de falha">
              @if (s.erros.length === 0) {
                <p class="sync__none">Nenhum erro registrado na janela consultada.</p>
              } @else {
                <ul class="sync__errors">
                  @for (error of s.erros; track error.id) {
                    <li class="sync__error">
                      <span class="sync__error-context sync__mono">{{ error.contexto }}</span>
                      <span class="sync__error-message">{{ error.mensagem }}</span>
                      <time class="sync__error-time sync__mono" [attr.datetime]="error.criadoEm">
                        {{ error.criadoEm | hubRelative }}
                      </time>
                    </li>
                  }
                </ul>
              }
            </hub-card>
          </div>
        }
      </hub-state>
    </hub-page>
  `,
  styleUrl: './sincronizacao.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AquilesSincronizacao implements OnDestroy {
  private readonly service = inject(AquilesService);
  private readonly notifications = inject(NotificationStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  private readonly panels = viewChild<ElementRef<HTMLElement>>('panels');
  private readonly runState = viewChild<ElementRef<HTMLElement>>('runState');
  private readonly corr = viewChild<ElementRef<HTMLElement>>('corr');

  private readonly trigger = new Subject<void>();

  readonly res = this.service.syncResource();

  readonly confirming = signal(false);
  readonly running = signal(false);

  readonly state = computed<AquilesSyncState | null>(() => this.res.data());

  readonly empty = computed(() => {
    const value = this.res.data();
    if (value === null) return true;
    return (
      value.filas.length === 0 &&
      value.erros.length === 0 &&
      value.ultimaExecucaoEm === null &&
      value.entrada.total24h === 0 &&
      value.saida.pendentes === 0
    );
  });

  readonly runCode = computed(() => this.state()?.estado ?? 'OCIOSO');
  readonly runLabel = computed(() => AQUILES_RUN_LABELS[this.runCode()]);
  readonly inProgress = computed(() => syncInProgress(this.state()));
  readonly pending = computed(() => queuePending(this.state()?.filas ?? []));
  readonly stalledQueues = computed(() => queueStalled(this.state()?.filas ?? []));
  readonly canRun = computed(() => this.res.state() === 'ready' && !this.inProgress());

  readonly durationText = computed<string | null>(() => {
    const ms = this.state()?.ultimaDuracaoMs ?? null;
    return ms === null ? null : formatDuration(ms);
  });

  constructor() {
    this.trigger
      .pipe(
        switchMap(() => this.runOnce()),
        takeUntilDestroyed(),
      )
      .subscribe((outcome) => {
        this.running.set(false);
        this.confirming.set(false);
        if (outcome.ok) {
          this.notifications.push({
            tone: 'success',
            title: 'Sincronização solicitada',
            detail: `Estado: ${AQUILES_RUN_LABELS[outcome.run.estado]}`,
          });
          this.res.reload();
          return;
        }
        if (outcome.error instanceof ApiError) {
          this.notifications.fromError(outcome.error);
          return;
        }
        this.notifications.push({
          tone: 'danger',
          title: 'Não foi possível disparar a sincronização',
        });
      });

    effect(() => {
      const value = this.res.data();
      if (value === null) return;
      const progress = syncInProgress(value);
      const correlation = value.correlationId;
      this.teardown.raf(() => this.play(progress, correlation));
    });
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
    this.trigger.complete();
    killMotion(this.host.nativeElement);
  }

  stalledFor(queue: AquilesQueue): string {
    const seconds = queue.maisAntigaParadaSegundos;
    return seconds === null ? '—' : formatDuration(seconds * 1000);
  }

  ask(): void {
    if (!this.canRun()) return;
    this.confirming.set(true);
  }

  cancel(): void {
    if (this.running()) return;
    this.confirming.set(false);
  }

  confirm(): void {
    if (this.running()) return;
    this.running.set(true);
    this.trigger.next();
  }

  private runOnce(): Observable<RunOutcome> {
    return this.service.runSync().pipe(
      map((run): RunOutcome => ({ ok: true, run })),
      catchError((error: unknown) => of<RunOutcome>({ ok: false, error })),
    );
  }

  private play(progress: boolean, correlation: string | null): void {
    const reduced = prefersReducedMotion();

    const corr = this.corr();
    if (corr !== undefined) {
      const text = correlation ?? '';
      if (reduced || text === '') corr.nativeElement.textContent = text;
      else scramble(corr.nativeElement, text, { duration: 680 });
    }

    if (reduced) return;

    const panels = this.panels();
    if (panels !== undefined) {
      reveal(Array.from(panels.nativeElement.children), { y: 12, stagger: 0.06 });
    }

    const badge = this.runState();
    if (badge !== undefined && progress) {
      pulse(badge.nativeElement);
      this.teardown.timeout(() => {
        const element = this.runState();
        if (element !== undefined && this.inProgress()) pulse(element.nativeElement);
      }, 1200);
    }
  }
}
