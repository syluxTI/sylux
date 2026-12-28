export type DiffKind = 'added' | 'removed' | 'changed' | 'unchanged';

export type DiffMode = 'created' | 'deleted' | 'updated' | 'unavailable';

export interface DiffField {
  readonly path: string;
  readonly kind: DiffKind;
  readonly before: string | null;
  readonly after: string | null;
}

export interface DiffCounts {
  readonly added: number;
  readonly removed: number;
  readonly changed: number;
  readonly unchanged: number;
}

export interface DiffReport {
  readonly mode: DiffMode;
  readonly fields: readonly DiffField[];
  readonly counts: DiffCounts;
  readonly missingBefore: boolean;
  readonly missingAfter: boolean;
}

export type StateSnapshot = Readonly<Record<string, unknown>> | null;

export const DIFF_KIND_LABELS: Readonly<Record<DiffKind, string>> = {
  added: 'Adicionado',
  removed: 'Removido',
  changed: 'Alterado',
  unchanged: 'Inalterado',
};

export const DIFF_KIND_SIGNS: Readonly<Record<DiffKind, string>> = {
  added: '+',
  removed: '-',
  changed: '~',
  unchanged: ' ',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function renderLeaf(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  if (Array.isArray(value)) return value.length === 0 ? '[]' : `[${String(value.length)}]`;
  if (isRecord(value)) return Object.keys(value).length === 0 ? '{}' : '{…}';
  return String(value);
}

function join(prefix: string, key: string): string {
  return prefix === '' ? key : `${prefix}.${key}`;
}

function flatten(value: unknown, prefix: string, out: Map<string, unknown>): void {
  if (isRecord(value)) {
    const keys = Object.keys(value);
    if (keys.length === 0) {
      out.set(prefix === '' ? '{}' : prefix, value);
      return;
    }
    for (const key of keys) flatten(value[key], join(prefix, key), out);
    return;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      out.set(prefix === '' ? '[]' : prefix, value);
      return;
    }
    value.forEach((item, index) => flatten(item, `${prefix}[${String(index)}]`, out));
    return;
  }
  out.set(prefix, value);
}

function flattenSnapshot(snapshot: StateSnapshot): Map<string, unknown> {
  const out = new Map<string, unknown>();
  if (snapshot === null) return out;
  flatten(snapshot, '', out);
  return out;
}

function comparePaths(a: string, b: string): number {
  return a.localeCompare(b, 'pt-BR', { numeric: true, sensitivity: 'base' });
}

export function diffStates(before: StateSnapshot, after: StateSnapshot): DiffReport {
  const missingBefore = before === null;
  const missingAfter = after === null;

  const mode: DiffMode =
    missingBefore && missingAfter
      ? 'unavailable'
      : missingBefore
        ? 'created'
        : missingAfter
          ? 'deleted'
          : 'updated';

  const beforeLeaves = flattenSnapshot(before);
  const afterLeaves = flattenSnapshot(after);

  const paths = new Set<string>([...beforeLeaves.keys(), ...afterLeaves.keys()]);
  const fields: DiffField[] = [];

  let added = 0;
  let removed = 0;
  let changed = 0;
  let unchanged = 0;

  for (const path of [...paths].sort(comparePaths)) {
    const inBefore = beforeLeaves.has(path);
    const inAfter = afterLeaves.has(path);
    const beforeText = inBefore ? renderLeaf(beforeLeaves.get(path)) : null;
    const afterText = inAfter ? renderLeaf(afterLeaves.get(path)) : null;

    let kind: DiffKind;
    if (inBefore && !inAfter) {
      kind = 'removed';
      removed += 1;
    } else if (!inBefore && inAfter) {
      kind = 'added';
      added += 1;
    } else if (beforeText !== afterText) {
      kind = 'changed';
      changed += 1;
    } else {
      kind = 'unchanged';
      unchanged += 1;
    }

    fields.push({ path, kind, before: beforeText, after: afterText });
  }

  return {
    mode,
    fields,
    counts: { added, removed, changed, unchanged },
    missingBefore,
    missingAfter,
  };
}
