import { Route } from '@angular/router';
import { posAuthGuard } from './auth-guard';
import { Login } from './login/login';
import { PosTerminal } from './pos-terminal/pos-terminal';

export const appRoutes: Route[] = [
  { path: 'login', component: Login },
  {
    path: 'pos',
    component: PosTerminal,
    canActivate: [posAuthGuard],
  },
  { path: '', pathMatch: 'full', redirectTo: 'pos' },
];
