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
import { riderOutletConditionalValidator } from '../../../core/validators/custom-validators';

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

  showModal = false;
  editingRider: Rider | null = null;
  viewingRider: Rider | null = null;
  form: FormGroup;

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
        name: ['', [Validators.required, Validators.maxLength(150)]],
        phone: ['', [Validators.required, Validators.maxLength(30)]],
        email: ['', [Validators.email]],
        vehicle_type: ['Motorbike'],
        vehicle_number: [''],
        category: ['OPEN', [Validators.required]],
        outlet_ids: [[] as number[]],
      },
      { validators: [riderOutletConditionalValidator()] }
    );
  }

  get isOutletLinkedSelected(): boolean {
    return this.form.get('category')?.value === 'OUTLET_LINKED';
  }

  ngOnInit(): void {
    this.api
      .getOutlets({ per_page: 100 })
      .pipe(catchError(() => of(null)), takeUntil(this.destroy$))
      .subscribe((res) => {
        if (res) {
          this.outlets = res.items;
        }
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

  openCreateModal(): void {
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
    this.showModal = true;
  }

  openEditModal(rider: Rider): void {
    this.editingRider = rider;
    this.formError = '';
    this.form.reset({
      name: rider.name,
      phone: rider.phone,
      email: rider.email || '',
      vehicle_type: rider.vehicle_type || '',
      vehicle_number: rider.vehicle_number || '',
      category: rider.category,
      outlet_ids: [...(rider.outlet_ids || [])],
    });
    this.showModal = true;
  }

  openViewModal(rider: Rider): void {
    this.viewingRider = rider;
  }

  closeViewModal(): void {
    this.viewingRider = null;
  }

  closeModal(): void {
    this.showModal = false;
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
      name: v.name,
      phone: v.phone,
      email: v.email,
      vehicle_type: v.vehicle_type,
      vehicle_number: v.vehicle_number,
      category: v.category,
      outlet_ids: v.category === 'OUTLET_LINKED' ? v.outlet_ids : [],
    };

    const req$ = this.editingRider
      ? this.api.updateRider(this.editingRider.id, payload)
      : this.api.createRider(payload);

    req$.pipe(finalize(() => (this.saving = false))).subscribe({
      next: () => {
        this.toast.success(this.editingRider ? 'Rider updated successfully.' : 'Rider registered successfully.');
        this.showModal = false;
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
