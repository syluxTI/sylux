import { Pipe, PipeTransform, inject } from '@angular/core';
import { I18nService, TranslateParams } from './i18n.service';
import { DateStyleName } from './locale-format';

@Pipe({ name: 't', pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(key: string, params?: TranslateParams): string {
    return this.i18n.t(key, params);
  }
}

@Pipe({ name: 'tList', pure: false })
export class TranslateListPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(key: string): readonly string[] {
    return this.i18n.list(key);
  }
}

@Pipe({ name: 'localeDate', pure: false })
export class LocaleDatePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(value: Date | number | string, style: DateStyleName = 'medium'): string {
    return this.i18n.formatDate(value, style);
  }
}

@Pipe({ name: 'localeTime', pure: false })
export class LocaleTimePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(value: Date | number | string, withSeconds = false): string {
    return this.i18n.formatTime(value, withSeconds);
  }
}

@Pipe({ name: 'localeDateTime', pure: false })
export class LocaleDateTimePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(value: Date | number | string, style: DateStyleName = 'medium'): string {
    return this.i18n.formatDateTime(value, style);
  }
}

@Pipe({ name: 'localeNumber', pure: false })
export class LocaleNumberPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(value: number, options?: Intl.NumberFormatOptions): string {
    return this.i18n.formatNumber(value, options);
  }
}

@Pipe({ name: 'localeCurrency', pure: false })
export class LocaleCurrencyPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(value: number, currency?: string, options?: Intl.NumberFormatOptions): string {
    return this.i18n.formatCurrency(value, currency, options);
  }
}

@Pipe({ name: 'localePercent', pure: false })
export class LocalePercentPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(value: number, fractionDigits = 0): string {
    return this.i18n.formatPercent(value, fractionDigits);
  }
}

@Pipe({ name: 'localeRelative', pure: false })
export class LocaleRelativePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(value: number, unit: Intl.RelativeTimeFormatUnit = 'day'): string {
    return this.i18n.formatRelative(value, unit);
  }
}

export const I18N_PIPES = [
  TranslatePipe,
  TranslateListPipe,
  LocaleDatePipe,
  LocaleTimePipe,
  LocaleDateTimePipe,
  LocaleNumberPipe,
  LocaleCurrencyPipe,
  LocalePercentPipe,
  LocaleRelativePipe,
] as const;
