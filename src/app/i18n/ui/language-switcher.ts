import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  inject,
  signal,
} from '@angular/core';
import { I18nService } from '../i18n.service';
import { LocaleCode, LocaleDefinition } from '../locale.model';
import { TranslatePipe } from '../translate.pipe';

@Component({
  selector: 'sylux-language-switcher',
  templateUrl: './language-switcher.html',
  styleUrl: './language-switcher.css',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguageSwitcher {
  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly i18n = inject(I18nService);

  protected readonly open = signal(false);
  protected readonly busy = signal<LocaleCode | null>(null);

  protected readonly current = computed(() => this.i18n.definition());
  protected readonly locales = this.i18n.availableLocales;

  protected readonly detectedLabel = computed(() => {
    const geo = this.i18n.geo();
    const source = this.i18n.source();
    if (source === 'manual') return this.i18n.t('lang.source.manual');
    if (geo?.countryName) {
      return this.i18n.t('lang.source.geo', {
        place: geo.city ? `${geo.city}, ${geo.countryName}` : geo.countryName,
      });
    }
    if (source === 'url') return this.i18n.t('lang.source.url');
    if (source === 'storage') return this.i18n.t('lang.source.storage');
    return this.i18n.t('lang.source.browser');
  });

  protected toggle(): void {
    this.open.update((value) => !value);
  }

  protected async choose(locale: LocaleDefinition): Promise<void> {
    if (locale.code === this.i18n.locale()) {
      this.open.set(false);
      return;
    }
    this.busy.set(locale.code);
    await this.i18n.setLocale(locale.code);
    this.busy.set(null);
    this.open.set(false);
  }

  protected async auto(): Promise<void> {
    this.busy.set(this.i18n.locale());
    await this.i18n.resetToDetected();
    this.busy.set(null);
    this.open.set(false);
  }

  @HostListener('document:pointerdown', ['$event'])
  protected onOutside(event: PointerEvent): void {
    if (!this.open()) return;
    if (!this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.open.set(false);
  }
}
