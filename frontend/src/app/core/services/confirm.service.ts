import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, Subject } from 'rxjs';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'primary' | 'success' | 'warning';
  icon?: string;
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly stateSubject = new BehaviorSubject<ConfirmOptions | null>(null);
  readonly state$ = this.stateSubject.asObservable();

  private responseSubject: Subject<boolean> | null = null;

  open(options: ConfirmOptions): Observable<boolean> {
    this.responseSubject = new Subject<boolean>();
    this.stateSubject.next({
      confirmText: 'Confirm',
      cancelText: 'Cancel',
      variant: 'primary',
      icon: 'bi-question-circle-fill',
      ...options,
    });
    return this.responseSubject.asObservable();
  }

  resolve(result: boolean): void {
    this.stateSubject.next(null);
    if (this.responseSubject) {
      this.responseSubject.next(result);
      this.responseSubject.complete();
      this.responseSubject = null;
    }
  }
}
