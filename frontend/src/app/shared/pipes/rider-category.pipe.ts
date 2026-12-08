import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'riderCategory' })
export class RiderCategoryPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    if (value === 'OUTLET_LINKED') {
      return 'Outlet Linked';
    }
    if (value === 'OPEN') {
      return 'Open (Company-Wide)';
    }
    return value || '—';
  }
}
