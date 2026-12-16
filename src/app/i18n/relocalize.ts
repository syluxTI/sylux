import { effect } from '@angular/core';
import { I18nService } from './i18n.service';

export function onLocaleChange(i18n: I18nService, run: () => void): void {
  let first = true;
  effect((onCleanup) => {
    i18n.locale();
    if (first) {
      first = false;
      return;
    }
    const handle = setTimeout(run, 0);
    onCleanup(() => clearTimeout(handle));
  });
}
