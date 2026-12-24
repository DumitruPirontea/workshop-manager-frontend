import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { finalize } from 'rxjs';
import { Icon } from '../core/icon';
import { Session } from '../core/session';

@Component({
  imports: [ReactiveFormsModule, Icon, MatProgressBarModule],
  templateUrl: './login.html',
})
export class Login {
  readonly session = inject(Session);
  private router = inject(Router);
  readonly form = inject(FormBuilder).nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });
  readonly visible = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');

  useDemo(role: 'admin' | 'mechanic') {
    this.visible.set(false);
    this.error.set('');
    this.form.setValue({ username: role, password: role + '123' });
  }

  submit() {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.error.set('Enter your username and password.');
      return;
    }
    this.error.set('');
    this.busy.set(true);
    this.session
      .login(this.form.getRawValue())
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => void this.router.navigateByUrl('/'),
        error: (err) =>
          this.error.set(
            err.status === 401
              ? 'Incorrect username or password.'
              : 'Cannot reach the workshop API. Check that the demo is running.',
          ),
      });
  }
}
