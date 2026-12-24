import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Session } from '../core/session';
import { Customers } from './customers';

describe('Customer directory', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Session, useValue: { account: () => ({ role: 'MECHANIC' }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('limits mechanics to reads and sends the selected search and page', () => {
    const directory = TestBed.createComponent(Customers).componentInstance;
    directory.filter(' Rivera ');
    http
      .expectOne((r) => r.params.get('search') === 'Rivera' && r.params.get('page') === '0')
      .flush({
        content: [],
        page: { number: 0, totalElements: 0, totalPages: 0 },
      });
    directory.form.setValue({ firstName: 'Alex', lastName: 'Rivera', email: '', phone: '' });
    directory.submit();
    expect(directory.canEdit()).toBe(false);
    http.expectNone((r) => r.method !== 'GET');
  });

  it('requires both names and validates an optional email', () => {
    const { form } = TestBed.createComponent(Customers).componentInstance;
    form.setValue({ firstName: ' ', lastName: 'Rivera', email: '', phone: '' });
    expect(form.invalid).toBe(true);
    form.patchValue({ firstName: 'Alex', email: 'invalid' });
    expect(form.invalid).toBe(true);
    form.patchValue({ email: 'alex@example.org' });
    expect(form.valid).toBe(true);
  });
});
