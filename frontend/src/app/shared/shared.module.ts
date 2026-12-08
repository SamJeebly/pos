import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';

import { HasPermissionDirective } from './directives/has-permission.directive';
import { PhoneInputDirective } from './directives/phone-input.directive';
import { RiderCategoryPipe } from './pipes/rider-category.pipe';
import { InitialsPipe } from './pipes/initials.pipe';
import { PaginationComponent } from './components/pagination/pagination.component';
import { StatusBadgeComponent } from './components/status-badge/status-badge.component';
import { EmptyStateComponent } from './components/empty-state/empty-state.component';
import { ToastContainerComponent } from './components/toast-container/toast-container.component';
import { PermissionMatrixComponent } from './components/permission-matrix/permission-matrix.component';
import { OutletSelectorComponent } from './components/outlet-selector/outlet-selector.component';
import { ConfirmModalComponent } from './components/confirm-modal/confirm-modal.component';
import { DrawerComponent } from './components/drawer/drawer.component';
import { FilterDropdownComponent } from './components/filter-dropdown/filter-dropdown.component';
import { FieldErrorComponent } from './components/field-error/field-error.component';
import {
  CommonTableComponent,
  TableCellDirective,
} from './components/common-table/common-table.component';

const DECLARATIONS = [
  HasPermissionDirective,
  PhoneInputDirective,
  TableCellDirective,
  RiderCategoryPipe,
  InitialsPipe,
  PaginationComponent,
  StatusBadgeComponent,
  EmptyStateComponent,
  ToastContainerComponent,
  PermissionMatrixComponent,
  OutletSelectorComponent,
  ConfirmModalComponent,
  DrawerComponent,
  FilterDropdownComponent,
  FieldErrorComponent,
  CommonTableComponent,
];

@NgModule({
  declarations: DECLARATIONS,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  exports: [CommonModule, FormsModule, ReactiveFormsModule, ...DECLARATIONS],
})
export class SharedModule {}
