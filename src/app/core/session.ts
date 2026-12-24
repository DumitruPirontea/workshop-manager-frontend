import { inject, Injectable, signal } from '@angular/core';
import { HttpClient, HttpInterceptorFn } from '@angular/common/http';
import { Router } from '@angular/router';
import { tap } from 'rxjs';

export interface Account {
  accessToken: string;
  expiresAt: string;
  username: string;
  role: 'ADMIN' | 'MECHANIC';
}

@Injectable({ providedIn: 'root' })
export class Session {
  private http = inject(HttpClient);
  private router = inject(Router);
  private state = signal<Account | null>(null);
  readonly account = this.state.asReadonly();

  active() {
    const current = this.state();
    return !!current && Date.parse(current.expiresAt) > Date.now();
  }

  login(credentials: { username: string; password: string }) {
    return this.http
      .post<Account>('/api/auth/login', credentials)
      .pipe(tap((user) => this.state.set(user)));
  }

  logout() {
    this.state.set(null);
    void this.router.navigateByUrl('/login');
  }
}

export const bearer: HttpInterceptorFn = (req, next) => {
  const session = inject(Session);
  const token = session.account()?.accessToken;
  if (!token || !req.url.startsWith('/api/') || req.url === '/api/auth/login') return next(req);
  return next(req.clone({ setHeaders: { Authorization: 'Bearer ' + token } })).pipe(
    tap({
      error: (err) => {
        if (err.status === 401 && session.account()?.accessToken === token) session.logout();
      },
    }),
  );
};
