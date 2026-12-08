import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormControl, FormGroup, Validators } from '@angular/forms';
import {
  Observable,
  Subject,
  catchError,
  debounceTime,
  distinctUntilChanged,
  finalize,
  of,
  switchMap,
  takeUntil,
} from 'rxjs';

import { Company, PaginationMeta } from '../../../core/models/odms.models';
import { ApiService } from '../../../core/services/api.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ToastService } from '../../../core/services/toast.service';
import { extractApiError } from '../../../core/interceptors/auth.interceptor';

@Component({
  selector: 'app-company-list',
  templateUrl: './company-list.component.html',
})
export class CompanyListComponent implements OnInit, OnDestroy {
  companies: Company[] = [];
  pagination: PaginationMeta | null = null;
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
  editingCompany: Company | null = null;
  viewingCompany: Company | null = null;
  form: FormGroup;

  private readonly refresh$ = new Subject<void>();
  private readonly destroy$ = new Subject<void>();

  constructor(
    private api: ApiService,
    private fb: FormBuilder,
    private confirm: ConfirmService,
    private toast: ToastService
  ) {
    this.form = this.buildForm();
  }

  ngOnInit(): void {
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
            .getCompanies({
              search: this.searchControl.value || '',
              status: this.statusFilter,
              page: this.page,
              per_page: this.perPage,
              sort_by: this.sortBy,
              sort_dir: this.sortDir,
            })
            .pipe(
              catchError((err) => {
                this.error = extractApiError(err, 'Failed to load companies.');
                return of(null);
              }),
              finalize(() => (this.loading = false))
            );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((res) => {
        if (res) {
          this.companies = res.items;
          this.pagination = res.pagination;
        }
      });

    this.refresh$.next();
  }

  private buildForm(): FormGroup {
    return this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(150)]],
      code: ['', [Validators.maxLength(50)]],
      email: ['', [Validators.email]],
      phone: [''],
      address: [''],
      admin_name: ['', [Validators.required]],
      admin_email: ['', [Validators.required, Validators.email]],
      admin_password: ['', [Validators.required, Validators.minLength(6)]],
      admin_phone: [''],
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

  openCreateModal(): void {
    this.editingCompany = null;
    this.formError = '';
    this.form.reset();
    this.setAdminValidators(true);
    this.showModal = true;
  }

  openEditModal(company: Company): void {
    this.editingCompany = company;
    this.formError = '';
    this.form.reset({
      name: company.name,
      code: company.code,
      email: company.email || '',
      phone: company.phone || '',
      address: company.address || '',
    });
    this.setAdminValidators(false);
    this.showModal = true;
  }

  openViewModal(company: Company): void {
    this.viewingCompany = company;
  }

  closeViewModal(): void {
    this.viewingCompany = null;
  }

  closeModal(): void {
    this.showModal = false;
  }

  private setAdminValidators(required: boolean): void {
    const adminName = this.form.get('admin_name');
    const adminEmail = this.form.get('admin_email');
    const adminPassword = this.form.get('admin_password');
    if (required) {
      adminName?.setValidators([Validators.required]);
      adminEmail?.setValidators([Validators.required, Validators.email]);
      adminPassword?.setValidators([Validators.required, Validators.minLength(6)]);
    } else {
      adminName?.clearValidators();
      adminEmail?.clearValidators();
      adminPassword?.clearValidators();
    }
    adminName?.updateValueAndValidity();
    adminEmail?.updateValueAndValidity();
    adminPassword?.updateValueAndValidity();
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving = true;
    this.formError = '';
    const v = this.form.value;

    const req$: Observable<unknown> = this.editingCompany
      ? this.api.updateCompany(this.editingCompany.id, {
          name: v.name,
          code: v.code,
          email: v.email,
          phone: v.phone,
          address: v.address,
        })
      : this.api.createCompany({
          name: v.name,
          code: v.code,
          email: v.email,
          phone: v.phone,
          address: v.address,
          admin_name: v.admin_name,
          admin_email: v.admin_email,
          admin_password: v.admin_password,
          admin_phone: v.admin_phone,
        });

    req$.pipe(finalize(() => (this.saving = false))).subscribe({
      next: () => {
        this.toast.success(
          this.editingCompany
            ? 'Company updated successfully.'
            : 'Company and initial Company Admin provisioned atomically!'
        );
        this.showModal = false;
        this.refresh$.next();
      },
      error: (err) => {
        this.formError = extractApiError(err, 'Failed to save company.');
      },
    });
  }

  toggleStatus(company: Company, event?: Event): void {
    event?.preventDefault();
    const nextState = !company.is_active;
    this.confirm
      .open({
        title: nextState ? 'Activate Company?' : 'Deactivate Company?',
        message: nextState
          ? `Activate "${company.name}" so its users can access the platform?`
          : `Deactivate "${company.name}"? Active users under this company will be blocked from logging in.`,
        confirmText: nextState ? 'Activate' : 'Deactivate',
        variant: nextState ? 'success' : 'danger',
        icon: nextState ? 'bi-check-circle-fill' : 'bi-slash-circle-fill',
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.api.toggleCompanyStatus(company.id, nextState).subscribe({
          next: (updated) => {
            this.toast.success(`Company ${updated.is_active ? 'activated' : 'deactivated'}.`);
            this.refresh$.next();
          },
          error: (err) => this.toast.error(extractApiError(err, 'Failed to update status.')),
        });
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
