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

import { AuthUser, Outlet, PaginationMeta } from '../../../core/models/odms.models';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../core/services/toast.service';
import { extractApiError } from '../../../core/interceptors/auth.interceptor';

@Component({
  selector: 'app-outlet-list',
  templateUrl: './outlet-list.component.html',
})
export class OutletListComponent implements OnInit, OnDestroy {
  outlets: Outlet[] = [];
  companyUsers: AuthUser[] = [];
  pagination: PaginationMeta | null = null;
  currentUser: AuthUser | null = null;

  loading = false;
  saving = false;
  error = '';
  formError = '';

  searchControl = new FormControl('');
  statusFilter = '';
  page = 1;
  perPage = 10;
  sortBy = 'created_at';
  sortDir: 'asc' | 'desc' = 'desc';

  showModal = false;
  editingOutlet: Outlet | null = null;
  viewingOutlet: Outlet | null = null;
  form: FormGroup;

  showManagersModal = false;
  selectedOutletForManagers: Outlet | null = null;
  selectedManagerIds: number[] = [];
  savingManagers = false;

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
      code: ['', [Validators.maxLength(50)]],
      city: [''],
      phone: [''],
      address: [''],
    });
  }

  ngOnInit(): void {
    this.currentUser = this.authService.currentUser;

    if (this.permissions.hasPermission('outlet.assign_manager')) {
      this.api
        .getUsers({ per_page: 100, status: 'active' })
        .pipe(catchError(() => of(null)), takeUntil(this.destroy$))
        .subscribe((res) => {
          if (res) {
            this.companyUsers = res.items;
          }
        });
    }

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
            .getOutlets({
              search: this.searchControl.value || '',
              status: this.statusFilter,
              page: this.page,
              per_page: this.perPage,
              sort_by: this.sortBy,
              sort_dir: this.sortDir,
            })
            .pipe(
              catchError((err) => {
                this.error = extractApiError(err, 'Failed to load outlets.');
                return of(null);
              }),
              finalize(() => (this.loading = false))
            );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((res) => {
        if (res) {
          this.outlets = res.items;
          this.pagination = res.pagination;
        }
      });

    this.refresh$.next();
  }

  openCreateModal(): void {
    this.editingOutlet = null;
    this.formError = '';
    this.form.reset({ name: '', code: '', city: '', phone: '', address: '' });
    this.showModal = true;
  }

  openEditModal(outlet: Outlet): void {
    this.editingOutlet = outlet;
    this.formError = '';
    this.form.reset({
      name: outlet.name,
      code: outlet.code || '',
      city: outlet.city || '',
      phone: outlet.phone || '',
      address: outlet.address || '',
    });
    this.showModal = true;
  }

  openViewModal(outlet: Outlet): void {
    this.viewingOutlet = outlet;
  }

  closeViewModal(): void {
    this.viewingOutlet = null;
  }

  closeModal(): void {
    this.showModal = false;
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving = true;
    this.formError = '';
    const req$ = this.editingOutlet
      ? this.api.updateOutlet(this.editingOutlet.id, this.form.value)
      : this.api.createOutlet(this.form.value);

    req$.pipe(finalize(() => (this.saving = false))).subscribe({
      next: () => {
        this.toast.success(this.editingOutlet ? 'Outlet updated.' : 'Outlet created.');
        this.showModal = false;
        this.refresh$.next();
      },
      error: (err) => {
        this.formError = extractApiError(err, 'Failed to save outlet.');
      },
    });
  }

  toggleStatus(outlet: Outlet, event?: Event): void {
    event?.preventDefault();
    const nextState = !outlet.is_active;
    this.confirm
      .open({
        title: nextState ? 'Activate Outlet?' : 'Deactivate Outlet?',
        message: nextState
          ? `Activate outlet "${outlet.name}"?`
          : `Deactivate outlet "${outlet.name}"?`,
        confirmText: nextState ? 'Activate' : 'Deactivate',
        variant: nextState ? 'success' : 'danger',
        icon: nextState ? 'bi-check-circle-fill' : 'bi-slash-circle-fill',
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.api.toggleOutletStatus(outlet.id, nextState).subscribe({
          next: (updated) => {
            this.toast.success(`Outlet ${updated.is_active ? 'activated' : 'deactivated'}.`);
            this.refresh$.next();
          },
          error: (err) => this.toast.error(extractApiError(err, 'Failed to update outlet status.')),
        });
      });
  }

  openManagersModal(outlet: Outlet): void {
    this.selectedOutletForManagers = outlet;
    this.selectedManagerIds = [...(outlet.manager_ids || [])];
    this.showManagersModal = true;
  }

  isManagerSelected(userId: number): boolean {
    return this.selectedManagerIds.includes(userId);
  }

  toggleManagerSelection(userId: number): void {
    if (this.isManagerSelected(userId)) {
      this.selectedManagerIds = this.selectedManagerIds.filter((id) => id !== userId);
    } else {
      this.selectedManagerIds = [...this.selectedManagerIds, userId];
    }
  }

  saveManagers(): void {
    if (!this.selectedOutletForManagers) {
      return;
    }
    this.savingManagers = true;
    this.api
      .assignOutletManagers(this.selectedOutletForManagers.id, this.selectedManagerIds)
      .pipe(finalize(() => (this.savingManagers = false)))
      .subscribe({
        next: () => {
          this.toast.success('Outlet manager assignments updated.');
          this.showManagersModal = false;
          this.refresh$.next();
        },
        error: (err) => this.toast.error(extractApiError(err, 'Failed to update outlet managers.')),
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
