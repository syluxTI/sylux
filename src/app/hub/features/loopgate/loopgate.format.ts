import { HUB_NO_DATA, formatNumber } from '../../shared';
import { LoopgateAccountState } from './loopgate.model';

export function formatSeconds(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return HUB_NO_DATA;
  const total = Math.max(0, Math.round(value));
  if (total < 60) return `${total} s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours < 100) return rest > 0 ? `${hours} h ${rest} min` : `${hours} h`;
  return `${formatNumber(hours)} h`;
}

export function placeLabel(place: {
  city?: string | null;
  region?: string | null;
  country?: string | null;
}): string {
  const parts: string[] = [];
  for (const part of [place.city, place.region, place.country]) {
    if (typeof part === 'string' && part.trim().length > 0) parts.push(part.trim());
  }
  return parts.length > 0 ? parts.join(' · ') : HUB_NO_DATA;
}

export function initialsOf(label: string): string {
  const words = label
    .replace(/@.*$/, '')
    .split(/[\s._-]+/)
    .filter((word) => word.length > 0);
  if (words.length === 0) return '?';
  const first = words[0].charAt(0);
  const last = words.length > 1 ? words[words.length - 1].charAt(0) : '';
  return (first + last).toUpperCase();
}

export function safeHttpUrl(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

export function accountTone(state: LoopgateAccountState): 'ok' | 'hot' | 'off' {
  if (state === 'active') return 'ok';
  if (state === 'suspended') return 'hot';
  return 'off';
}

export function shortDay(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (match === null) return iso;
  return `${match[3]}/${match[2]}`;
}
