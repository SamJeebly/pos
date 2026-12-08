import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, catchError, map, of, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ApiResponse, AuthUser, LoginResponse } from '../models/odms.models';

const TOKEN_KEY = 'odms_access_token';
const USER_KEY = 'odms_current_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly apiUrl = `${environment.apiBaseUrl}/auth`;
  private readonly currentUserSubject = new BehaviorSubject<AuthUser | null>(this.readStoredUser());
  readonly currentUser$ = this.currentUserSubject.asObservable();

  constructor(private http: HttpClient, private router: Router) {}

  get currentUser(): AuthUser | null {
    return this.currentUserSubject.value;
  }

  get token(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  isAuthenticated(): boolean {
    return !!this.token;
  }

  login(email: string, password: string): Observable<AuthUser> {
    return this.http
      .post<ApiResponse<LoginResponse>>(`${this.apiUrl}/login`, { email, password })
      .pipe(
        map((res) => res.data),
        tap((data) => {
          localStorage.setItem(TOKEN_KEY, data.access_token);
          localStorage.setItem(USER_KEY, JSON.stringify(data.user));
          this.currentUserSubject.next(data.user);
        }),
        map((data) => data.user)
      );
  }

  register(payload: {
    company_name: string;
    company_code?: string;
    name: string;
    email: string;
    phone?: string;
    password: string;
  }): Observable<AuthUser> {
    return this.http
      .post<ApiResponse<LoginResponse>>(`${this.apiUrl}/register`, payload)
      .pipe(
        map((res) => res.data),
        tap((data) => {
          localStorage.setItem(TOKEN_KEY, data.access_token);
          localStorage.setItem(USER_KEY, JSON.stringify(data.user));
          this.currentUserSubject.next(data.user);
        }),
        map((data) => data.user)
      );
  }

  fetchCurrentUser(): Observable<AuthUser | null> {
    if (!this.token) {
      this.clearSession();
      return of(null);
    }
    return this.http.get<ApiResponse<AuthUser>>(`${this.apiUrl}/me`).pipe(
      map((res) => res.data),
      tap((user) => {
        localStorage.setItem(USER_KEY, JSON.stringify(user));
        this.currentUserSubject.next(user);
      }),
      catchError(() => {
        this.clearSession();
        return of(null);
      })
    );
  }

  updateProfile(payload: { name: string; phone?: string }): Observable<AuthUser> {
    return this.http.patch<ApiResponse<AuthUser>>(`${this.apiUrl}/profile`, payload).pipe(
      map((res) => res.data),
      tap((user) => {
        localStorage.setItem(USER_KEY, JSON.stringify(user));
        this.currentUserSubject.next(user);
      })
    );
  }

  uploadAvatar(file: File): Observable<AuthUser> {
    const formData = new FormData();
    formData.append('avatar', file);
    return this.http.post<ApiResponse<AuthUser>>(`${this.apiUrl}/profile/avatar`, formData).pipe(
      map((res) => res.data),
      tap((user) => {
        localStorage.setItem(USER_KEY, JSON.stringify(user));
        this.currentUserSubject.next(user);
      })
    );
  }

  changePassword(currentPassword: string, newPassword: string): Observable<boolean> {
    return this.http
      .post<ApiResponse<{ password_changed: boolean }>>(`${this.apiUrl}/change-password`, {
        current_password: currentPassword,
        new_password: newPassword,
      })
      .pipe(map((res) => !!res.data?.password_changed));
  }

  getAvatarUrl(user: AuthUser | null | undefined): string | null {
    if (!user?.avatar_url) {
      return null;
    }
    if (user.avatar_url.startsWith('http')) {
      return user.avatar_url;
    }
    const apiOrigin = environment.apiBaseUrl.replace(/\/api\/?$/, '');
    return `${apiOrigin}${user.avatar_url}`;
  }

  logout(): void {
    const hasToken = !!this.token;
    if (hasToken) {
      this.http.post(`${this.apiUrl}/logout`, {}).pipe(catchError(() => of(null))).subscribe();
    }
    this.clearSession();
    this.router.navigate(['/login']);
  }

  clearSession(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.currentUserSubject.next(null);
  }

  private readStoredUser(): AuthUser | null {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
      return null;
    }
  }
}
