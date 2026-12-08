import { Component, EventEmitter, Input, Output } from '@angular/core';
import { PermissionModule } from '../../../core/models/odms.models';

@Component({
  selector: 'app-permission-matrix',
  template: `
    <div class="border rounded-3 p-3 bg-light bg-opacity-50">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 mb-3 border-bottom">
        <div class="d-flex align-items-center gap-2">
          <span class="fw-bold text-uppercase text-muted" style="font-size: 0.72rem; letter-spacing: 0.04em;">
            Module Permissions
          </span>
          <span class="odms-pill odms-pill-primary">{{ selectedPermissions.length }} selected</span>
        </div>
        <div class="d-flex gap-1" *ngIf="!disabled">
          <button type="button" class="btn btn-sm btn-soft py-0 px-2" style="font-size: 0.74rem;" (click)="selectAll()">
            Select all
          </button>
          <button type="button" class="btn btn-sm btn-soft py-0 px-2" style="font-size: 0.74rem;" (click)="deselectAll()">
            Clear
          </button>
        </div>
      </div>

      <div *ngIf="modules.length === 0" class="text-center py-3 text-muted small">
        <span class="spinner-border spinner-border-sm me-2 text-primary"></span>Loading permission catalogue...
      </div>

      <div class="row g-2" *ngIf="modules.length > 0">
        <div class="col-md-6" *ngFor="let mod of modules">
          <div class="bg-white border rounded-3 h-100 overflow-hidden">
            <div class="px-3 py-2 bg-light border-bottom d-flex align-items-center justify-content-between">
              <span class="fw-semibold" style="font-size: 0.78rem;">{{ mod.label }}</span>
              <button
                *ngIf="!disabled"
                type="button"
                class="btn btn-link btn-sm p-0 text-decoration-none"
                style="font-size: 0.74rem;"
                (click)="toggleModule(mod)"
              >
                {{ isModuleAllSelected(mod) ? 'Clear' : 'All' }}
              </button>
            </div>
            <div class="p-2 px-3 d-flex flex-column gap-2">
              <label
                class="d-flex align-items-start gap-2 mb-0"
                [class.cursor-pointer]="!disabled"
                *ngFor="let perm of mod.permissions"
              >
                <input
                  class="form-check-input mt-1 flex-shrink-0"
                  type="checkbox"
                  [checked]="isSelected(perm.code)"
                  [disabled]="disabled"
                  (change)="togglePermission(perm.code)"
                />
                <span class="lh-sm">
                  <span class="d-block fw-medium" style="font-size: 0.8rem;">{{ perm.label }}</span>
                  <span class="d-block text-muted" style="font-size: 0.72rem;">{{ perm.description }}</span>
                </span>
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class PermissionMatrixComponent {
  @Input() modules: PermissionModule[] = [];
  @Input() selectedPermissions: string[] = [];
  @Input() disabled = false;
  @Output() selectedPermissionsChange = new EventEmitter<string[]>();

  isSelected(code: string): boolean {
    return this.selectedPermissions.includes(code);
  }

  isModuleAllSelected(mod: PermissionModule): boolean {
    return mod.permissions.length > 0 && mod.permissions.every((p) => this.selectedPermissions.includes(p.code));
  }

  togglePermission(code: string): void {
    if (this.disabled) {
      return;
    }
    const next = this.isSelected(code)
      ? this.selectedPermissions.filter((p) => p !== code)
      : [...this.selectedPermissions, code];
    this.selectedPermissionsChange.emit(next);
  }

  toggleModule(mod: PermissionModule): void {
    if (this.disabled) {
      return;
    }
    const modCodes = mod.permissions.map((p) => p.code);
    if (this.isModuleAllSelected(mod)) {
      this.selectedPermissionsChange.emit(this.selectedPermissions.filter((p) => !modCodes.includes(p)));
    } else {
      const merged = Array.from(new Set([...this.selectedPermissions, ...modCodes]));
      this.selectedPermissionsChange.emit(merged);
    }
  }

  selectAll(): void {
    const all = this.modules.flatMap((m) => m.permissions.map((p) => p.code));
    this.selectedPermissionsChange.emit(Array.from(new Set(all)));
  }

  deselectAll(): void {
    this.selectedPermissionsChange.emit([]);
  }
}
