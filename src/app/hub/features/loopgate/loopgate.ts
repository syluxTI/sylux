import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  inject,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { gsap } from 'gsap';
import { Teardown } from '../../../core/teardown';
import { killMotion, prefersReducedMotion, reveal } from '../../core';
import { HubSubnav, HubSubnavLink } from '../../shared';

const LINKS: readonly HubSubnavLink[] = [
  { path: 'visao-geral', label: 'Visão geral' },
  { path: 'usuarios', label: 'Usuários' },
  { path: 'analytics', label: 'Analytics' },
  { path: 'mapa', label: 'Mapa' },
  { path: 'atividade', label: 'Atividade' },
  { path: 'perfis', label: 'Perfis' },
  { path: 'links', label: 'Links' },
  { path: 'dominios', label: 'Domínios' },
];

@Component({
  selector: 'hub-loopgate',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, HubSubnav],
  styleUrl: './loopgate.scss',
  host: { class: 'loopgate' },
  template: `
    <header class="loopgate__head" #head>
      <p class="loopgate__eyebrow">Produto</p>
      <h1 class="loopgate__title">Loopgate</h1>
      <p class="loopgate__lead">
        Bio-link da Sylux: contas, redes sociais, visitas, cliques, registro de atividade e o mapa de
        onde cada pessoa acessa.
      </p>
    </header>

    <div class="loopgate__nav" #nav>
      <hub-subnav [links]="links" />
    </div>

    <div class="loopgate__outlet" #outlet>
      <router-outlet />
    </div>
  `,
})
export class Loopgate implements AfterViewInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly teardown = new Teardown();

  protected readonly links = LINKS;

  private readonly head = viewChild.required<ElementRef<HTMLElement>>('head');
  private readonly nav = viewChild.required<ElementRef<HTMLElement>>('nav');
  private readonly outlet = viewChild.required<ElementRef<HTMLElement>>('outlet');

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.teardown.raf(() => this.enterOutlet()));
  }

  ngAfterViewInit(): void {
    reveal([this.head().nativeElement, this.nav().nativeElement], { stagger: 0.08 });
    this.teardown.raf(() => this.enterOutlet());
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
    killMotion(this.host.nativeElement);
  }

  private enterOutlet(): void {
    const outlet = this.outlet().nativeElement;

    if (prefersReducedMotion()) {
      gsap.set(outlet, { opacity: 1, y: 0, clearProps: 'transform' });
      return;
    }

    gsap.fromTo(
      outlet,
      { opacity: 0, y: 14 },
      {
        opacity: 1,
        y: 0,
        duration: 0.56,
        ease: 'power3.out',
        clearProps: 'transform',
        overwrite: 'auto',
      },
    );
  }
}
