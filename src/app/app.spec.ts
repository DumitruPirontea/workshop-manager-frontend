import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { Session, bearer } from './core/session';
import { Login } from './login/login';

describe('Workshop access', () => {
  let api: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'login', component: Login }]),
        provideHttpClient(withInterceptors([bearer])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(HttpTestingController);
  });
  afterEach(() => api.verify());

  it('fills demo credentials and rejects blank forms locally', () => {
    const form = TestBed.createComponent(Login).componentInstance;
    form.submit();
    expect(form.error()).toContain('username');
    form.useDemo('mechanic');
    expect(form.form.getRawValue()).toEqual({ username: 'mechanic', password: 'mechanic123' });
  });

  it('only sends the bearer token to the workshop API and clears rejected sessions', () => {
    const user = TestBed.inject(Session);
    const http = TestBed.inject(HttpClient);
    user.login({ username: 'admin', password: 'admin123' }).subscribe();
    api
      .expectOne('/api/auth/login')
      .flush({ accessToken: 'test', expiresAt: '2099-01-01T00:00:00Z' });
    expect(user.active()).toBe(true);
    http.get('/other').subscribe();
    const external = api.expectOne('/other');
    expect(external.request.headers.has('Authorization')).toBe(false);
    external.flush({});
    http.get('/api/dashboard').subscribe({ error: () => {} });
    const dashboard = api.expectOne('/api/dashboard');
    expect(dashboard.request.headers.get('Authorization')).toBe('Bearer test');
    dashboard.flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(user.active()).toBe(false);
  });
});
