import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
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

import {
  AuthUser,
  Outlet,
  PaginationMeta,
  Role,
  UserRef,
} from '../../../core/models/odms.models';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../core/services/toast.service';
import { extractApiError } from '../../../core/interceptors/auth.interceptor';
import { notSelfManagerValidator } from '../../../core/validators/custom-validators';

@Component({
  selector: 'app-user-list',
  templateUrl: './user-list.component.html',
})
export class UserListComponent implements OnInit, OnDestroy {
  users: AuthUser[] = [];
  roles: Role[] = [];
  managers: UserRef[] = [];
  outlets: Outlet[] = [];
  pagination: PaginationMeta | null = null;
  currentUser: AuthUser | null = null;

  loading = false;
  saving = false;
  error = '';
  formError = '';

  searchControl = new FormControl('');
  roleFilter = '';
  statusFilter = '';
  page = 1;
  perPage = 10;
  sortBy = 'created_at';
  sortDir: 'asc' | 'desc' = 'desc';

  showModal = false;
  editingUser: AuthUser | null = null;
  viewingUser: AuthUser | null = null;
  form: FormGroup;

  private readonly refresh$ = new Subject<void>();
  private readonly destroy$ = new Subject<void>();

  constructor(
    private api: ApiService,
    private authService: AuthService,
    public permissions: PermissionService,
    private confirm: ConfirmService,
    private fb: FormBuilder,
    private toast: ToastService
  ) {
    this.form = this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(150)]],
      email: ['', [Validators.required, Validators.email]],
      phone: [''],
      password: ['', [Validators.required, Validators.minLength(6)]],
      role_id: ['', [Validators.required]],
      manager_id: ['', [notSelfManagerValidator(() => this.editingUser?.id ?? null)]],
      outlet_ids: [[] as number[]],
    });
  }

  ngOnInit(): void {
    this.currentUser = this.authService.currentUser;
    this.loadLookups();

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
            .getUsers({
              search: this.searchControl.value || '',
              role_id: this.roleFilter,
              status: this.statusFilter,
              page: this.page,
              per_page: this.perPage,
              sort_by: this.sortBy,
              sort_dir: this.sortDir,
            })
            .pipe(
              catchError((err) => {
                this.error = extractApiError(err, 'Failed to load users.');
                return of(null);
              }),
              finalize(() => (this.loading = false))
            );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((res) => {
        if (res) {
          this.users = res.items;
          this.pagination = res.pagination;
        }
      });

    this.refresh$.next();
  }

  private loadLookups(): void {
    this.api
      .getRoles({ per_page: 100, status: 'active' })
      .pipe(catchError(() => of(null)), takeUntil(this.destroy$))
      .subscribe((res) => {
        if (res) {
          this.roles = res.items;
        }
      });

    this.api
      .getOutlets({ per_page: 100 })
      .pipe(catchError(() => of(null)), takeUntil(this.destroy$))
      .subscribe((res) => {
        if (res) {
          this.outlets = res.items;
        }
      });
  }

  private loadManagers(excludeUserId?: number | null): void {
    this.api
      .getManagers(excludeUserId)
      .pipe(catchError(() => of([])), takeUntil(this.destroy$))
      .subscribe((items) => (this.managers = items));
  }

  openCreateModal(): void {
    this.editingUser = null;
    this.formError = '';
    this.form.reset({ name: '', email: '', phone: '', password: '', role_id: '', manager_id: '', outlet_ids: [] });
    this.form.get('password')?.setValidators([Validators.required, Validators.minLength(6)]);
    this.form.get('password')?.updateValueAndValidity();
    this.loadManagers(null);
    this.showModal = true;
  }

  openEditModal(user: AuthUser): void {
    this.editingUser = user;
    this.formError = '';
    this.form.reset({
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      password: '',
      role_id: user.role_id,
      manager_id: user.manager_id ?? '',
      outlet_ids: [...(user.outlet_ids || [])],
    });
    this.form.get('password')?.setValidators([Validators.minLength(6)]);
    this.form.get('password')?.updateValueAndValidity();
    this.loadManagers(user.id);
    this.showModal = true;
  }

  openViewModal(user: AuthUser): void {
    this.viewingUser = user;
  }

  closeViewModal(): void {
    this.viewingUser = null;
  }

  closeModal(): void {
    this.showModal = false;
  }

  onOutletIdsChange(ids: number[]): void {
    this.form.patchValue({ outlet_ids: ids });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving = true;
    this.formError = '';
    const v = this.form.value;
    const payload: Record<string, any> = {
      name: v.name,
      email: v.email,
      phone: v.phone,
      role_id: Number(v.role_id),
      manager_id: v.manager_id ? Number(v.manager_id) : null,
      outlet_ids: v.outlet_ids || [],
    };
    if (v.password) {
      payload['password'] = v.password;
    }

    const req$ = this.editingUser
      ? this.api.updateUser(this.editingUser.id, payload)
      : this.api.createUser(payload);

    req$.pipe(finalize(() => (this.saving = false))).subscribe({
      next: () => {
        this.toast.success(this.editingUser ? 'User updated successfully.' : 'User created successfully.');
        this.showModal = false;
        this.refresh$.next();
      },
      error: (err) => {
        this.formError = extractApiError(err, 'Failed to save user.');
      },
    });
  }

  toggleStatus(user: AuthUser, event?: Event): void {
    event?.preventDefault();
    const nextState = !user.is_active;
    this.confirm
      .open({
        title: nextState ? 'Activate User?' : 'Deactivate User?',
        message: nextState
          ? `Activate "${user.name}" so they can sign in?`
          : `Deactivate "${user.name}"? They will no longer be able to access the workspace.`,
        confirmText: nextState ? 'Activate' : 'Deactivate',
        variant: nextState ? 'success' : 'danger',
        icon: nextState ? 'bi-person-check-fill' : 'bi-person-slash',
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.api.toggleUserStatus(user.id, nextState).subscribe({
          next: (updated) => {
            this.toast.success(`User ${updated.is_active ? 'activated' : 'deactivated'}.`);
            this.refresh$.next();
          },
          error: (err) => this.toast.error(extractApiError(err, 'Failed to update status.')),
        });
      });
  }

  onFilterChange(): void {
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
