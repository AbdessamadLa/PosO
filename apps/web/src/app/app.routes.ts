import { Route } from '@angular/router';
import { AdminRoles } from './admin/admin-roles';
import { AdminUsers } from './admin/admin-users';
import { CatalogProducts } from './catalog/catalog-products';
import { InventoryStock } from './inventory/inventory-stock';
import { LicensingStatus } from './licensing/licensing-status';
import { DailySales } from './reports/daily-sales';
import { ReceiptView } from './receipts/receipt-view';
import { SalesHistory } from './sales/sales-history';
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
      { path: 'products', component: CatalogProducts },
      { path: 'sales', component: SalesHistory },
      { path: 'reports/daily-sales', component: DailySales },
      { path: 'receipts/:saleId', component: ReceiptView },
      { path: 'inventory', component: InventoryStock },
      { path: 'licensing', component: LicensingStatus },
    ],
  },
  { path: '', pathMatch: 'full', redirectTo: 'admin' },
];
