import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivate, Router, UrlTree } from '@angular/router';
import { PermissionService } from '../services/permission.service';
import { ToastService } from '../services/toast.service';

@Injectable({ providedIn: 'root' })
export class PermissionGuard implements CanActivate {
  constructor(
    private permissionService: PermissionService,
    private router: Router,
    private toast: ToastService
  ) {}

  canActivate(route: ActivatedRouteSnapshot): boolean | UrlTree {
    const required: string[] = route.data?.['permissions'] || [];
    const blockSuperAdmin = !!route.data?.['companyUserOnly'];

    if (blockSuperAdmin && this.permissionService.isSuperAdmin()) {
      this.toast.info('Switch to a Company Admin or company user account to manage company modules.');
      return this.router.createUrlTree(['/companies']);
    }

    if (this.permissionService.hasAnyPermission(required)) {
      return true;
    }

    this.toast.error('You do not have permission to view this module.', 'Access Denied');
    return this.router.createUrlTree(['/dashboard']);
  }
}
