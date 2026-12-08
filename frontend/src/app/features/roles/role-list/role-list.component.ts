import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormArray, FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import {
  Subject,
  catchError,
  debounceTime,
  distinctUntilChanged,
  finalize,
  of,
  switchMap,
  takeUntil,
} from 'rxjs';

import { PaginationMeta, PermissionModule, Role } from '../../../core/models/odms.models';
import { ApiService } from '../../../core/services/api.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../core/services/toast.service';
import { extractApiError } from '../../../core/interceptors/auth.interceptor';
import {
  minArrayLengthValidator,
  noWhitespaceValidator,
} from '../../../core/validators/custom-validators';
import {
  CommonTableColumn,
  TableSortEvent,
} from '../../../shared/components/common-table/common-table.component';

@Component({
  selector: 'app-role-list',
  templateUrl: './role-list.component.html',
})
export class RoleListComponent implements OnInit, OnDestroy {
  roles: Role[] = [];
  permissionModules: PermissionModule[] = [];
  pagination: PaginationMeta | null = null;
  loading = false;
  saving = false;
  error = '';
  formError = '';

  searchControl = new FormControl('');
  statusFilter = '';
  page = 1;
  perPage = 10;
  sortBy = 'is_system';
  sortDir: 'asc' | 'desc' = 'desc';

  showFormDrawer = false;
  editingRole: Role | null = null;
  viewingRole: Role | null = null;
  form: FormGroup;

  columns: CommonTableColumn[] = [
    { key: 'name', label: 'Role', sortable: true },
    { key: 'type', label: 'Type', sortable: true, sortKey: 'is_system' },
    { key: 'permissions', label: 'Permissions' },
    { key: 'user_count', label: 'Users', align: 'center' },
    { key: 'status', label: 'Status', sortable: true },
    { key: 'actions', label: 'Actions', align: 'right' },
  ];

  private readonly refresh$ = new Subject<void>();
  private readonly destroy$ = new Subject<void>();

  constructor(
    private api: ApiService,
    public permissions: PermissionService,
    private fb: FormBuilder,
    private confirm: ConfirmService,
    private toast: ToastService
  ) {
    this.form = this.fb.group({
      name: ['', [Validators.required, noWhitespaceValidator(), Validators.minLength(2), Validators.maxLength(100)]],
      description: ['', [Validators.maxLength(300)]],
      permissions: this.fb.array([], [minArrayLengthValidator(1)]),
    });
  }

  get permissionsArray(): FormArray {
    return this.form.get('permissions') as FormArray;
  }

  get selectedPermissions(): string[] {
    return this.permissionsArray.value as string[];
  }

  get activeFilterCount(): number {
    return this.statusFilter ? 1 : 0;
  }

  ngOnInit(): void {
    this.loadPermissionCatalogue();

    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => {
        this.page = 1;
        this.refresh$.next();
      });

    this.refresh$
      .pipe(
        switchMap(() => {
          this.loading = true;
          this.error = '';
          return this.api
            .getRoles({
              search: this.searchControl.value || '',
              status: this.statusFilter,
              page: this.page,
              per_page: this.perPage,
              sort_by: this.sortBy,
              sort_dir: this.sortDir,
            })
            .pipe(
              catchError((err) => {
                this.error = extractApiError(err, 'Failed to load roles.');
                return of(null);
              }),
              finalize(() => (this.loading = false))
            );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((res) => {
        if (res) {
          this.roles = res.items;
          this.pagination = res.pagination;
        }
      });

    this.refresh$.next();
  }

  private loadPermissionCatalogue(): void {
    this.api
      .getPermissionCatalogue()
      .pipe(
        catchError(() => of([])),
        takeUntil(this.destroy$)
      )
      .subscribe((mods) => (this.permissionModules = mods));
  }

  setPermissionsFormArray(codes: string[], markTouched = true): void {
    this.permissionsArray.clear();
    codes.forEach((code) => this.permissionsArray.push(new FormControl(code)));
    if (markTouched) {
      this.permissionsArray.markAsTouched();
      this.permissionsArray.markAsDirty();
    }
    this.permissionsArray.updateValueAndValidity();
  }

  openCreateDrawer(): void {
    if (this.permissionModules.length === 0) {
      this.loadPermissionCatalogue();
    }
    this.viewingRole = null;
    this.editingRole = null;
    this.formError = '';
    this.form.reset({ name: '', description: '' });
    this.setPermissionsFormArray([], false);
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.showFormDrawer = true;
  }

  openEditDrawer(role: Role): void {
    if (role.is_system) {
      this.openViewDrawer(role);
      return;
    }
    if (this.permissionModules.length === 0) {
      this.loadPermissionCatalogue();
    }
    this.viewingRole = null;
    this.editingRole = role;
    this.formError = '';
    this.form.reset({ name: role.name, description: role.description || '' });
    this.setPermissionsFormArray(role.permissions || [], false);
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.showFormDrawer = true;
  }

  openViewDrawer(role: Role): void {
    if (this.permissionModules.length === 0) {
      this.loadPermissionCatalogue();
    }
    this.showFormDrawer = false;
    this.viewingRole = role;
  }

  closeViewDrawer(): void {
    this.viewingRole = null;
  }

  closeFormDrawer(): void {
    this.showFormDrawer = false;
  }

  getGroupedPermissions(role: Role): { label: string; items: { code: string; label: string }[] }[] {
    const granted = new Set(role.permissions || []);
    const groups = this.permissionModules
      .map((mod) => ({
        label: mod.label,
        items: mod.permissions
          .filter((p) => granted.has(p.code))
          .map((p) => ({ code: p.code, label: p.label })),
      }))
      .filter((g) => g.items.length > 0);

    if (groups.length === 0 && role.permissions.length > 0) {
      return [
        {
          label: 'Granted Permissions',
          items: role.permissions.map((code) => ({ code, label: code })),
        },
      ];
    }
    return groups;
  }

  save(): void {
    if (this.editingRole?.is_system) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.permissionsArray.markAsTouched();
      return;
    }

    this.saving = true;
    this.formError = '';
    const payload = {
      name: this.form.value.name.trim(),
      description: this.form.value.description?.trim() || '',
      permissions: this.selectedPermissions,
    };

    const req$ = this.editingRole
      ? this.api.updateRole(this.editingRole.id, payload)
      : this.api.createRole(payload);

    req$.pipe(finalize(() => (this.saving = false))).subscribe({
      next: () => {
        this.toast.success(this.editingRole ? 'Custom role updated.' : 'Custom role created.');
        this.showFormDrawer = false;
        this.refresh$.next();
      },
      error: (err) => {
        this.formError = extractApiError(err, 'Failed to save role.');
      },
    });
  }

  toggleStatus(role: Role, event?: Event): void {
    event?.preventDefault();
    if (role.is_system) return;
    const nextState = !role.is_active;
    this.confirm
      .open({
        title: nextState ? 'Activate Role?' : 'Deactivate Role?',
        message: nextState
          ? `Activate custom role "${role.name}"?`
          : `Deactivate "${role.name}"? Users assigned this role will lose access until reactivated.`,
        confirmText: nextState ? 'Activate' : 'Deactivate',
        variant: nextState ? 'success' : 'danger',
        icon: nextState ? 'bi-check-circle-fill' : 'bi-slash-circle-fill',
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.api.toggleRoleStatus(role.id, nextState).subscribe({
          next: (updated) => {
            this.toast.success(`Role ${updated.is_active ? 'activated' : 'deactivated'}.`);
            this.refresh$.next();
          },
          error: (err) => this.toast.error(extractApiError(err, 'Failed to update role status.')),
        });
      });
  }

  onFilterChange(): void {
    this.page = 1;
    this.refresh$.next();
  }

  resetFilters(): void {
    this.statusFilter = '';
    this.page = 1;
    this.refresh$.next();
  }

  onSortChange(ev: TableSortEvent): void {
    this.sortBy = ev.sortBy;
    this.sortDir = ev.sortDir;
    this.page = 1;
    this.refresh$.next();
  }

  onPageChange(nextPage: number): void {
    this.page = nextPage;
    this.refresh$.next();
  }

  onPerPageChange(nextSize: number): void {
    this.perPage = nextSize;
    this.page = 1;
    this.refresh$.next();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
