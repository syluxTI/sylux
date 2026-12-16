import { TranslationCatalog } from '../../locale.model';
import { enUS } from '../en-US';
import { overrides } from './overrides';

export const enGB: TranslationCatalog = {
  ...enUS,
  ...overrides,
};
