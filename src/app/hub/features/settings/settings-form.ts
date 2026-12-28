import { Signal, WritableSignal, computed, signal } from '@angular/core';

export interface FieldState<T> {
  readonly value: Signal<T | null>;
  readonly error: Signal<string | null>;
  readonly visibleError: Signal<string | null>;
  readonly dirty: Signal<boolean>;
  readonly touched: Signal<boolean>;
  readonly loaded: Signal<boolean>;
  touch(): void;
  reset(value: T | null): void;
}

export interface TextualField {
  readonly text: WritableSignal<string>;
  touch(): void;
}

export interface TextFieldState extends FieldState<string> {
  readonly text: WritableSignal<string>;
}

export interface NumberFieldState extends FieldState<number> {
  readonly text: WritableSignal<string>;
}

export interface ChoiceFieldState<T extends string> extends FieldState<T> {
  readonly text: WritableSignal<string>;
}

export interface ToggleFieldState extends FieldState<boolean> {
  readonly checked: WritableSignal<boolean>;
}

export interface FieldGroupState {
  readonly valid: Signal<boolean>;
  readonly dirty: Signal<boolean>;
  touchAll(): void;
}

export interface NumberFieldSpec {
  readonly required?: boolean;
  readonly min?: number;
  readonly max?: number;
  readonly integer?: boolean;
}

export interface TextFieldSpec {
  readonly required?: boolean;
  readonly maxLength?: number;
  readonly pattern?: RegExp;
  readonly patternMessage?: string;
}

const ABSENT = 'Não carregado do backend.';

function normalizeNumeric(raw: string): string {
  return raw.trim().replace(',', '.');
}

export function numberField(spec: NumberFieldSpec = {}): NumberFieldState {
  const text = signal('');
  const initial = signal('');
  const touchedValue = signal(false);
  const loadedValue = signal(false);
  const integer = spec.integer !== false;

  const parsed = computed<number | null>(() => {
    const raw = normalizeNumeric(text());
    if (raw.length === 0) return null;
    const candidate = Number(raw);
    return Number.isFinite(candidate) ? candidate : null;
  });

  const error = computed<string | null>(() => {
    const raw = normalizeNumeric(text());
    if (raw.length === 0) return spec.required === true ? 'Informe um valor.' : null;
    const candidate = Number(raw);
    if (!Number.isFinite(candidate)) return 'Informe um número válido.';
    if (integer && !Number.isInteger(candidate)) return 'Informe um número inteiro.';
    if (spec.min !== undefined && candidate < spec.min) return `Valor mínimo aceito: ${spec.min}.`;
    if (spec.max !== undefined && candidate > spec.max) return `Valor máximo aceito: ${spec.max}.`;
    return null;
  });

  return {
    text,
    value: parsed,
    error,
    visibleError: computed(() => (touchedValue() ? error() : null)),
    dirty: computed(() => text().trim() !== initial().trim()),
    touched: touchedValue.asReadonly(),
    loaded: loadedValue.asReadonly(),
    touch: () => touchedValue.set(true),
    reset: (value: number | null) => {
      const next = value === null ? '' : String(value);
      initial.set(next);
      text.set(next);
      touchedValue.set(false);
      loadedValue.set(value !== null);
    },
  };
}

export function textField(spec: TextFieldSpec = {}): TextFieldState {
  const text = signal('');
  const initial = signal('');
  const touchedValue = signal(false);
  const loadedValue = signal(false);

  const parsed = computed<string | null>(() => {
    const raw = text().trim();
    return raw.length > 0 ? raw : null;
  });

  const error = computed<string | null>(() => {
    const raw = text().trim();
    if (raw.length === 0) return spec.required === true ? 'Informe um valor.' : null;
    if (spec.maxLength !== undefined && raw.length > spec.maxLength) {
      return `Limite de ${spec.maxLength} caracteres.`;
    }
    if (spec.pattern !== undefined && !spec.pattern.test(raw)) {
      return spec.patternMessage ?? 'Formato inválido.';
    }
    return null;
  });

  return {
    text,
    value: parsed,
    error,
    visibleError: computed(() => (touchedValue() ? error() : null)),
    dirty: computed(() => text().trim() !== initial().trim()),
    touched: touchedValue.asReadonly(),
    loaded: loadedValue.asReadonly(),
    touch: () => touchedValue.set(true),
    reset: (value: string | null) => {
      const next = value ?? '';
      initial.set(next);
      text.set(next);
      touchedValue.set(false);
      loadedValue.set(value !== null);
    },
  };
}

export function choiceField<T extends string>(
  allowed: readonly T[],
  spec: { required?: boolean } = {},
): ChoiceFieldState<T> {
  const text = signal('');
  const initial = signal('');
  const touchedValue = signal(false);
  const loadedValue = signal(false);

  const parsed = computed<T | null>(() => {
    const raw = text().trim();
    if (raw.length === 0) return null;
    return allowed.find((candidate) => candidate === raw) ?? null;
  });

  const error = computed<string | null>(() => {
    const raw = text().trim();
    if (raw.length === 0) return spec.required === true ? 'Selecione uma opção.' : null;
    return parsed() === null ? 'Opção fora do conjunto aceito.' : null;
  });

  return {
    text,
    value: parsed,
    error,
    visibleError: computed(() => (touchedValue() ? error() : null)),
    dirty: computed(() => text().trim() !== initial().trim()),
    touched: touchedValue.asReadonly(),
    loaded: loadedValue.asReadonly(),
    touch: () => touchedValue.set(true),
    reset: (value: T | null) => {
      const next = value ?? '';
      initial.set(next);
      text.set(next);
      touchedValue.set(false);
      loadedValue.set(value !== null);
    },
  };
}

export function toggleField(): ToggleFieldState {
  const checked = signal(false);
  const initial = signal(false);
  const touchedValue = signal(false);
  const loadedValue = signal(false);
  const dirty = computed(() => checked() !== initial());

  return {
    checked,
    value: computed(() => (loadedValue() || dirty() ? checked() : null)),
    error: computed(() => null),
    visibleError: computed(() => null),
    dirty,
    touched: touchedValue.asReadonly(),
    loaded: loadedValue.asReadonly(),
    touch: () => touchedValue.set(true),
    reset: (value: boolean | null) => {
      const next = value ?? false;
      initial.set(next);
      checked.set(next);
      touchedValue.set(false);
      loadedValue.set(value !== null);
    },
  };
}

export function fieldGroup(fields: readonly FieldState<unknown>[]): FieldGroupState {
  return {
    valid: computed(() => fields.every((field) => field.error() === null)),
    dirty: computed(() => fields.some((field) => field.dirty())),
    touchAll: () => {
      for (const field of fields) field.touch();
    },
  };
}

export function readControlValue(event: Event): string {
  const target = event.target;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return target.value;
  }
  return '';
}

export function absenceHint(loaded: boolean, hint: string): string {
  return loaded ? hint : `${hint} · ${ABSENT}`;
}
