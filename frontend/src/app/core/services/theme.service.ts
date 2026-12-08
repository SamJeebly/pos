import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export interface ThemePreset {
  name: string;
  hex: string;
}

const STORAGE_KEY = 'odms_theme_primary_color_v2';
const DEFAULT_JEEBLY_RED = '#dc1d47';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly presets: ThemePreset[] = [
    { name: 'Jeebly Red', hex: '#dc1d47' },
    { name: 'Jeebly Blue', hex: '#163758' },
    { name: 'Indigo', hex: '#4f46e5' },
    { name: 'Royal Blue', hex: '#2563eb' },
    { name: 'Emerald', hex: '#059669' },
    { name: 'Teal', hex: '#0d9488' },
    { name: 'Violet', hex: '#7c3aed' },
    { name: 'Amber', hex: '#d97706' },
  ];

  private readonly colorSubject = new BehaviorSubject<string>(this.loadSavedColor());
  readonly color$ = this.colorSubject.asObservable();

  constructor() {
    this.applyColor(this.colorSubject.value, false);
  }

  get currentColor(): string {
    return this.colorSubject.value;
  }

  applyColor(hex: string, persist = true): void {
    const cleanHex = this.normalizeHex(hex) || DEFAULT_JEEBLY_RED;
    const rgb = this.hexToRgb(cleanHex);
    const darkHex = this.darkenHex(cleanHex, 15);

    const root = document.documentElement;
    root.style.setProperty('--odms-primary', cleanHex);
    root.style.setProperty('--odms-primary-rgb', `${rgb.r}, ${rgb.g}, ${rgb.b}`);
    root.style.setProperty('--odms-primary-dark', darkHex);
    root.style.setProperty('--bs-primary', cleanHex);
    root.style.setProperty('--bs-primary-rgb', `${rgb.r}, ${rgb.g}, ${rgb.b}`);

    this.colorSubject.next(cleanHex);
    if (persist) {
      localStorage.setItem(STORAGE_KEY, cleanHex);
    }
  }

  reset(): void {
    this.applyColor(DEFAULT_JEEBLY_RED, true);
  }

  private loadSavedColor(): string {
    try {
      return localStorage.getItem(STORAGE_KEY) || DEFAULT_JEEBLY_RED;
    } catch {
      return DEFAULT_JEEBLY_RED;
    }
  }

  private normalizeHex(hex: string): string | null {
    if (!hex) return null;
    const match = /^#?([a-f\d]{6})$/i.exec(hex.trim());
    return match ? `#${match[1].toLowerCase()}` : null;
  }

  private hexToRgb(hex: string): { r: number; g: number; b: number } {
    const num = parseInt(hex.slice(1), 16);
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  private darkenHex(hex: string, percent: number): string {
    const { r, g, b } = this.hexToRgb(hex);
    const factor = 1 - percent / 100;
    const toHex = (c: number) => Math.max(0, Math.min(255, Math.round(c * factor))).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }
}
