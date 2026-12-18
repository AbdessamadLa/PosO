import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { AuthClientService } from 'auth-client';

/** Keeps the POS terminal behind a persisted tenant session. */
export const posAuthGuard: CanActivateFn = () => {
  const auth = inject(AuthClientService);
  const router = inject(Router);
  return auth.session() ? true : router.createUrlTree(['/login']);
};
