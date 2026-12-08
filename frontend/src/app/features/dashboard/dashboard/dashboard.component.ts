import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subject, catchError, finalize, of, takeUntil } from 'rxjs';

import { AuthUser, DashboardSummary } from '../../../core/models/odms.models';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { extractApiError } from '../../../core/interceptors/auth.interceptor';
import { CommonTableColumn } from '../../../shared/components/common-table/common-table.component';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
})
export class DashboardComponent implements OnInit, OnDestroy {
  user: AuthUser | null = null;
  summary: DashboardSummary | null = null;
  loading = true;
  error = '';

  recentCompanyColumns: CommonTableColumn[] = [
    { key: 'name', label: 'Company' },
    { key: 'code', label: 'Code' },
    { key: 'user_count', label: 'Users', align: 'center' },
    { key: 'outlet_count', label: 'Outlets', align: 'center' },
    { key: 'rider_count', label: 'Riders', align: 'center' },
    { key: 'status', label: 'Status', align: 'right' },
  ];

  private readonly destroy$ = new Subject<void>();

  constructor(private api: ApiService, private authService: AuthService) {}

  ngOnInit(): void {
    this.authService.currentUser$.pipe(takeUntil(this.destroy$)).subscribe((u) => (this.user = u));
    this.loadSummary();
  }

  loadSummary(): void {
    this.loading = true;
    this.error = '';
    this.api
      .getDashboardSummary()
      .pipe(
        takeUntil(this.destroy$),
        catchError((err) => {
          this.error = extractApiError(err, 'Failed to load dashboard summary.');
          return of(null);
        }),
        finalize(() => (this.loading = false))
      )
      .subscribe((data) => {
        this.summary = data;
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
