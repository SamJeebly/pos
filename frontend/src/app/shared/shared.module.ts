import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';

import { HasPermissionDirective } from './directives/has-permission.directive';
import { RiderCategoryPipe } from './pipes/rider-category.pipe';
import { InitialsPipe } from './pipes/initials.pipe';
import { PaginationComponent } from './components/pagination/pagination.component';
import { StatusBadgeComponent } from './components/status-badge/status-badge.component';
import { EmptyStateComponent } from './components/empty-state/empty-state.component';
import { ToastContainerComponent } from './components/toast-container/toast-container.component';
import { PermissionMatrixComponent } from './components/permission-matrix/permission-matrix.component';
import { OutletSelectorComponent } from './components/outlet-selector/outlet-selector.component';
import { ConfirmModalComponent } from './components/confirm-modal/confirm-modal.component';

const DECLARATIONS = [
  HasPermissionDirective,
  RiderCategoryPipe,
  InitialsPipe,
  PaginationComponent,
  StatusBadgeComponent,
  EmptyStateComponent,
  ToastContainerComponent,
  PermissionMatrixComponent,
  OutletSelectorComponent,
  ConfirmModalComponent,
];

@NgModule({
  declarations: DECLARATIONS,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  exports: [CommonModule, FormsModule, ReactiveFormsModule, ...DECLARATIONS],
})
export class SharedModule {}
