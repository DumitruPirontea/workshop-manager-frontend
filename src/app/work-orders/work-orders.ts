import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { EMPTY, Observable, expand, forkJoin, reduce } from 'rxjs';
import { Icon } from '../core/icon';

const api = '/api/work-orders';
const labels = {
  PENDING: 'Pending',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};
type Status = keyof typeof labels;
interface Order {
  id: number;
  description: string;
  vehicleId: number;
  laborCost: number;
  totalCost: number;
  status: Status;
  createdAt: string;
}
interface Details extends Order {
  parts: { partId: number; quantity: number; unitPrice: number }[];
}
interface Vehicle {
  id: number;
  licensePlate: string;
  brand: string;
  model: string;
}
interface Part {
  id: number;
  reference: string;
  name: string;
  availableQuantity: number;
  unitPrice: number;
}
interface Page<T> {
  content: T[];
  page: { number: number; totalPages: number; totalElements: number };
}

@Component({
  selector: 'wm-work-orders',
  imports: [CurrencyPipe, DatePipe, Icon, ReactiveFormsModule, MatProgressBarModule],
  templateUrl: './work-orders.html',
  styleUrl: './work-orders.scss',
})
export class WorkOrders implements OnInit {
  private http = inject(HttpClient);
  private fb = inject(FormBuilder).nonNullable;
  private destroyRef = inject(DestroyRef);
  readonly initialId = input<number | null>(null);
  readonly labels = labels;
  readonly statuses = Object.keys(labels) as Status[];
  readonly status = this.fb.control('');
  readonly vehicle = this.fb.control(0);
  readonly data = signal<Page<Order> | null>(null);
  readonly vehicles = signal<Vehicle[]>([]);
  readonly parts = signal<Part[]>([]);
  readonly selected = signal<Details | null>(null);
  readonly editing = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly active = computed(() =>
    ['PENDING', 'IN_PROGRESS'].includes(this.selected()?.status ?? ''),
  );
  readonly vehicleNames = computed(
    () =>
      new Map(this.vehicles().map((v) => [v.id, v.licensePlate + ' · ' + v.brand + ' ' + v.model])),
  );
  readonly partNames = computed(
    () => new Map(this.parts().map((p) => [p.id, p.reference + ' · ' + p.name])),
  );
  readonly choices = computed(() =>
    this.parts().filter(
      (p) =>
        p.availableQuantity > 0 && !this.selected()?.parts.some((line) => line.partId === p.id),
    ),
  );
  readonly form = this.fb.group({
    vehicleId: [0, [Validators.required, Validators.min(1)]],
    description: ['', [Validators.required, Validators.pattern(/\S/)]],
    laborCost: [0, [Validators.required, Validators.pattern(/^\d{1,10}(\.\d{1,2})?$/)]],
  });
  readonly line = this.fb.group({
    partId: [0, [Validators.required, Validators.min(1)]],
    quantity: [1, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]],
  });

  ngOnInit() {
    this.initialize();
  }
  initialize() {
    const id = this.initialId();
    this.run(this.catalog<Vehicle>('vehicles'), (vehicles) => {
      this.vehicles.set(vehicles);
      if (id) this.open(id);
      else this.list();
    });
  }
  private catalog<T>(path: string) {
    const get = (page: number) =>
      this.http.get<Page<T>>('/api/' + path, { params: { size: 100, page, sort: 'id,asc' } });
    return get(0).pipe(
      expand(({ page }) => (page.number + 1 < page.totalPages ? get(page.number + 1) : EMPTY)),
      reduce((all, result) => all.concat(result.content), [] as T[]),
    );
  }
  private run<T>(request: Observable<T>, done: (value: T) => void) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (value) => {
        this.busy.set(false);
        done(value);
      },
      error: (err: HttpErrorResponse) => {
        this.busy.set(false);
        this.error.set(
          err.status === 409
            ? 'Order or stock changed. Reload before trying again.'
            : err.status === 404
              ? 'This record is no longer available.'
              : err.status === 400
                ? 'Check the repair details and quantities.'
                : 'Request failed. Check your connection and reload.',
        );
      },
    });
  }
  list(page = 0) {
    if (this.busy()) return;
    this.editing.set(false);
    this.selected.set(null);
    const params = {
      page,
      size: 10,
      sort: 'id,desc',
      ...(this.vehicle.value ? { vehicleId: this.vehicle.value } : {}),
      ...(this.status.value ? { status: this.status.value } : {}),
    };
    this.data.set(null);
    this.run(this.http.get<Page<Order>>(api, { params }), (result) => this.data.set(result));
  }
  open(id: number) {
    this.run(
      forkJoin({
        order: this.http.get<Details>(api + '/' + id),
        parts: this.catalog<Part>('parts'),
      }),
      ({ order, parts }) => {
        this.parts.set(parts);
        this.show(order);
      },
    );
  }
  private show(order: Details) {
    this.selected.set(order);
    this.editing.set(false);
    this.line.reset();
  }
  edit() {
    const order = this.selected();
    this.form.reset({
      vehicleId: order?.vehicleId ?? this.vehicle.value,
      description: order?.description ?? '',
      laborCost: order?.laborCost ?? 0,
    });
    this.error.set('');
    this.editing.set(true);
  }
  save() {
    if (this.form.invalid) return;
    const { vehicleId, description, laborCost } = this.form.getRawValue();
    const body = { description: description.trim(), laborCost };
    const order = this.selected();
    this.run(
      order
        ? this.http.put<Details>(api + '/' + order.id, body)
        : this.http.post<Details>(api, { ...body, vehicleId }),
      (result) => {
        if (!order) {
          this.status.reset();
          this.vehicle.reset();
          this.data.set(null);
        }
        this.show(result);
        if (!order) this.refreshParts();
      },
    );
  }
  private refreshParts() {
    this.parts.set([]);
    this.run(this.catalog<Part>('parts'), (parts) => this.parts.set(parts));
  }
  private updateParts(request: Observable<Details>) {
    this.run(request, (result) => {
      this.show(result);
      this.refreshParts();
    });
  }
  add() {
    const order = this.selected();
    const { partId, quantity } = this.line.getRawValue();
    const part = this.choices().find((p) => p.id === partId);
    if (!order || !this.active() || this.line.invalid || !part) return;
    if (quantity > part.availableQuantity) {
      this.error.set('Only ' + part.availableQuantity + ' available.');
      return;
    }
    this.updateParts(
      this.http.post<Details>(api + '/' + order.id + '/parts', { partId, quantity }),
    );
  }
  remove(id: number) {
    const order = this.selected();
    if (order && this.active())
      this.updateParts(this.http.delete<Details>(api + '/' + order.id + '/parts/' + id));
  }
  transition(status: Exclude<Status, 'PENDING'>) {
    const order = this.selected();
    if (!order || !this.active() || this.busy()) return;
    if (
      status === 'CANCELLED' &&
      !confirm('Cancel this order and release its reserved parts? This cannot be undone.')
    )
      return;
    if (
      status === 'COMPLETED' &&
      !confirm('Complete this repair and consume the reserved parts? This cannot be undone.')
    )
      return;
    this.run(this.http.patch<Details>(api + '/' + order.id + '/status', { status }), (result) =>
      this.show(result),
    );
  }
}
