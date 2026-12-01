import { CanDeactivateFn, Routes } from '@angular/router';
import { adminGuard, homeGuard, studentGuard } from './auth';

/** Pages with unsaved edits implement dirty(); leaving them asks first. */
export const unsavedGuard: CanDeactivateFn<{ dirty(): boolean }> = (c) =>
  !c.dirty() || confirm('Leave without saving? Your changes will be lost.');

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/login').then((m) => m.Login) },
  { path: 'register', loadComponent: () => import('./pages/register').then((m) => m.Register) },
  { path: 'me', canActivate: [studentGuard], loadComponent: () => import('./pages/me').then((m) => m.Me) },
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () => import('./admin/shell').then((m) => m.Shell),
    children: [
      { path: '', loadComponent: () => import('./admin/day').then((m) => m.Day) },
      { path: 'book', loadComponent: () => import('./admin/book').then((m) => m.Book), canDeactivate: [unsavedGuard] },
      { path: 'book/:id', loadComponent: () => import('./admin/book').then((m) => m.Book), canDeactivate: [unsavedGuard] },
      { path: 'classes', loadComponent: () => import('./admin/classes').then((m) => m.Classes), canDeactivate: [unsavedGuard] },
      { path: 'classes/:id', loadComponent: () => import('./admin/class-detail').then((m) => m.ClassDetail), canDeactivate: [unsavedGuard] },
      { path: 'customers', loadComponent: () => import('./admin/customers').then((m) => m.Customers) },
      { path: 'customers/:id', loadComponent: () => import('./admin/customer-detail').then((m) => m.CustomerDetail), canDeactivate: [unsavedGuard] },
    ],
  },
  { path: '', pathMatch: 'full', canActivate: [homeGuard], children: [] },
  { path: '**', redirectTo: '' },
];
