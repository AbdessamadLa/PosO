import { Route } from '@angular/router';
import { AdminRoles } from './admin/admin-roles';
import { AdminUsers } from './admin/admin-users';
import { authGuard } from './auth-guard';
import { Login } from './login/login';

export const appRoutes: Route[] = [
  { path: 'login', component: Login },
  {
    path: 'admin',
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'users' },
      { path: 'users', component: AdminUsers },
      { path: 'roles', component: AdminRoles },
    ],
  },
  { path: '', pathMatch: 'full', redirectTo: 'admin' },
];
