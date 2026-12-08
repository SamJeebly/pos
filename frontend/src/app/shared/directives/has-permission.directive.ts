import { Directive, Input, OnDestroy, TemplateRef, ViewContainerRef } from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { PermissionService } from '../../core/services/permission.service';

@Directive({ selector: '[appHasPermission]' })
export class HasPermissionDirective implements OnDestroy {
  private requiredPermissions: string[] = [];
  private hasView = false;
  private readonly destroy$ = new Subject<void>();

  constructor(
    private templateRef: TemplateRef<any>,
    private viewContainer: ViewContainerRef,
    private permissionService: PermissionService,
    private authService: AuthService
  ) {
    this.authService.currentUser$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.updateView();
    });
  }

  @Input()
  set appHasPermission(val: string | string[]) {
    this.requiredPermissions = Array.isArray(val) ? val : [val];
    this.updateView();
  }

  private updateView(): void {
    const allowed = this.permissionService.hasAnyPermission(this.requiredPermissions);
    if (allowed && !this.hasView) {
      this.viewContainer.createEmbeddedView(this.templateRef);
      this.hasView = true;
    } else if (!allowed && this.hasView) {
      this.viewContainer.clear();
      this.hasView = false;
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
