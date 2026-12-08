import { Component } from '@angular/core';
import { ThemeService } from './core/services/theme.service';

@Component({
  selector: 'app-root',
  template: `
    <app-toast-container></app-toast-container>
    <app-confirm-modal></app-confirm-modal>
    <router-outlet></router-outlet>
  `,
})
export class AppComponent {
  constructor(_theme: ThemeService) {
    // Hydrates saved theme color immediately on app boot
  }
}
