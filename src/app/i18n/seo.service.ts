import { DestroyRef, Injectable, Injector, effect, inject, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { I18nService } from './i18n.service';
import { LOCALE_CODES, LOCALES } from './locale.model';

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly i18n = inject(I18nService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  private readonly pageKey = signal('hub');
  private readonly platform = signal(false);
  private started = false;

  start(): void {
    if (this.started) return;
    this.started = true;

    this.platform.set(this.inPlatform());
    this.pageKey.set(this.resolvePageKey());
    const sub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => {
        this.platform.set(this.inPlatform());
        this.pageKey.set(this.resolvePageKey());
      });
    this.destroyRef.onDestroy(() => sub.unsubscribe());

    effect(
      () => {
        const key = this.pageKey();
        const locale = this.i18n.locale();
        if (this.platform()) this.renderPlatform();
        else this.render(key, locale);
      },
      { injector: this.injector },
    );
  }

  private inPlatform(): boolean {
    const url = this.router.url.split('?')[0].split('#')[0];
    return url === '/hub' || url.startsWith('/hub/');
  }

  private renderPlatform(): void {
    const head = document.head;
    head.querySelectorAll('link[rel="alternate"][data-i18n]').forEach((el) => el.remove());
    head.querySelectorAll('link[rel="canonical"][data-i18n]').forEach((el) => el.remove());
    this.title.setTitle('SYLUX · Hub');
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    this.meta.removeTag("property='og:locale:alternate'");
  }

  private resolvePageKey(): string {
    let node = this.route.snapshot;
    while (node.firstChild) node = node.firstChild;
    const fromData = node.data?.['seoKey'];
    if (typeof fromData === 'string' && fromData) return fromData;
    const path = node.routeConfig?.path ?? '';
    if (!path || path === '') return 'hub';
    if (path === '**') return 'notFound';
    return path;
  }

  private render(pageKey: string, locale: string): void {
    this.meta.removeTag("name='robots'");
    const t = this.i18n.t;
    const brand = t('seo.brand');
    const pageTitle = t(`seo.${pageKey}.title`);
    const description = t(`seo.${pageKey}.description`);
    const keywords = t(`seo.${pageKey}.keywords`);
    const fullTitle = pageKey === 'hub' ? pageTitle : `${brand} · ${pageTitle}`;

    this.title.setTitle(fullTitle);
    this.setName('description', description);
    this.setName('keywords', keywords);
    this.setName('language', locale);
    this.setProperty('og:title', fullTitle);
    this.setProperty('og:description', description);
    this.setProperty('og:site_name', brand);
    this.setProperty('og:type', 'website');
    this.setProperty('og:locale', LOCALES[this.i18n.locale()].ogLocale);
    this.setName('twitter:card', 'summary_large_image');
    this.setName('twitter:title', fullTitle);
    this.setName('twitter:description', description);

    this.meta.removeTag("property='og:locale:alternate'");
    for (const code of LOCALE_CODES) {
      if (code === this.i18n.locale()) continue;
      this.meta.addTag({ property: 'og:locale:alternate', content: LOCALES[code].ogLocale });
    }

    this.renderAlternates();
  }

  private renderAlternates(): void {
    const head = document.head;
    head.querySelectorAll('link[rel="alternate"][data-i18n]').forEach((el) => el.remove());
    head.querySelectorAll('link[rel="canonical"][data-i18n]').forEach((el) => el.remove());

    const base = new URL(location.href);
    base.searchParams.delete('lang');
    base.searchParams.delete('hl');
    base.searchParams.delete('locale');

    const canonical = document.createElement('link');
    canonical.rel = 'canonical';
    canonical.href = base.toString();
    canonical.dataset['i18n'] = 'true';
    head.appendChild(canonical);

    for (const code of LOCALE_CODES) {
      const url = new URL(base.toString());
      url.searchParams.set('lang', code);
      const link = document.createElement('link');
      link.rel = 'alternate';
      link.hreflang = code;
      link.href = url.toString();
      link.dataset['i18n'] = 'true';
      head.appendChild(link);
    }

    const xDefault = document.createElement('link');
    xDefault.rel = 'alternate';
    xDefault.hreflang = 'x-default';
    xDefault.href = base.toString();
    xDefault.dataset['i18n'] = 'true';
    head.appendChild(xDefault);
  }

  private setName(name: string, content: string): void {
    if (!content) return;
    this.meta.updateTag({ name, content });
  }

  private setProperty(property: string, content: string): void {
    if (!content) return;
    this.meta.updateTag({ property, content }, `property='${property}'`);
  }
}
