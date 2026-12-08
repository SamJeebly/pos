import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { AuthGuard } from './core/guards/auth.guard';
import { GuestGuard } from './core/guards/guest.guard';
import { SuperAdminGuard } from './core/guards/super-admin.guard';
import { PermissionGuard } from './core/guards/permission.guard';
import { ShellComponent } from './layout/shell/shell.component';

const routes: Routes = [
  {
    path: 'login',
    canActivate: [GuestGuard],
    loadChildren: () => import('./features/auth/auth.module').then((m) => m.AuthModule),
  },
  {
    path: 'register',
    canActivate: [GuestGuard],
    loadChildren: () => import('./features/auth/register.module').then((m) => m.RegisterModule),
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [AuthGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        data: { breadcrumb: 'Dashboard', icon: 'bi-grid-1x2-fill' },
        loadChildren: () =>
          import('./features/dashboard/dashboard.module').then((m) => m.DashboardModule),
      },
      {
        path: 'companies',
        canActivate: [SuperAdminGuard],
        data: { breadcrumb: 'Companies', icon: 'bi-buildings-fill' },
        loadChildren: () =>
          import('./features/companies/companies.module').then((m) => m.CompaniesModule),
      },
      {
        path: 'roles',
        canActivate: [PermissionGuard],
        data: {
          breadcrumb: 'Roles & Permissions',
          icon: 'bi-shield-lock-fill',
          permissions: ['role.view'],
          companyUserOnly: true,
        },
        loadChildren: () => import('./features/roles/roles.module').then((m) => m.RolesModule),
      },
      {
        path: 'users',
        canActivate: [PermissionGuard],
        data: {
          breadcrumb: 'Users',
          icon: 'bi-people-fill',
          permissions: ['user.view'],
          companyUserOnly: true,
        },
        loadChildren: () => import('./features/users/users.module').then((m) => m.UsersModule),
      },
      {
        path: 'outlets',
        canActivate: [PermissionGuard],
        data: {
          breadcrumb: 'Outlets',
          icon: 'bi-shop-window',
          permissions: ['outlet.view'],
          companyUserOnly: true,
        },
        loadChildren: () =>
          import('./features/outlets/outlets.module').then((m) => m.OutletsModule),
      },
      {
        path: 'riders',
        canActivate: [PermissionGuard],
        data: {
          breadcrumb: 'Riders',
          icon: 'bi-bicycle',
          permissions: ['rider.view'],
          companyUserOnly: true,
        },
        loadChildren: () => import('./features/riders/riders.module').then((m) => m.RidersModule),
      },
    ],
  },
  { path: '**', redirectTo: 'dashboard' },
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule],
})
export class AppRoutingModule {}
