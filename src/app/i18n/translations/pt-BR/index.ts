import { TranslationCatalog } from '../../locale.model';
import { aquiles } from './aquiles';
import { common } from './common';
import { echo } from './echo';
import { flux } from './flux';
import { grid } from './grid';
import { horsepass } from './horsepass';
import { hub } from './hub';
import { notFound } from './not-found';
import { orbit } from './orbit';
import { paper } from './paper';

export const ptBR: TranslationCatalog = {
  ...common,
  ...hub,
  ...flux,
  ...echo,
  ...notFound,
  ...paper,
  ...grid,
  ...orbit,
  ...aquiles,
  ...horsepass,
};
