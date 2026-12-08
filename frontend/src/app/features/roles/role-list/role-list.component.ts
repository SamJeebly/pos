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
import { minArrayLengthValidator } from '../../../core/validators/custom-validators';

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

  showModal = false;
  editingRole: Role | null = null;
  form: FormGroup;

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
      name: ['', [Validators.required, Validators.maxLength(100)]],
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

  ngOnInit(): void {
    this.api
      .getPermissionCatalogue()
      .pipe(takeUntil(this.destroy$))
      .subscribe((mods) => (this.permissionModules = mods));

    this.searchControl.valueChanges
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntil(this.destroy$))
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

  setPermissionsFormArray(codes: string[]): void {
    this.permissionsArray.clear();
    codes.forEach((code) => this.permissionsArray.push(new FormControl(code)));
    this.permissionsArray.markAsTouched();
    this.permissionsArray.updateValueAndValidity();
  }

  openCreateModal(): void {
    this.editingRole = null;
    this.formError = '';
    this.form.reset({ name: '', description: '' });
    this.setPermissionsFormArray([]);
    this.showModal = true;
  }

  openEditModal(role: Role): void {
    this.editingRole = role;
    this.formError = '';
    this.form.patchValue({ name: role.name, description: role.description || '' });
    this.setPermissionsFormArray(role.permissions || []);
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
  }

  save(): void {
    if (this.editingRole?.is_system) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving = true;
    this.formError = '';
    const payload = {
      name: this.form.value.name,
      description: this.form.value.description,
      permissions: this.selectedPermissions,
    };

    const req$ = this.editingRole
      ? this.api.updateRole(this.editingRole.id, payload)
      : this.api.createRole(payload);

    req$.pipe(finalize(() => (this.saving = false))).subscribe({
      next: () => {
        this.toast.success(this.editingRole ? 'Custom role updated.' : 'Custom role created.');
        this.showModal = false;
        this.refresh$.next();
      },
      error: (err) => {
        this.formError = extractApiError(err, 'Failed to save role.');
      },
    });
  }

  toggleStatus(role: Role, event?: Event): void {
    event?.preventDefault();
    if (role.is_system) {
      return;
    }
    const nextState = !role.is_active;
    this.confirm
      .open({
        title: nextState ? 'Activate Role?' : 'Deactivate Role?',
        message: nextState
          ? `Activate custom role "${role.name}"?`
          : `Deactivate custom role "${role.name}"? Users with this role will lose access until reactivated.`,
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

  onStatusFilterChange(): void {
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

  toggleSort(column: string): void {
    if (this.sortBy === column) {
      this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortBy = column;
      this.sortDir = 'asc';
    }
    this.page = 1;
    this.refresh$.next();
  }

  getSortIcon(column: string): string {
    if (this.sortBy !== column) return 'bi-arrow-down-up text-muted opacity-50';
    return this.sortDir === 'asc' ? 'bi-sort-up text-primary' : 'bi-sort-down text-primary';
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
