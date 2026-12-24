import type Keycloak from 'keycloak-js';
import { inject, Injectable, signal } from '@angular/core';
import { HttpClient, HttpInterceptorFn } from '@angular/common/http';
import { Router } from '@angular/router';
import { from, switchMap, tap } from 'rxjs';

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

  private client?: Keycloak;
  readonly external = signal(false);
  readonly problem = signal('');

  async initialize() {
    try {
      const response = await fetch('/auth.json', { cache: 'no-store' });
      const config = await response.json();
      if (config.provider === 'local') return;
      if (config.provider !== 'keycloak') throw new Error('Unknown provider');
      this.external.set(true);
      const { default: Keycloak } = await import('keycloak-js');
      const client = new Keycloak({
        url: config.url,
        realm: config.realm,
        clientId: config.clientId,
      });
      const signedIn = await client.init({
        pkceMethod: 'S256',
        flow: 'standard',
        checkLoginIframe: false,
        redirectUri: location.origin + '/',
      });
      this.client = client;
      if (signedIn) this.readIdentity(client);
    } catch {
      this.external.set(true);
      this.problem.set('Could not start sign-in. Reload the page to try again.');
    }
  }

  private readIdentity(client: Keycloak) {
    const claims = client.tokenParsed;
    const roles = claims?.['workshop_roles'];
    const role = Array.isArray(roles)
      ? roles.find((r) => r === 'ADMIN' || r === 'MECHANIC')
      : undefined;
    if (!client.token || !claims?.exp || !claims['preferred_username'] || !role)
      throw new Error('Missing workshop identity');
    this.state.set({
      accessToken: client.token,
      username: claims['preferred_username'],
      role,
      expiresAt: new Date(claims.exp * 1000).toISOString(),
    });
  }

  async signIn(username?: string) {
    await this.client?.login({ loginHint: username, redirectUri: location.origin + '/' });
  }

  async refresh() {
    const client = this.client;
    if (!client || !this.state()) return;
    try {
      const updated = await client.updateToken(30);
      if (updated && this.state()) this.readIdentity(client);
    } catch (err) {
      this.logout();
      throw err;
    }
  }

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
    if (this.client) {
      void this.client.logout({ redirectUri: location.origin + '/login' });
      return;
    }
    void this.router.navigateByUrl('/login');
  }
}

export const bearer: HttpInterceptorFn = (req, next) => {
  const session = inject(Session);
  if (!session.account() || !req.url.startsWith('/api/') || req.url === '/api/auth/login')
    return next(req);
  const send = () => {
    const token = session.account()?.accessToken;
    if (!token) return next(req);
    return next(req.clone({ setHeaders: { Authorization: 'Bearer ' + token } })).pipe(
      tap({
        error: (err) => {
          if (err.status === 401 && session.account()?.accessToken === token) session.logout();
        },
      }),
    );
  };
  return session.external() ? from(session.refresh()).pipe(switchMap(send)) : send();
};
