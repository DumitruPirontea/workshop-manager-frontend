import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { WorkOrders } from './work-orders';

describe('Work orders', () => {
  let http: HttpTestingController;
  let orders: WorkOrders;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    orders = TestBed.createComponent(WorkOrders).componentInstance;
  });
  afterEach(() => http.verify());
  const order = {
    id: 5,
    vehicleId: 3,
    description: 'Inspection',
    laborCost: 20,
    totalCost: 20,
    parts: [],
    createdAt: '2026-01-01',
    status: 'PENDING' as const,
  };
  it('filters by vehicle and status across pages', () => {
    orders.vehicle.setValue(3);
    orders.status.setValue('PENDING');
    orders.list(1);
    http
      .expectOne(
        (r) =>
          r.params.get('status') === 'PENDING' &&
          r.params.get('vehicleId') === '3' &&
          r.params.get('page') === '1',
      )
      .flush({ content: [] });
  });
  it('validates labor and excludes vehicle and totals from edits', () => {
    orders.selected.set(order);
    orders.edit();
    orders.form.patchValue({ laborCost: 1.234 });
    orders.save();
    http.expectNone('/api/work-orders/5');
    orders.form.patchValue({ laborCost: 30 });
    orders.save();
    const req = http.expectOne('/api/work-orders/5');
    expect(req.request.body).toEqual({ description: 'Inspection', laborCost: 30 });
    req.flush({ ...order, laborCost: 30, totalCost: 30 });
    expect(orders.selected()?.totalCost).toBe(30);
  });
  it('blocks excess stock and avoids duplicate reservations while saving', () => {
    orders.selected.set(order);
    orders.parts.set([
      { id: 6, reference: 'A', name: 'Filter', unitPrice: 10, availableQuantity: 1 },
    ]);
    orders.line.setValue({ partId: 6, quantity: 2 });
    orders.add();
    http.expectNone('/api/work-orders/5/parts');
    orders.line.patchValue({ quantity: 1 });
    orders.add();
    orders.add();
    http.expectOne('/api/work-orders/5/parts').flush({}, { status: 409, statusText: 'Conflict' });
    expect(orders.error()).toContain('stock');
    expect(orders.selected()?.parts).toEqual([]);
  });
  it('keeps closed orders read only', () => {
    for (const status of ['CANCELLED', 'COMPLETED'] as const) {
      orders.selected.set({ ...order, status });
      expect(orders.active()).toBe(false);
      orders.remove(1);
      orders.transition('IN_PROGRESS');
    }
  });
});
