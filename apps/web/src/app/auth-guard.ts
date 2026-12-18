import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { AuthClientService } from 'auth-client';

/** Keeps back-office screens behind a persisted POS session. */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthClientService);
  const router = inject(Router);
  return auth.session() ? true : router.createUrlTree(['/login']);
};
