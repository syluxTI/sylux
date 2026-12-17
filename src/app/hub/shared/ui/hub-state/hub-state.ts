import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiError, API_ERROR_TITLES } from '../../../core/http/api-error';
import { LoadState } from '../../../core/http/load-state';
import { HubButton } from '../hub-button/hub-button';
import { HubEmpty } from '../hub-empty/hub-empty';
import { HubSkeleton } from '../hub-skeleton/hub-skeleton';

type HubStatePhase = 'idle' | 'loading' | 'error' | 'unconfigured' | 'empty' | 'ready';

@Component({
  selector: 'hub-state',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, HubButton, HubEmpty, HubSkeleton],
  templateUrl: './hub-state.html',
  styleUrl: './hub-state.scss',
  host: { '[attr.data-phase]': 'phase()' },
})
export class HubState {
  readonly state = input.required<LoadState>();
  readonly error = input<ApiError | null>(null);
  readonly empty = input(false);
  readonly emptyTitle = input('Nada para mostrar');
  readonly emptyDetail = input('');
  readonly skeletonRows = input(4);
  readonly label = input('');

  readonly retry = output<void>();

  protected readonly phase = computed<HubStatePhase>(() => {
    const state = this.state();
    if (state === 'loading') return 'loading';
    if (state === 'error') return 'error';
    if (state === 'unconfigured') return 'unconfigured';
    if (state === 'idle') return 'idle';
    return this.empty() ? 'empty' : 'ready';
  });

  protected readonly errorTitle = computed(() => {
    const error = this.error();
    return API_ERROR_TITLES[error ? error.kind : 'unknown'];
  });

  protected readonly errorMessage = computed(() => this.error()?.message ?? '');

  protected readonly correlationId = computed(() => this.error()?.correlationId ?? '');

  protected readonly details = computed(() => this.error()?.details ?? []);

  protected readonly loadingLabel = computed(() => {
    const label = this.label();
    return label ? `Carregando ${label}` : 'Carregando';
  });

  protected emitRetry(): void {
    this.retry.emit();
  }
}
