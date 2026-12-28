import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { AuthService } from './auth.service';

export const HUB_LOGIN_PATH = '/hub/entrar';

export const hubAuthGuard: CanActivateFn = (
  _route,
  routerState,
): Observable<boolean | UrlTree> => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth.ensureChecked().pipe(
    map((state): boolean | UrlTree => {
      if (state === 'anonymous') {
        return router.createUrlTree([HUB_LOGIN_PATH], {
          queryParams: { returnUrl: routerState.url },
        });
      }
      return true;
    }),
  );
};
