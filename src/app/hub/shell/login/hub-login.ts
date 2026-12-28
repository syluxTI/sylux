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
import { create as createQr } from 'qrcode';
import { Teardown } from '../../../core/teardown';
import { ApiConfigService } from '../../core/config/api-config.service';
import { AuthService } from '../../core/auth/auth.service';
import { AUTH_STATE_LABELS, MfaChallenge } from '../../core/auth/admin-session.model';
import { toApiError } from '../../core/http/api-client.service';
import { API_ERROR_TITLES, ApiError } from '../../core/http/api-error';
import { killMotion, prefersReducedMotion, pulse, scramble } from '../../core/motion/motion';
import { PlatformStatusService } from '../../core/status/platform-status.service';
import { HubCopy } from '../../shared/ui/hub-copy/hub-copy';

const IDENTIFIER = 'SYLUX / CONSOLE ADMINISTRATIVO';
const CODE_LENGTH = 6;
const MAX_CODE_ATTEMPTS = 5;
const QR_QUIET_ZONE = 4;
const QR_MODULE_PIXELS = 8;

type LoginStep = 'credentials' | 'code';

function buildQr(text: string): string {
  const { modules } = createQr(text, { errorCorrectionLevel: 'M' });
  const side = (modules.size + QR_QUIET_ZONE * 2) * QR_MODULE_PIXELS;
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext('2d');
  if (context === null) throw new Error('Canvas indisponível');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, side, side);
  context.fillStyle = '#000000';
  for (let row = 0; row < modules.size; row += 1) {
    for (let col = 0; col < modules.size; col += 1) {
      if (!modules.get(row, col)) continue;
      context.fillRect(
        (col + QR_QUIET_ZONE) * QR_MODULE_PIXELS,
        (row + QR_QUIET_ZONE) * QR_MODULE_PIXELS,
        QR_MODULE_PIXELS,
        QR_MODULE_PIXELS,
      );
    }
  }
  return canvas.toDataURL('image/png');
}

@Component({
  selector: 'hub-login',
  host: { class: 'hub' },
  imports: [HubCopy],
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
  private readonly codeRef = viewChild<ElementRef<HTMLInputElement>>('codeInput');

  private codeAttempts = 0;

  protected readonly identifier = IDENTIFIER;
  protected readonly step = signal<LoginStep>('credentials');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly code = signal('');
  protected readonly challenge = signal<MfaChallenge | null>(null);
  protected readonly qr = signal<string | null>(null);
  protected readonly qrFailed = signal(false);
  protected readonly baseUrlDraft = signal('');
  protected readonly submitting = signal(false);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly configError = signal<string | null>(null);

  protected readonly configured = computed(() => this.config.configured());
  protected readonly baseUrl = computed(() => this.config.baseUrl());
  protected readonly stateLabel = computed(() => AUTH_STATE_LABELS[this.auth.state()]);
  protected readonly enrollment = computed(() => this.challenge()?.enrollment ?? null);
  protected readonly secretGroups = computed(() => {
    const secret = this.enrollment()?.secret ?? '';
    return secret.match(/.{1,4}/g)?.join(' ') ?? '';
  });
  protected readonly canSubmit = computed(
    () =>
      this.email().trim().length > 0 &&
      this.password().length > 0 &&
      !this.submitting() &&
      this.configured(),
  );
  protected readonly canVerify = computed(
    () => this.code().length === CODE_LENGTH && !this.submitting() && this.challenge() !== null,
  );
  protected readonly errorTitle = computed(() => {
    const current = this.error();
    if (current === null) return null;
    if (current.kind === 'unauthorized' && current.message.length > 0) return current.message;
    return API_ERROR_TITLES[current.kind];
  });
  protected readonly errorDetail = computed(() => {
    const current = this.error();
    if (current === null) return null;
    const title = this.errorTitle();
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

  protected onEmailInput(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    this.email.set(target.value);
    this.error.set(null);
  }

  protected onCodeInput(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const digits = target.value.replace(/\D+/g, '').slice(0, CODE_LENGTH);
    if (target.value !== digits) target.value = digits;
    this.code.set(digits);
    this.error.set(null);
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
    this.restart();
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (!this.canSubmit()) return;

    this.submitting.set(true);
    this.error.set(null);

    this.auth.login(this.email().trim(), this.password()).subscribe({
      next: (challenge) => {
        this.submitting.set(false);
        this.password.set('');
        this.openCodeStep(challenge);
      },
      error: (cause: unknown) => this.fail(cause),
    });
  }

  protected verify(event: Event): void {
    event.preventDefault();
    const challenge = this.challenge();
    if (challenge === null || !this.canVerify()) return;

    this.submitting.set(true);
    this.error.set(null);

    this.auth.verifyMfa(challenge.challenge, this.code()).subscribe({
      next: (signedIn) => {
        this.submitting.set(false);
        if (!signedIn) {
          const current = this.auth.error();
          this.restart();
          this.error.set(
            current ??
              new ApiError({
                kind: 'unknown',
                message: 'O código foi aceito, mas a sessão não foi aberta. Entre de novo.',
                retriable: false,
              }),
          );
          return;
        }
        this.restart();
        void this.router.navigateByUrl(this.returnUrl());
      },
      error: (cause: unknown) => {
        this.codeAttempts += 1;
        const expiresAt = Date.parse(challenge.expiresAt);
        const spent =
          this.codeAttempts >= MAX_CODE_ATTEMPTS ||
          (Number.isFinite(expiresAt) && expiresAt <= Date.now());
        this.code.set('');
        this.fail(cause);
        if (spent) this.restart();
        else this.focusCode();
      },
    });
  }

  protected back(): void {
    this.error.set(null);
    this.restart();
  }

  private openCodeStep(challenge: MfaChallenge): void {
    this.codeAttempts = 0;
    this.code.set('');
    this.qr.set(null);
    this.qrFailed.set(false);
    this.challenge.set(challenge);
    this.step.set('code');
    this.td.raf(() => {
      this.revealRows();
      this.focusCode();
    });

    const enrollment = challenge.enrollment;
    if (enrollment === null) return;
    try {
      this.qr.set(buildQr(enrollment.otpauthUri));
    } catch {
      this.qrFailed.set(true);
    }
  }

  private restart(): void {
    this.codeAttempts = 0;
    this.challenge.set(null);
    this.qr.set(null);
    this.qrFailed.set(false);
    this.code.set('');
    this.password.set('');
    if (this.step() === 'credentials') return;
    this.step.set('credentials');
    this.td.raf(() => this.revealRows());
  }

  private fail(cause: unknown): void {
    this.submitting.set(false);
    this.error.set(toApiError(cause));
    const card = this.cardRef()?.nativeElement;
    if (card !== undefined && card !== null) pulse(card);
  }

  private focusCode(): void {
    this.td.raf(() => this.codeRef()?.nativeElement.focus());
  }

  private revealRows(): void {
    const rows = this.rowsRef()?.nativeElement ?? null;
    if (rows === null || rows.children.length === 0) return;
    if (prefersReducedMotion()) {
      gsap.set(rows.children, { opacity: 1, y: 0 });
      return;
    }
    gsap.fromTo(
      rows.children,
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.45, stagger: 0.06, ease: 'power3.out', clearProps: 'transform' },
    );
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
