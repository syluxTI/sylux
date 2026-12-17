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
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs/operators';
import { gsap } from 'gsap';
import { HubSubnav } from '../../shared';
import { killMotion, prefersReducedMotion, reveal } from '../../core';
import { Teardown } from '../../../core/teardown';
import { BACKEND_IS_THE_ONLY_AUTHORITY, SECURITY_LINKS } from './security.model';

@Component({
  selector: 'hub-security',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, HubSubnav],
  styleUrl: './security.scss',
  template: `
    <section class="security" #root>
      <header class="security__head">
        <p class="security__eyebrow">Plataforma · Segurança</p>
        <h1 class="security__title">Identidade e perímetro</h1>
        <p class="security__lead">
          A plataforma tem um único administrador autorizado, sem cadastro público, com senha
          definida por secret no ambiente de produção. Este módulo mostra o que o backend informa
          sobre sessões, autenticação, limites e políticas aplicadas.
        </p>
      </header>

      <nav class="security__nav" aria-label="Seções de segurança">
        <hub-subnav [links]="links" />
      </nav>

      <p class="security__authority">{{ authorityNotice }}</p>

      <div class="security__outlet" #outlet>
        <router-outlet />
      </div>
    </section>
  `,
})
export class Security implements OnDestroy {
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  protected readonly links = SECURITY_LINKS;
  protected readonly authorityNotice = BACKEND_IS_THE_ONLY_AUTHORITY;

  private readonly root = viewChild<ElementRef<HTMLElement>>('root');
  private readonly outlet = viewChild<ElementRef<HTMLElement>>('outlet');
  private entry: gsap.core.Tween | null = null;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly activeIndex = computed(() => {
    const current = this.url();
    const found = SECURITY_LINKS.findIndex((link) => current.includes(`/${link.path}`));
    return found < 0 ? 0 : found;
  });

  constructor() {
    effect(() => {
      const element = this.root()?.nativeElement;
      if (element === undefined) return;
      this.teardown.raf(() => {
        reveal(Array.from(element.querySelectorAll(':scope > header, :scope > nav, :scope > p')), {
          y: 16,
          stagger: 0.07,
        });
      });
    });

    effect(() => {
      this.activeIndex();
      const element = this.outlet()?.nativeElement;
      if (element === undefined) return;
      this.teardown.raf(() => this.animateEntry(element));
    });

    this.teardown.onDispose(() => {
      this.entry?.kill();
      this.entry = null;
      killMotion(this.host.nativeElement);
    });
  }

  private animateEntry(element: HTMLElement): void {
    this.entry?.kill();
    if (prefersReducedMotion()) {
      gsap.set(element, { autoAlpha: 1, y: 0 });
      this.entry = null;
      return;
    }
    this.entry = gsap.fromTo(
      element,
      { autoAlpha: 0, y: 22 },
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.68,
        ease: 'expo.out',
        clearProps: 'transform,opacity,visibility',
        overwrite: 'auto',
      },
    );
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
  }
}
