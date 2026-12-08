import { Component, EventEmitter, Input, Output } from '@angular/core';
import { PermissionModule } from '../../../core/models/odms.models';

@Component({
  selector: 'app-permission-matrix',
  template: `
    <div class="border rounded-3 p-3 bg-light-subtle">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 mb-3 border-bottom">
        <div>
          <span class="fw-semibold small text-uppercase text-muted">Module Permissions</span>
          <span class="badge text-bg-primary ms-2">{{ selectedPermissions.length }} selected</span>
        </div>
        <div class="btn-group btn-group-sm" *ngIf="!disabled">
          <button type="button" class="btn btn-outline-primary" (click)="selectAll()">
            <i class="bi bi-check2-all me-1"></i>Select All
          </button>
          <button type="button" class="btn btn-outline-secondary" (click)="deselectAll()">
            <i class="bi bi-x-lg me-1"></i>Deselect All
          </button>
        </div>
      </div>

      <div class="row g-3">
        <div class="col-md-6" *ngFor="let mod of modules">
          <div class="card border h-100 shadow-none">
            <div class="card-header bg-white py-2 d-flex align-items-center justify-content-between">
              <span class="fw-semibold small">{{ mod.label }}</span>
              <button
                *ngIf="!disabled"
                type="button"
                class="btn btn-link btn-sm p-0 text-decoration-none small"
                (click)="toggleModule(mod)"
              >
                {{ isModuleAllSelected(mod) ? 'Clear' : 'All' }}
              </button>
            </div>
            <div class="card-body py-2">
              <div class="form-check mb-1" *ngFor="let perm of mod.permissions">
                <input
                  class="form-check-input"
                  type="checkbox"
                  [id]="'perm-' + perm.code"
                  [checked]="isSelected(perm.code)"
                  [disabled]="disabled"
                  (change)="togglePermission(perm.code)"
                />
                <label class="form-check-label small" [for]="'perm-' + perm.code">
                  <span class="fw-medium">{{ perm.label }}</span>
                  <span class="d-block text-muted" style="font-size: 0.75rem;">{{ perm.description }}</span>
                </label>
              </div>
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
    return mod.permissions.every((p) => this.selectedPermissions.includes(p.code));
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
