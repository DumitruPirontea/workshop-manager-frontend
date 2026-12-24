import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Session } from '../core/session';
import { Inventory } from './inventory';

describe('Inventory', () => {
  let http: HttpTestingController;
  let role = 'ADMIN';
  beforeEach(() => {
    role = 'ADMIN';
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Session, useValue: { account: () => ({ role }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('combines the dashboard low-stock filter with reference search', () => {
    const fixture = TestBed.createComponent(Inventory);
    fixture.componentRef.setInput('initiallyLow', true);
    fixture.componentInstance.query.setValue(' BAT-01 ');
    fixture.detectChanges();
    http
      .expectOne((r) => r.params.get('lowStock') === 'true' && r.params.get('search') === 'BAT-01')
      .flush({ content: [], page: { number: 0, totalPages: 0, totalElements: 0 } });
  });
  it('rejects fractional stock and invalid monetary amounts', () => {
    const { form, quantity } = TestBed.createComponent(Inventory).componentInstance;
    form.patchValue({ name: 'Battery', reference: 'BAT', unitPrice: 10.123 });
    expect(form.invalid).toBe(true);
    form.patchValue({ unitPrice: 10.12, stockQuantity: 0.5 });
    expect(form.invalid).toBe(true);
    form.patchValue({ stockQuantity: 1 });
    expect(form.valid).toBe(true);
    for (const amount of [-1, 0, 1.5]) {
      quantity.setValue(amount);
      expect(quantity.invalid).toBe(true);
    }
  });
  it('never sends stock quantities when editing a part', () => {
    const inventory = TestBed.createComponent(Inventory).componentInstance;
    inventory.mode.set('edit');
    inventory.selected.set({
      id: 4,
      name: 'Oil',
      reference: 'O',
      description: null,
      unitPrice: 5,
      stockQuantity: 8,
      minimumStock: 2,
      reservedQuantity: 3,
      availableQuantity: 5,
      lowStock: false,
    });
    inventory.form.patchValue({
      name: 'Oil',
      reference: 'O',
      stockQuantity: 8,
      unitPrice: 6,
      minimumStock: 2,
    });
    inventory.submit();
    const req = http.expectOne({ method: 'PUT', url: '/api/parts/4' });
    expect(req.request.body).toEqual({
      name: 'Oil',
      reference: 'O',
      description: null,
      unitPrice: 6,
      minimumStock: 2,
    });
    req.flush({}, { status: 409, statusText: 'Conflict' });
    expect(inventory.error()).toContain('reference');
  });
  it('does not send write requests for mechanics', () => {
    role = 'MECHANIC';
    const inventory = TestBed.createComponent(Inventory).componentInstance;
    inventory.form.patchValue({ name: 'Oil', reference: 'O' });
    inventory.submit();
    http.expectNone((r) => r.method !== 'GET');
  });
});
