import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { gsap } from 'gsap';
import { Teardown } from '../../../core/teardown';
import { ApiConfigService } from '../../core/config/api-config.service';
import { AuthService } from '../../core/auth/auth.service';
import { AUTH_STATE_LABELS } from '../../core/auth/admin-session.model';
import { toApiError } from '../../core/http/api-client.service';
import { API_ERROR_TITLES, ApiError } from '../../core/http/api-error';
import { killMotion, prefersReducedMotion, pulse, scramble } from '../../core/motion/motion';
import { PlatformStatusService } from '../../core/status/platform-status.service';

const IDENTIFIER = 'SYLUX / CONSOLE ADMINISTRATIVO';

@Component({
  selector: 'hub-login',
  host: { class: 'hub' },
  imports: [],
  templateUrl: './hub-login.html',
  styleUrl: './hub-login.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HubLogin implements OnInit, AfterViewInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly status = inject(PlatformStatusService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly auth = inject(AuthService);
  protected readonly config = inject(ApiConfigService);

  private readonly td = new Teardown();

  private readonly cardRef = viewChild<ElementRef<HTMLElement>>('card');
  private readonly identRef = viewChild<ElementRef<HTMLElement>>('ident');
  private readonly rowsRef = viewChild<ElementRef<HTMLElement>>('rows');
  private readonly setupRowsRef = viewChild<ElementRef<HTMLElement>>('setupRows');

  protected readonly identifier = IDENTIFIER;
  protected readonly password = signal('');
  protected readonly baseUrlDraft = signal('');
  protected readonly submitting = signal(false);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly configError = signal<string | null>(null);

  protected readonly configured = computed(() => this.config.configured());
  protected readonly baseUrl = computed(() => this.config.baseUrl());
  protected readonly stateLabel = computed(() => AUTH_STATE_LABELS[this.auth.state()]);
  protected readonly canSubmit = computed(
    () => this.password().length > 0 && !this.submitting() && this.configured(),
  );
  protected readonly errorTitle = computed(() => {
    const current = this.error();
    return current === null ? null : API_ERROR_TITLES[current.kind];
  });
  protected readonly errorDetail = computed(() => {
    const current = this.error();
    if (current === null) return null;
    const title = API_ERROR_TITLES[current.kind];
    const parts: string[] = [];
    if (current.message.length > 0 && current.message !== title) parts.push(current.message);
    for (const detail of current.details) parts.push(detail.message);
    if (current.correlationId !== null) parts.push(current.correlationId);
    return parts.length > 0 ? parts.join(' · ') : null;
  });

  ngOnInit(): void {
    this.auth.ensureChecked().subscribe((state) => {
      if (state === 'authenticated') void this.router.navigateByUrl(this.returnUrl());
    });
  }

  ngAfterViewInit(): void {
    this.td.raf(() => this.playEntrance());
  }

  ngOnDestroy(): void {
    this.td.dispose();
    killMotion(this.host.nativeElement);
  }

  protected onPasswordInput(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    this.password.set(target.value);
    this.error.set(null);
  }

  protected onBaseUrlInput(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    this.baseUrlDraft.set(target.value);
    this.configError.set(null);
  }

  protected applyBaseUrl(): void {
    const draft = this.baseUrlDraft().trim();
    if (draft.length === 0) {
      this.configError.set('Informe a URL base da API.');
      return;
    }
    try {
      this.config.setBaseUrl(draft);
    } catch (cause: unknown) {
      this.configError.set(cause instanceof Error ? cause.message : 'URL base inválida.');
      return;
    }
    this.configError.set(null);
    this.baseUrlDraft.set('');
    this.status.refresh();
    this.auth.refresh().subscribe();
    const card = this.cardRef()?.nativeElement;
    if (card !== undefined && card !== null) pulse(card);
  }

  protected changeBaseUrl(): void {
    this.config.clear();
    this.error.set(null);
    this.password.set('');
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (!this.canSubmit()) return;

    this.submitting.set(true);
    this.error.set(null);

    this.auth.login(this.password()).subscribe({
      next: () => {
        this.submitting.set(false);
        this.password.set('');
        void this.router.navigateByUrl(this.returnUrl());
      },
      error: (cause: unknown) => {
        this.submitting.set(false);
        this.error.set(toApiError(cause));
        const card = this.cardRef()?.nativeElement;
        if (card !== undefined && card !== null) pulse(card);
      },
    });
  }

  private returnUrl(): string {
    const value = this.route.snapshot.queryParamMap.get('returnUrl');
    if (value === null || !value.startsWith('/hub')) return '/hub/dashboard';
    if (value.startsWith('/hub/entrar')) return '/hub/dashboard';
    return value;
  }

  private playEntrance(): void {
    const card = this.cardRef()?.nativeElement ?? null;
    const ident = this.identRef()?.nativeElement ?? null;
    const rows = this.rowsRef()?.nativeElement ?? this.setupRowsRef()?.nativeElement ?? null;

    if (ident !== null) scramble(ident, IDENTIFIER, { duration: 900 });

    if (card === null) return;

    if (prefersReducedMotion()) {
      gsap.set(card, { opacity: 1, y: 0 });
      if (rows !== null) gsap.set(rows.children, { opacity: 1, y: 0 });
      return;
    }

    const timeline = gsap.timeline({ defaults: { ease: 'power3.out' } });
    timeline.fromTo(card, { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: 0.7 }, 0);
    if (rows !== null && rows.children.length > 0) {
      timeline.fromTo(
        rows.children,
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.5, stagger: 0.07, clearProps: 'transform' },
        0.18,
      );
    }
  }
}
