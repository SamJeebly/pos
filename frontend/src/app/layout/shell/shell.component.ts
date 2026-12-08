import { Component, HostListener, OnInit } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { Observable, finalize } from 'rxjs';

import { AuthUser } from '../../core/models/odms.models';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { PermissionService } from '../../core/services/permission.service';
import { ThemeService } from '../../core/services/theme.service';
import { ToastService } from '../../core/services/toast.service';
import { extractApiError } from '../../core/interceptors/auth.interceptor';

interface NavItem {
  label: string;
  icon: string;
  route: string;
  visible: () => boolean;
}

function newPasswordMatchValidator(group: AbstractControl): ValidationErrors | null {
  const next = group.get('new_password')?.value;
  const confirm = group.get('confirm_password')?.value;
  if (next && confirm && next !== confirm) {
    return { passwordMismatch: true };
  }
  return null;
}

@Component({
  selector: 'app-shell',
  templateUrl: './shell.component.html',
})
export class ShellComponent implements OnInit {
  sidebarCollapsed = false;
  mobileDrawerOpen = false;
  profileMenuOpen = false;
  themeMenuOpen = false;

  showProfileModal = false;
  showPasswordModal = false;

  profileForm: FormGroup;
  passwordForm: FormGroup;
  savingProfile = false;
  uploadingAvatar = false;
  savingPassword = false;
  profileError = '';
  passwordError = '';
  showCurPwd = false;
  showNewPwd = false;
  showConfPwd = false;

  user$: Observable<AuthUser | null> = this.authService.currentUser$;

  navItems: NavItem[] = [
    {
      label: 'Dashboard',
      icon: 'bi-grid-1x2-fill',
      route: '/dashboard',
      visible: () => true,
    },
    {
      label: 'Companies',
      icon: 'bi-buildings-fill',
      route: '/companies',
      visible: () => this.permissions.isSuperAdmin(),
    },
    {
      label: 'Roles & Permissions',
      icon: 'bi-shield-lock-fill',
      route: '/roles',
      visible: () => !this.permissions.isSuperAdmin() && this.permissions.hasPermission('role.view'),
    },
    {
      label: 'Users',
      icon: 'bi-people-fill',
      route: '/users',
      visible: () => !this.permissions.isSuperAdmin() && this.permissions.hasPermission('user.view'),
    },
    {
      label: 'Outlets',
      icon: 'bi-shop-window',
      route: '/outlets',
      visible: () => !this.permissions.isSuperAdmin() && this.permissions.hasPermission('outlet.view'),
    },
    {
      label: 'Riders',
      icon: 'bi-bicycle',
      route: '/riders',
      visible: () => !this.permissions.isSuperAdmin() && this.permissions.hasPermission('rider.view'),
    },
  ];

  constructor(
    public authService: AuthService,
    public permissions: PermissionService,
    public themeService: ThemeService,
    private confirmService: ConfirmService,
    private toast: ToastService,
    private fb: FormBuilder
  ) {
    this.profileForm = this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(150)]],
      phone: [''],
    });
    this.passwordForm = this.fb.group(
      {
        current_password: ['', [Validators.required]],
        new_password: ['', [Validators.required, Validators.minLength(6)]],
        confirm_password: ['', [Validators.required]],
      },
      { validators: [newPasswordMatchValidator] }
    );
  }

  ngOnInit(): void {
    this.authService.fetchCurrentUser().subscribe();
  }

  @HostListener('document:click')
  closeDropdowns(): void {
    this.profileMenuOpen = false;
    this.themeMenuOpen = false;
  }

  toggleProfileMenu(event: Event): void {
    event.stopPropagation();
    this.themeMenuOpen = false;
    this.profileMenuOpen = !this.profileMenuOpen;
  }

  toggleThemeMenu(event: Event): void {
    event.stopPropagation();
    this.profileMenuOpen = false;
    this.themeMenuOpen = !this.themeMenuOpen;
  }

  onThemeColorPick(hex: string): void {
    this.themeService.applyColor(hex);
  }

  toggleSidebar(): void {
    this.sidebarCollapsed = !this.sidebarCollapsed;
  }

  toggleMobileDrawer(): void {
    this.mobileDrawerOpen = !this.mobileDrawerOpen;
  }

  closeMobileDrawer(): void {
    this.mobileDrawerOpen = false;
  }

  openProfileModal(): void {
    this.profileMenuOpen = false;
    this.profileError = '';
    const u = this.authService.currentUser;
    this.profileForm.reset({
      name: u?.name || '',
      phone: u?.phone || '',
    });
    this.showProfileModal = true;
  }

  saveProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    this.savingProfile = true;
    this.profileError = '';
    this.authService
      .updateProfile(this.profileForm.value)
      .pipe(finalize(() => (this.savingProfile = false)))
      .subscribe({
        next: () => {
          this.toast.success('Profile details updated.');
          this.showProfileModal = false;
        },
        error: (err) => {
          this.profileError = extractApiError(err, 'Failed to update profile.');
        },
      });
  }

  onAvatarSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.profileError = 'Please select a valid image file (PNG, JPG, WEBP, GIF).';
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      this.profileError = 'Image size must be under 4 MB.';
      return;
    }
    this.uploadingAvatar = true;
    this.profileError = '';
    this.authService
      .uploadAvatar(file)
      .pipe(finalize(() => (this.uploadingAvatar = false)))
      .subscribe({
        next: () => {
          this.toast.success('Profile photo updated!');
          input.value = '';
        },
        error: (err) => {
          this.profileError = extractApiError(err, 'Failed to upload profile photo.');
        },
      });
  }

  openPasswordModal(): void {
    this.profileMenuOpen = false;
    this.passwordError = '';
    this.passwordForm.reset();
    this.showCurPwd = false;
    this.showNewPwd = false;
    this.showConfPwd = false;
    this.showPasswordModal = true;
  }

  savePassword(): void {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    this.savingPassword = true;
    this.passwordError = '';
    const { current_password, new_password } = this.passwordForm.value;
    this.authService
      .changePassword(current_password, new_password)
      .pipe(finalize(() => (this.savingPassword = false)))
      .subscribe({
        next: () => {
          this.toast.success('Password changed successfully!');
          this.showPasswordModal = false;
        },
        error: (err) => {
          this.passwordError = extractApiError(err, 'Failed to change password.');
        },
      });
  }

  confirmLogout(): void {
    this.profileMenuOpen = false;
    this.mobileDrawerOpen = false;
    this.confirmService
      .open({
        title: 'Sign Out Confirmation',
        message: 'Are you sure you want to log out of your ODMS workspace?',
        confirmText: 'Yes, Logout',
        cancelText: 'Stay Signed In',
        variant: 'danger',
        icon: 'bi-box-arrow-right',
      })
      .subscribe((confirmed) => {
        if (confirmed) {
          this.authService.logout();
        }
      });
  }
}
