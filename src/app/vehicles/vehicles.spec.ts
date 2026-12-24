import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Session } from '../core/session';
import { Vehicles } from './vehicles';

describe('Vehicles', () => {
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

  it('loads all customer pages before resolving owners and supports combined filters', () => {
    const component = TestBed.createComponent(Vehicles).componentInstance;
    component.refresh();
    for (const number of [0, 1]) {
      http
        .expectOne((r) => r.url === '/api/customers' && r.params.get('page') === String(number))
        .flush({
          content: [{ id: number + 1, firstName: 'Sam', lastName: 'Rivera' }],
          page: { number, totalPages: 2 },
        });
    }
    expect(component.names().get(2)).toBe('Sam Rivera');
    http
      .expectOne((r) => r.url === '/api/vehicles')
      .flush({ content: [], page: { number: 0, totalPages: 0 } });
    component.owner.set('2');
    component.filter(' Leon ');
    http
      .expectOne((r) => r.params.get('customerId') === '2' && r.params.get('search') === 'Leon')
      .flush({ content: [], page: { number: 0, totalPages: 0 } });
  });
  it('requires an owner, plate and valid mileage and prevents mechanic writes', () => {
    const component = TestBed.createComponent(Vehicles).componentInstance;
    const form = component.form;
    form.patchValue({ brand: 'Seat', model: 'Leon', licensePlate: 'ABC123' });
    expect(form.invalid).toBe(true);
    form.patchValue({ customerId: 1, mileage: -1 });
    expect(form.invalid).toBe(true);
    form.patchValue({ mileage: 300, licensePlate: ' ' });
    expect(form.invalid).toBe(true);
    form.patchValue({ licensePlate: 'ABC123' });
    expect(form.valid).toBe(true);
    component.submit();
    http.expectNone((r) => r.method !== 'GET');
  });
});
