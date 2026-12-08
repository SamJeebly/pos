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

import { Outlet, PaginationMeta, Rider } from '../../../core/models/odms.models';
import { ApiService } from '../../../core/services/api.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { PermissionService } from '../../../core/services/permission.service';
import { ToastService } from '../../../core/services/toast.service';
import { extractApiError } from '../../../core/interceptors/auth.interceptor';
import {
  noWhitespaceValidator,
  phoneNumberValidator,
  riderOutletConditionalValidator,
  strictEmailValidator,
  vehicleNumberValidator,
} from '../../../core/validators/custom-validators';
import {
  CommonTableColumn,
  TableSortEvent,
} from '../../../shared/components/common-table/common-table.component';

@Component({
  selector: 'app-rider-list',
  templateUrl: './rider-list.component.html',
})
export class RiderListComponent implements OnInit, OnDestroy {
  riders: Rider[] = [];
  outlets: Outlet[] = [];
  pagination: PaginationMeta | null = null;

  loading = false;
  saving = false;
  error = '';
  formError = '';

  searchControl = new FormControl('');
  categoryFilter = '';
  outletFilter = '';
  statusFilter = '';
  page = 1;
  perPage = 10;
  sortBy = 'created_at';
  sortDir: 'asc' | 'desc' = 'desc';

  showFormDrawer = false;
  editingRider: Rider | null = null;
  viewingRider: Rider | null = null;
  form: FormGroup;

  columns: CommonTableColumn[] = [
    { key: 'name', label: 'Rider', sortable: true },
    { key: 'vehicle_type', label: 'Vehicle', sortable: true },
    { key: 'category', label: 'Category', sortable: true },
    { key: 'outlets', label: 'Mapped Outlets' },
    { key: 'status', label: 'Status', sortable: true },
    { key: 'actions', label: 'Actions', align: 'right' },
  ];

  private readonly refresh$ = new Subject<void>();
  private readonly destroy$ = new Subject<void>();

  constructor(
    private api: ApiService,
    public permissions: PermissionService,
    private confirm: ConfirmService,
    private fb: FormBuilder,
    private toast: ToastService
  ) {
    this.form = this.fb.group(
      {
        name: ['', [Validators.required, noWhitespaceValidator(), Validators.minLength(2), Validators.maxLength(150)]],
        phone: ['', [Validators.required, phoneNumberValidator()]],
        email: ['', [strictEmailValidator(), Validators.maxLength(150)]],
        vehicle_type: ['Motorbike'],
        vehicle_number: ['', [vehicleNumberValidator()]],
        category: ['OPEN', [Validators.required]],
        outlet_ids: [[] as number[]],
      },
      { validators: [riderOutletConditionalValidator()] }
    );
  }

  get isOutletLinkedSelected(): boolean {
    return this.form.get('category')?.value === 'OUTLET_LINKED';
  }

  get activeFilterCount(): number {
    return (this.categoryFilter ? 1 : 0) + (this.outletFilter ? 1 : 0) + (this.statusFilter ? 1 : 0);
  }

  get selectedOutletFilterName(): string {
    return this.outlets.find((o) => String(o.id) === String(this.outletFilter))?.name || '';
  }

  ngOnInit(): void {
    this.api
      .getOutlets({ per_page: 100 })
      .pipe(catchError(() => of(null)), takeUntil(this.destroy$))
      .subscribe((res) => {
        if (res) this.outlets = res.items;
      });

    this.form
      .get('category')
      ?.valueChanges.pipe(takeUntil(this.destroy$))
      .subscribe((cat) => {
        if (cat === 'OPEN') {
          this.form.patchValue({ outlet_ids: [] }, { emitEvent: false });
        }
        this.form.updateValueAndValidity();
      });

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
            .getRiders({
              search: this.searchControl.value || '',
              category: this.categoryFilter,
              outlet_id: this.outletFilter,
              status: this.statusFilter,
              page: this.page,
              per_page: this.perPage,
              sort_by: this.sortBy,
              sort_dir: this.sortDir,
            })
            .pipe(
              catchError((err) => {
                this.error = extractApiError(err, 'Failed to load riders.');
                return of(null);
              }),
              finalize(() => (this.loading = false))
            );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((res) => {
        if (res) {
          this.riders = res.items;
          this.pagination = res.pagination;
        }
      });

    this.refresh$.next();
  }

  openCreateDrawer(): void {
    this.viewingRider = null;
    this.editingRider = null;
    this.formError = '';
    this.form.reset({
      name: '',
      phone: '',
      email: '',
      vehicle_type: 'Motorbike',
      vehicle_number: '',
      category: 'OPEN',
      outlet_ids: [],
    });
    this.showFormDrawer = true;
  }

  openEditDrawer(rider: Rider): void {
    this.viewingRider = null;
    this.editingRider = rider;
    this.formError = '';
    this.form.reset({
      name: rider.name,
      phone: rider.phone,
      email: rider.email || '',
      vehicle_type: rider.vehicle_type || 'Motorbike',
      vehicle_number: rider.vehicle_number || '',
      category: rider.category,
      outlet_ids: [...(rider.outlet_ids || [])],
    });
    this.showFormDrawer = true;
  }

  openViewDrawer(rider: Rider): void {
    this.showFormDrawer = false;
    this.viewingRider = rider;
  }

  closeViewDrawer(): void {
    this.viewingRider = null;
  }

  closeFormDrawer(): void {
    this.showFormDrawer = false;
  }

  onOutletIdsChange(ids: number[]): void {
    this.form.patchValue({ outlet_ids: ids });
    this.form.get('outlet_ids')?.markAsTouched();
    this.form.updateValueAndValidity();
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
      name: v.name.trim(),
      phone: v.phone.trim(),
      email: v.email?.trim() || '',
      vehicle_type: v.vehicle_type,
      vehicle_number: v.vehicle_number?.trim() || '',
      category: v.category,
      outlet_ids: v.category === 'OUTLET_LINKED' ? v.outlet_ids : [],
    };

    const req$ = this.editingRider
      ? this.api.updateRider(this.editingRider.id, payload)
      : this.api.createRider(payload);

    req$.pipe(finalize(() => (this.saving = false))).subscribe({
      next: () => {
        this.toast.success(this.editingRider ? 'Rider updated.' : 'Rider registered.');
        this.showFormDrawer = false;
        this.refresh$.next();
      },
      error: (err) => {
        this.formError = extractApiError(err, 'Failed to save rider.');
      },
    });
  }

  toggleStatus(rider: Rider, event?: Event): void {
    event?.preventDefault();
    const nextState = !rider.is_active;
    this.confirm
      .open({
        title: nextState ? 'Activate Rider?' : 'Deactivate Rider?',
        message: nextState
          ? `Activate rider "${rider.name}"?`
          : `Deactivate rider "${rider.name}"?`,
        confirmText: nextState ? 'Activate' : 'Deactivate',
        variant: nextState ? 'success' : 'danger',
        icon: nextState ? 'bi-check-circle-fill' : 'bi-slash-circle-fill',
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.api.toggleRiderStatus(rider.id, nextState).subscribe({
          next: (updated) => {
            this.toast.success(`Rider ${updated.is_active ? 'activated' : 'deactivated'}.`);
            this.refresh$.next();
          },
          error: (err) => this.toast.error(extractApiError(err, 'Failed to update rider status.')),
        });
      });
  }

  onFilterChange(): void {
    this.page = 1;
    this.refresh$.next();
  }

  resetFilters(): void {
    this.categoryFilter = '';
    this.outletFilter = '';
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
