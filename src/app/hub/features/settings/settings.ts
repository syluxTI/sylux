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
import { ApiConfigService, killMotion, prefersReducedMotion, reveal } from '../../core';
import { HubSubnav, HubSubnavLink } from '../../shared';

export const SETTINGS_LINKS: readonly HubSubnavLink[] = [
  { path: 'conexao', label: 'Conexão' },
  { path: 'plataforma', label: 'Plataforma' },
  { path: 'cache', label: 'Cache' },
  { path: 'sessoes', label: 'Sessões' },
  { path: 'retencao', label: 'Retenção' },
  { path: 'processamento', label: 'Processamento' },
] as const;

@Component({
  selector: 'hub-settings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, HubSubnav],
  styleUrl: './settings.scss',
  host: { class: 'hub-settings' },
  template: `
    <div class="settings__nav" #nav>
      <hub-subnav [links]="links" />
      <span class="settings__sweep" #sweep aria-hidden="true"></span>
    </div>

    @if (!configured()) {
      <p class="settings__warn">
        A API da plataforma não está configurada. Nenhuma tela de configuração global carrega
        valores enquanto o endereço do backend não for definido em
        <strong>Conexão</strong>.
      </p>
    }

    <router-outlet />
  `,
})
export class Settings implements AfterViewInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly config = inject(ApiConfigService);
  private readonly teardown = new Teardown();

  private readonly nav = viewChild<ElementRef<HTMLElement>>('nav');
  private readonly sweep = viewChild<ElementRef<HTMLElement>>('sweep');

  protected readonly links = SETTINGS_LINKS;
  protected readonly configured = this.config.configured;

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.teardown.raf(() => this.sweepRule()));
  }

  ngAfterViewInit(): void {
    const element = this.nav()?.nativeElement;
    if (element !== undefined) reveal(element, { y: 12, duration: 0.6 });
    this.teardown.raf(() => this.sweepRule());
  }

  ngOnDestroy(): void {
    this.teardown.dispose();
    killMotion(this.host.nativeElement);
  }

  private sweepRule(): void {
    const element = this.sweep()?.nativeElement;
    if (element === undefined) return;
    if (prefersReducedMotion()) {
      gsap.set(element, { scaleX: 1, opacity: 0.35 });
      return;
    }
    gsap.fromTo(
      element,
      { scaleX: 0, opacity: 0.9 },
      { scaleX: 1, opacity: 0.35, duration: 0.7, ease: 'power3.out', overwrite: 'auto' },
    );
  }
}
