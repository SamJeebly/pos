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
import {
  codeValidator,
  noWhitespaceValidator,
  phoneNumberValidator,
} from '../../../core/validators/custom-validators';
import {
  CommonTableColumn,
  TableSortEvent,
} from '../../../shared/components/common-table/common-table.component';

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

  showFormDrawer = false;
  editingOutlet: Outlet | null = null;
  viewingOutlet: Outlet | null = null;
  form: FormGroup;

  showManagersDrawer = false;
  selectedOutletForManagers: Outlet | null = null;
  selectedManagerIds: number[] = [];
  savingManagers = false;

  columns: CommonTableColumn[] = [
    { key: 'name', label: 'Outlet', sortable: true },
    { key: 'code', label: 'Code', sortable: true },
    { key: 'city', label: 'City & Phone', sortable: true },
    { key: 'managers', label: 'Managers' },
    { key: 'rider_count', label: 'Riders', align: 'center' },
    { key: 'status', label: 'Status', sortable: true },
    { key: 'actions', label: 'Actions', align: 'right' },
  ];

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
      name: ['', [Validators.required, noWhitespaceValidator(), Validators.minLength(2), Validators.maxLength(150)]],
      code: ['', [codeValidator(2, 30)]],
      city: ['', [noWhitespaceValidator(), Validators.minLength(2), Validators.maxLength(100)]],
      phone: ['', [phoneNumberValidator()]],
      address: ['', [Validators.maxLength(300)]],
    });
  }

  get activeFilterCount(): number {
    return this.statusFilter ? 1 : 0;
  }

  ngOnInit(): void {
    this.currentUser = this.authService.currentUser;

    if (this.permissions.hasPermission('outlet.assign_manager')) {
      this.api
        .getUsers({ per_page: 100, status: 'active' })
        .pipe(catchError(() => of(null)), takeUntil(this.destroy$))
        .subscribe((res) => {
          if (res) this.companyUsers = res.items;
        });
    }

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

  openCreateDrawer(): void {
    this.viewingOutlet = null;
    this.showManagersDrawer = false;
    this.editingOutlet = null;
    this.formError = '';
    this.form.reset({ name: '', code: '', city: '', phone: '', address: '' });
    this.showFormDrawer = true;
  }

  openEditDrawer(outlet: Outlet): void {
    this.viewingOutlet = null;
    this.showManagersDrawer = false;
    this.editingOutlet = outlet;
    this.formError = '';
    this.form.reset({
      name: outlet.name,
      code: outlet.code || '',
      city: outlet.city || '',
      phone: outlet.phone || '',
      address: outlet.address || '',
    });
    this.showFormDrawer = true;
  }

  openViewDrawer(outlet: Outlet): void {
    this.showFormDrawer = false;
    this.showManagersDrawer = false;
    this.viewingOutlet = outlet;
  }

  closeViewDrawer(): void {
    this.viewingOutlet = null;
  }

  closeFormDrawer(): void {
    this.showFormDrawer = false;
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.saving = true;
    this.formError = '';
    const v = this.form.value;
    const payload = {
      name: v.name.trim(),
      code: v.code?.trim() || '',
      city: v.city?.trim() || '',
      phone: v.phone?.trim() || '',
      address: v.address?.trim() || '',
    };

    const req$ = this.editingOutlet
      ? this.api.updateOutlet(this.editingOutlet.id, payload)
      : this.api.createOutlet(payload);

    req$.pipe(finalize(() => (this.saving = false))).subscribe({
      next: () => {
        this.toast.success(this.editingOutlet ? 'Outlet updated.' : 'Outlet created.');
        this.showFormDrawer = false;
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

  openManagersDrawer(outlet: Outlet): void {
    this.showFormDrawer = false;
    this.viewingOutlet = null;
    this.selectedOutletForManagers = outlet;
    this.selectedManagerIds = [...(outlet.manager_ids || [])];
    this.showManagersDrawer = true;
  }

  isManagerSelected(userId: number): boolean {
    return this.selectedManagerIds.includes(userId);
  }

  toggleManagerSelection(userId: number): void {
    this.selectedManagerIds = this.isManagerSelected(userId)
      ? this.selectedManagerIds.filter((id) => id !== userId)
      : [...this.selectedManagerIds, userId];
  }

  saveManagers(): void {
    if (!this.selectedOutletForManagers) return;
    this.savingManagers = true;
    this.api
      .assignOutletManagers(this.selectedOutletForManagers.id, this.selectedManagerIds)
      .pipe(finalize(() => (this.savingManagers = false)))
      .subscribe({
        next: () => {
          this.toast.success('Outlet managers updated.');
          this.showManagersDrawer = false;
          this.refresh$.next();
        },
        error: (err) => this.toast.error(extractApiError(err, 'Failed to update outlet managers.')),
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
