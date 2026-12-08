import { Injectable } from '@angular/core';
import { CanActivate, Router, UrlTree } from '@angular/router';
import { PermissionService } from '../services/permission.service';
import { ToastService } from '../services/toast.service';

@Injectable({ providedIn: 'root' })
export class SuperAdminGuard implements CanActivate {
  constructor(
    private permissions: PermissionService,
    private router: Router,
    private toast: ToastService
  ) {}

  canActivate(): boolean | UrlTree {
    if (this.permissions.isSuperAdmin()) {
      return true;
    }
    this.toast.error('Only Super Admin users can access Company Management.', 'Access Denied');
    return this.router.createUrlTree(['/dashboard']);
  }
}
