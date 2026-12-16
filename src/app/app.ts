import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { I18nService, LanguageSwitcher, SeoService } from './i18n';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, LanguageSwitcher],
  template: `
    <router-outlet />
    @if (i18n.ready()) {
      <sylux-language-switcher />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly seo = inject(SeoService);

  ngOnInit(): void {
    this.seo.start();
  }
}
