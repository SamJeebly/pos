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
import {
  codeValidator,
  noWhitespaceValidator,
  phoneNumberValidator,
  strictEmailValidator,
} from '../../../core/validators/custom-validators';
import {
  CommonTableColumn,
  TableSortEvent,
} from '../../../shared/components/common-table/common-table.component';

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

  showFormDrawer = false;
  editingCompany: Company | null = null;
  viewingCompany: Company | null = null;
  showAdminPwd = false;
  form: FormGroup;

  columns: CommonTableColumn[] = [
    { key: 'name', label: 'Company', sortable: true },
    { key: 'code', label: 'Code', sortable: true },
    { key: 'email', label: 'Contact', sortable: true },
    { key: 'resources', label: 'Resources' },
    { key: 'status', label: 'Status', sortable: true },
    { key: 'actions', label: 'Actions', align: 'right' },
  ];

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

  get activeFilterCount(): number {
    return this.statusFilter ? 1 : 0;
  }

  ngOnInit(): void {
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
      name: ['', [Validators.required, noWhitespaceValidator(), Validators.minLength(2), Validators.maxLength(150)]],
      code: ['', [codeValidator(2, 30)]],
      email: ['', [strictEmailValidator(), Validators.maxLength(150)]],
      phone: ['', [phoneNumberValidator()]],
      address: ['', [Validators.maxLength(300)]],
      admin_name: ['', [Validators.required, noWhitespaceValidator(), Validators.minLength(2), Validators.maxLength(150)]],
      admin_email: ['', [Validators.required, strictEmailValidator(), Validators.maxLength(150)]],
      admin_password: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(64)]],
      admin_phone: ['', [phoneNumberValidator()]],
    });
  }

  openCreateDrawer(): void {
    this.viewingCompany = null;
    this.editingCompany = null;
    this.formError = '';
    this.showAdminPwd = false;
    this.form.reset();
    this.setAdminValidators(true);
    this.showFormDrawer = true;
  }

  openEditDrawer(company: Company): void {
    this.viewingCompany = null;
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
    this.showFormDrawer = true;
  }

  openViewDrawer(company: Company): void {
    this.showFormDrawer = false;
    this.viewingCompany = company;
    this.api
      .getCompany(company.id)
      .pipe(catchError(() => of(null)), takeUntil(this.destroy$))
      .subscribe((full) => {
        if (full && this.viewingCompany?.id === full.id) {
          this.viewingCompany = full;
        }
      });
  }

  closeViewDrawer(): void {
    this.viewingCompany = null;
  }

  closeFormDrawer(): void {
    this.showFormDrawer = false;
  }

  private setAdminValidators(required: boolean): void {
    const adminName = this.form.get('admin_name');
    const adminEmail = this.form.get('admin_email');
    const adminPassword = this.form.get('admin_password');
    const adminPhone = this.form.get('admin_phone');
    if (required) {
      adminName?.setValidators([Validators.required, noWhitespaceValidator(), Validators.minLength(2), Validators.maxLength(150)]);
      adminEmail?.setValidators([Validators.required, strictEmailValidator(), Validators.maxLength(150)]);
      adminPassword?.setValidators([Validators.required, Validators.minLength(6), Validators.maxLength(64)]);
      adminPhone?.setValidators([phoneNumberValidator()]);
    } else {
      adminName?.clearValidators();
      adminEmail?.clearValidators();
      adminPassword?.clearValidators();
      adminPhone?.clearValidators();
    }
    adminName?.updateValueAndValidity();
    adminEmail?.updateValueAndValidity();
    adminPassword?.updateValueAndValidity();
    adminPhone?.updateValueAndValidity();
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
          name: v.name.trim(),
          code: v.code?.trim() || undefined,
          email: v.email?.trim() || '',
          phone: v.phone?.trim() || '',
          address: v.address?.trim() || '',
        })
      : this.api.createCompany({
          name: v.name.trim(),
          code: v.code?.trim() || '',
          email: v.email?.trim() || '',
          phone: v.phone?.trim() || '',
          address: v.address?.trim() || '',
          admin_name: v.admin_name.trim(),
          admin_email: v.admin_email.trim(),
          admin_password: v.admin_password,
          admin_phone: v.admin_phone?.trim() || '',
        });

    req$.pipe(finalize(() => (this.saving = false))).subscribe({
      next: () => {
        this.toast.success(
          this.editingCompany
            ? 'Company updated successfully.'
            : 'Company and initial Company Admin created!'
        );
        this.showFormDrawer = false;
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
          : `Deactivate "${company.name}"? Active users under this company will be blocked from signing in.`,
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
