import { Injectable } from '@angular/core';
import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
} from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, throwError } from 'rxjs';

import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';

@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  constructor(
    private authService: AuthService,
    private router: Router,
    private toast: ToastService
  ) {}

  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    const token = this.authService.token;
    const authReq = token
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

    return next.handle(authReq).pipe(
      catchError((error: HttpErrorResponse) => {
        const isLoginRequest = req.url.includes('/auth/login');
        if (error.status === 401 && !isLoginRequest) {
          this.authService.clearSession();
          this.toast.warning('Your session expired. Please sign in again.', 'Session Expired');
          this.router.navigate(['/login']);
        }
        return throwError(() => error);
      })
    );
  }
}

export function extractApiError(err: any, fallback = 'Something went wrong. Please try again.'): string {
  if (!err) {
    return fallback;
  }
  const body = err.error;
  if (body?.error?.details && typeof body.error.details === 'object') {
    const firstDetail = Object.values(body.error.details)[0];
    if (typeof firstDetail === 'string' && firstDetail.trim()) {
      return firstDetail;
    }
  }
  if (typeof body?.message === 'string' && body.message.trim()) {
    return body.message;
  }
  if (typeof err.message === 'string' && err.message.trim()) {
    return err.message;
  }
  return fallback;
}
