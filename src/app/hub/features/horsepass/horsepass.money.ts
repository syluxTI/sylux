import { Pipe, PipeTransform } from '@angular/core';
import { formatCurrencyBRL } from '../../shared';

export const HORSEPASS_AMOUNT_UNAVAILABLE = 'Indisponível';

export function centsToBRL(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return HORSEPASS_AMOUNT_UNAVAILABLE;
  if (!Number.isFinite(cents)) return HORSEPASS_AMOUNT_UNAVAILABLE;
  return formatCurrencyBRL(cents / 100, 2);
}

@Pipe({ name: 'hpCents', standalone: true, pure: true })
export class HorsepassCentsPipe implements PipeTransform {
  transform(cents: number | null | undefined): string {
    return centsToBRL(cents);
  }
}
