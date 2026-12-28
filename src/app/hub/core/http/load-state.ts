export type LoadState = 'idle' | 'unconfigured' | 'loading' | 'ready' | 'error';

export const LOAD_STATES: readonly LoadState[] = [
  'idle',
  'unconfigured',
  'loading',
  'ready',
  'error',
] as const;

export function isSettled(state: LoadState): boolean {
  return state === 'ready' || state === 'error' || state === 'unconfigured';
}
