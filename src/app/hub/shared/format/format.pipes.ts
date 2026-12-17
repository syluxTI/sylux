import { Pipe, PipeTransform } from '@angular/core';
import {
  formatCurrencyBRL,
  formatDateTime,
  formatNumber,
  formatRelative,
  shortId,
} from './format';

@Pipe({ name: 'hubDateTime', standalone: true, pure: true })
export class HubDateTimePipe implements PipeTransform {
  transform(value: string | number | Date | null | undefined, withSeconds = false): string {
    return formatDateTime(value, withSeconds);
  }
}

@Pipe({ name: 'hubRelative', standalone: true, pure: true })
export class HubRelativePipe implements PipeTransform {
  transform(
    value: string | number | Date | null | undefined,
    now?: string | number | Date | null,
  ): string {
    return formatRelative(value, now ?? new Date());
  }
}

@Pipe({ name: 'hubNumber', standalone: true, pure: true })
export class HubNumberPipe implements PipeTransform {
  transform(value: number | null | undefined, decimals = 0): string {
    return formatNumber(value, decimals);
  }
}

@Pipe({ name: 'hubCurrency', standalone: true, pure: true })
export class HubCurrencyPipe implements PipeTransform {
  transform(value: number | null | undefined, decimals = 2): string {
    return formatCurrencyBRL(value, decimals);
  }
}

@Pipe({ name: 'hubShortId', standalone: true, pure: true })
export class HubShortIdPipe implements PipeTransform {
  transform(value: string | null | undefined, size = 8): string {
    return shortId(value, size);
  }
}
