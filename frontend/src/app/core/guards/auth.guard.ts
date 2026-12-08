import { Injectable } from '@angular/core';
import { CanActivate, Router, UrlTree } from '@angular/router';
import { Observable, map, of } from 'rxjs';
import { AuthService } from '../services/auth.service';

@Injectable({ providedIn: 'root' })
export class AuthGuard implements CanActivate {
  constructor(private authService: AuthService, private router: Router) {}

  canActivate(): Observable<boolean | UrlTree> {
    if (!this.authService.isAuthenticated()) {
      return of(this.router.createUrlTree(['/login']));
    }
    if (this.authService.currentUser) {
      return of(true);
    }
    return this.authService.fetchCurrentUser().pipe(
      map((user) => (user ? true : this.router.createUrlTree(['/login'])))
    );
  }
}
