import { Injectable } from '@angular/core';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class PermissionService {
  constructor(private authService: AuthService) {}

  isSuperAdmin(): boolean {
    return !!this.authService.currentUser?.is_super_admin;
  }

  isCompanyAdmin(): boolean {
    return !!this.authService.currentUser?.is_company_admin;
  }

  hasPermission(permission: string): boolean {
    const user = this.authService.currentUser;
    if (!user) {
      return false;
    }
    if (user.is_super_admin) {
      return true;
    }
    return Array.isArray(user.permissions) && user.permissions.includes(permission);
  }

  hasAnyPermission(permissions: string[]): boolean {
    if (!permissions || permissions.length === 0) {
      return true;
    }
    return permissions.some((perm) => this.hasPermission(perm));
  }
}
