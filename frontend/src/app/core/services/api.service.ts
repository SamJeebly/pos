import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  ApiResponse,
  AuthUser,
  Company,
  DashboardSummary,
  Outlet,
  PaginatedResult,
  PermissionModule,
  Rider,
  Role,
  UserRef,
} from '../models/odms.models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly base = environment.apiBaseUrl;

  constructor(private http: HttpClient) {}

  private buildParams(paramsObj?: Record<string, any>): HttpParams {
    let params = new HttpParams();
    if (!paramsObj) {
      return params;
    }
    Object.entries(paramsObj).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') {
        params = params.set(key, String(value));
      }
    });
    return params;
  }

  // Dashboard
  getDashboardSummary(): Observable<DashboardSummary> {
    return this.http
      .get<ApiResponse<DashboardSummary>>(`${this.base}/dashboard/summary`)
      .pipe(map((r) => r.data));
  }

  // Companies (Super Admin)
  getCompanies(params?: Record<string, any>): Observable<PaginatedResult<Company>> {
    return this.http
      .get<ApiResponse<PaginatedResult<Company>>>(`${this.base}/companies`, { params: this.buildParams(params) })
      .pipe(map((r) => r.data));
  }

  getCompany(id: number): Observable<Company> {
    return this.http.get<ApiResponse<Company>>(`${this.base}/companies/${id}`).pipe(map((r) => r.data));
  }

  createCompany(payload: Record<string, any>): Observable<{ company: Company; company_admin: AuthUser }> {
    return this.http
      .post<ApiResponse<{ company: Company; company_admin: AuthUser }>>(`${this.base}/companies`, payload)
      .pipe(map((r) => r.data));
  }

  updateCompany(id: number, payload: Record<string, any>): Observable<Company> {
    return this.http.patch<ApiResponse<Company>>(`${this.base}/companies/${id}`, payload).pipe(map((r) => r.data));
  }

  toggleCompanyStatus(id: number, isActive?: boolean): Observable<Company> {
    const body = typeof isActive === 'boolean' ? { is_active: isActive } : {};
    return this.http
      .patch<ApiResponse<Company>>(`${this.base}/companies/${id}/status`, body)
      .pipe(map((r) => r.data));
  }

  // Permissions & Roles
  getPermissionCatalogue(): Observable<PermissionModule[]> {
    return this.http
      .get<ApiResponse<{ modules: PermissionModule[] }>>(`${this.base}/permissions`)
      .pipe(map((r) => r.data.modules));
  }

  getRoles(params?: Record<string, any>): Observable<PaginatedResult<Role>> {
    return this.http
      .get<ApiResponse<PaginatedResult<Role>>>(`${this.base}/roles`, { params: this.buildParams(params) })
      .pipe(map((r) => r.data));
  }

  createRole(payload: Record<string, any>): Observable<Role> {
    return this.http.post<ApiResponse<Role>>(`${this.base}/roles`, payload).pipe(map((r) => r.data));
  }

  updateRole(id: number, payload: Record<string, any>): Observable<Role> {
    return this.http.patch<ApiResponse<Role>>(`${this.base}/roles/${id}`, payload).pipe(map((r) => r.data));
  }

  toggleRoleStatus(id: number, isActive?: boolean): Observable<Role> {
    const body = typeof isActive === 'boolean' ? { is_active: isActive } : {};
    return this.http.patch<ApiResponse<Role>>(`${this.base}/roles/${id}/status`, body).pipe(map((r) => r.data));
  }

  // Users
  getUsers(params?: Record<string, any>): Observable<PaginatedResult<AuthUser>> {
    return this.http
      .get<ApiResponse<PaginatedResult<AuthUser>>>(`${this.base}/users`, { params: this.buildParams(params) })
      .pipe(map((r) => r.data));
  }

  getManagers(excludeUserId?: number | null): Observable<UserRef[]> {
    return this.http
      .get<ApiResponse<{ items: UserRef[] }>>(`${this.base}/users/managers`, {
        params: this.buildParams({ exclude_user_id: excludeUserId }),
      })
      .pipe(map((r) => r.data.items));
  }

  createUser(payload: Record<string, any>): Observable<AuthUser> {
    return this.http.post<ApiResponse<AuthUser>>(`${this.base}/users`, payload).pipe(map((r) => r.data));
  }

  updateUser(id: number, payload: Record<string, any>): Observable<AuthUser> {
    return this.http.patch<ApiResponse<AuthUser>>(`${this.base}/users/${id}`, payload).pipe(map((r) => r.data));
  }

  toggleUserStatus(id: number, isActive?: boolean): Observable<AuthUser> {
    const body = typeof isActive === 'boolean' ? { is_active: isActive } : {};
    return this.http.patch<ApiResponse<AuthUser>>(`${this.base}/users/${id}/status`, body).pipe(map((r) => r.data));
  }

  updateUserOutlets(id: number, outletIds: number[]): Observable<AuthUser> {
    return this.http
      .put<ApiResponse<AuthUser>>(`${this.base}/users/${id}/outlets`, { outlet_ids: outletIds })
      .pipe(map((r) => r.data));
  }

  // Outlets
  getOutlets(params?: Record<string, any>): Observable<PaginatedResult<Outlet>> {
    return this.http
      .get<ApiResponse<PaginatedResult<Outlet>>>(`${this.base}/outlets`, { params: this.buildParams(params) })
      .pipe(map((r) => r.data));
  }

  createOutlet(payload: Record<string, any>): Observable<Outlet> {
    return this.http.post<ApiResponse<Outlet>>(`${this.base}/outlets`, payload).pipe(map((r) => r.data));
  }

  updateOutlet(id: number, payload: Record<string, any>): Observable<Outlet> {
    return this.http.patch<ApiResponse<Outlet>>(`${this.base}/outlets/${id}`, payload).pipe(map((r) => r.data));
  }

  toggleOutletStatus(id: number, isActive?: boolean): Observable<Outlet> {
    const body = typeof isActive === 'boolean' ? { is_active: isActive } : {};
    return this.http
      .patch<ApiResponse<Outlet>>(`${this.base}/outlets/${id}/status`, body)
      .pipe(map((r) => r.data));
  }

  assignOutletManagers(id: number, managerIds: number[]): Observable<Outlet> {
    return this.http
      .put<ApiResponse<Outlet>>(`${this.base}/outlets/${id}/managers`, { manager_ids: managerIds })
      .pipe(map((r) => r.data));
  }

  // Riders
  getRiders(params?: Record<string, any>): Observable<PaginatedResult<Rider>> {
    return this.http
      .get<ApiResponse<PaginatedResult<Rider>>>(`${this.base}/riders`, { params: this.buildParams(params) })
      .pipe(map((r) => r.data));
  }

  createRider(payload: Record<string, any>): Observable<Rider> {
    return this.http.post<ApiResponse<Rider>>(`${this.base}/riders`, payload).pipe(map((r) => r.data));
  }

  updateRider(id: number, payload: Record<string, any>): Observable<Rider> {
    return this.http.patch<ApiResponse<Rider>>(`${this.base}/riders/${id}`, payload).pipe(map((r) => r.data));
  }

  toggleRiderStatus(id: number, isActive?: boolean): Observable<Rider> {
    const body = typeof isActive === 'boolean' ? { is_active: isActive } : {};
    return this.http
      .patch<ApiResponse<Rider>>(`${this.base}/riders/${id}/status`, body)
      .pipe(map((r) => r.data));
  }

  updateRiderOutlets(id: number, outletIds: number[]): Observable<Rider> {
    return this.http
      .put<ApiResponse<Rider>>(`${this.base}/riders/${id}/outlets`, { outlet_ids: outletIds })
      .pipe(map((r) => r.data));
  }
}
