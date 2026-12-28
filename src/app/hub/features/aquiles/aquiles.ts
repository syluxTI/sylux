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
import { killMotion, prefersReducedMotion } from '../../core';
import { HubSubnav, HubSubnavLink } from '../../shared';

const AQUILES_LINKS: readonly HubSubnavLink[] = [
  { path: 'visao-geral', label: 'Visão geral' },
  { path: 'contas', label: 'Contas' },
  { path: 'pipelines', label: 'Pipelines' },
  { path: 'sincronizacao', label: 'Sincronização' },
] as const;

@Component({
  selector: 'hub-aquiles',
  imports: [RouterOutlet, HubSubnav],
  template: `
    <section class="aquiles">
      <header class="aquiles__head" #head>
        <p class="aquiles__eyebrow">Produto</p>
        <h1 class="aquiles__name">AquilesCRM</h1>
        <p class="aquiles__line">
          Marketing, Comercial e Customer Success num funil só: contatos, empresas, negócios e
          atividades do CRM da BRL.
        </p>
      </header>

      <hub-subnav [links]="links" />

      <div class="aquiles__outlet" #outlet>
        <router-outlet />
      </div>
    </section>
  `,
  styleUrl: './aquiles.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Aquiles implements AfterViewInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly teardown = new Teardown();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly head = viewChild.required<ElementRef<HTMLElement>>('head');
  private readonly outlet = viewChild.required<ElementRef<HTMLElement>>('outlet');

  readonly links = AQUILES_LINKS;

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.enterOutlet());
  }

  ngAfterViewInit(): void {
    if (prefersReducedMotion()) return;
    this.teardown.raf(() => {
      gsap.from(this.head().nativeElement.children, {
        opacity: 0,
        y: 14,
        duration: 0.6,
        stagger: 0.07,
        ease: 'power3.out',
        clearProps: 'opacity,transform',
      });
      this.enterOutlet();
    });
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
    gsap.killTweensOf(this.outlet().nativeElement);
    gsap.killTweensOf(this.head().nativeElement.children);
    killMotion(this.host.nativeElement);
  }

  private enterOutlet(): void {
    if (prefersReducedMotion()) return;
    const target = this.outlet().nativeElement;
    gsap.killTweensOf(target);
    gsap.fromTo(
      target,
      { opacity: 0, y: 10 },
      {
        opacity: 1,
        y: 0,
        duration: 0.5,
        ease: 'power3.out',
        clearProps: 'opacity,transform',
      },
    );
  }
}
