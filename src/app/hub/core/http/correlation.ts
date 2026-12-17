import { HttpInterceptorFn } from '@angular/common/http';
import { API_VERSION_PREFIX } from '../config/api-config.service';

export const CORRELATION_HEADER = 'X-Correlation-ID';

const HEX = '0123456789abcdef';

function randomBytes(size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  const source = typeof crypto === 'undefined' ? null : crypto;
  if (source !== null && typeof source.getRandomValues === 'function') {
    source.getRandomValues(bytes);
    return bytes;
  }
  for (let i = 0; i < size; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return bytes;
}

function uuidFromBytes(): string {
  const bytes = randomBytes(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  let out = '';
  for (let i = 0; i < 16; i += 1) {
    if (i === 4 || i === 6 || i === 8 || i === 10) out += '-';
    const byte = bytes[i];
    out += HEX[(byte >> 4) & 0x0f];
    out += HEX[byte & 0x0f];
  }
  return out;
}

export function newCorrelationId(): string {
  const source = typeof crypto === 'undefined' ? null : crypto;
  if (source !== null && typeof source.randomUUID === 'function') {
    try {
      return source.randomUUID();
    } catch {
      return uuidFromBytes();
    }
  }
  return uuidFromBytes();
}

export const correlationInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.includes(`${API_VERSION_PREFIX}/`)) return next(request);
  if (request.headers.has(CORRELATION_HEADER)) return next(request);
  return next(request.clone({ setHeaders: { [CORRELATION_HEADER]: newCorrelationId() } }));
};
