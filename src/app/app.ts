import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { I18nService, LanguageSwitcher, SeoService } from './i18n';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, LanguageSwitcher],
  template: `
    <router-outlet />
    @if (i18n.ready() && !platform()) {
      <sylux-language-switcher />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly seo = inject(SeoService);
  private readonly router = inject(Router);
  private readonly url = signal(this.router.url);

  protected readonly platform = computed(() => {
    const path = this.url().split('?')[0].split('#')[0];
    return path === '/hub' || path.startsWith('/hub/');
  });

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => this.url.set(event.urlAfterRedirects));
  }

  ngOnInit(): void {
    this.seo.start();
  }
}
