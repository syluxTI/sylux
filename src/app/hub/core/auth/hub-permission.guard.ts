import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { AuthService } from './auth.service';

export const PERMISSION_ENFORCEMENT_OWNER = 'backend';
export const PERMISSION_GUARD_SCOPE = 'interface-only';

const ALLOW_WHILE_SESSION_IS_NOT_KNOWN = true;
const FALLBACK_PATH = '/hub/dashboard';

export function hubPermission(permission: string): CanActivateFn {
  return (): Observable<boolean | UrlTree> => {
    const auth = inject(AuthService);
    const router = inject(Router);

    return auth.ensureChecked().pipe(
      map((state): boolean | UrlTree => {
        if (state !== 'authenticated') return ALLOW_WHILE_SESSION_IS_NOT_KNOWN;
        if (auth.can(permission)) return true;
        return router.createUrlTree([FALLBACK_PATH]);
      }),
    );
  };
}
