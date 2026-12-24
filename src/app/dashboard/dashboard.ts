import { Vehicles } from '../vehicles/vehicles';
import { Customers } from '../customers/customers';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, inject, signal, OnInit, OnDestroy } from '@angular/core';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Subscription, forkJoin } from 'rxjs';
import { Session } from '../core/session';
import { Icon, SymbolName } from '../core/icon';

type Status = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
interface Order {
  id: number;
  description: string;
  status: Status;
  totalCost: number;
  vehicleId: number;
  createdAt: string;
}
interface Part {
  id: number;
  name: string;
  reference: string;
  availableQuantity: number;
  minimumStock: number;
}
interface Summary {
  customers: number;
  vehicles: number;
  pendingOrders: number;
  inProgressOrders: number;
  completedOrders: number;
  revenue: number;
  lowStockParts: number;
  latestOrders: Order[];
}
interface Page<T> {
  content: T[];
  page: { totalPages: number; totalElements: number };
}
type View = 'Vehicles' | 'Customers' | 'Overview' | 'Work orders' | 'Inventory';
const nav: { name: View; icon: SymbolName }[] = [
  { name: 'Overview', icon: 'LayoutDashboard' },
  { name: 'Customers', icon: 'Users' },
  { name: 'Vehicles', icon: 'CarFront' },
  { name: 'Work orders', icon: 'ClipboardList' },
  { name: 'Inventory', icon: 'Boxes' },
];

@Component({
  imports: [Vehicles, Customers, Icon, CurrencyPipe, DatePipe, MatProgressBarModule],
  templateUrl: './dashboard.html',
})
export class Dashboard implements OnInit, OnDestroy {
  readonly session = inject(Session);
  private http = inject(HttpClient);
  private current?: Subscription;
  readonly nav = nav;
  readonly today = new Date();
  readonly summary = signal<Summary | null>(null);
  readonly orders = signal<Order[]>([]);
  readonly parts = signal<Part[]>([]);
  readonly page = signal(0);
  readonly pages = signal(0);
  readonly view = signal<View>('Overview');
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly low = signal(false);
  readonly filter = signal('');
  readonly statusNames: Record<Status, string> = {
    PENDING: 'Pending',
    IN_PROGRESS: 'In progress',
    COMPLETED: 'Completed',
    CANCELLED: 'Cancelled',
  };

  ngOnInit() {
    this.load();
  }
  ngOnDestroy() {
    this.current?.unsubscribe();
  }
  navigate(view: View, filter = '', low = false) {
    this.view.set(view);
    this.filter.set(filter);
    this.low.set(low);
    if (view === 'Customers' || view === 'Vehicles') {
      this.current?.unsubscribe();
      return;
    }
    this.load(0);
  }

  load(page = this.page()) {
    this.current?.unsubscribe();
    this.page.set(page);
    this.loading.set(true);
    this.error.set(false);
    const failed = () => {
      this.error.set(true);
      this.loading.set(false);
    };
    const done = (total = 0) => {
      this.pages.set(total);
      this.loading.set(false);
    };
    let params = new HttpParams().set('page', page).set('size', 10);
    switch (this.view()) {
      case 'Overview':
        this.current = forkJoin({
          summary: this.http.get<Summary>('/api/dashboard'),
          low: this.http.get<Page<Part>>('/api/parts?lowStock=true&size=5'),
        }).subscribe({
          next: ({ summary, low }) => {
            this.summary.set(summary);
            this.orders.set(summary.latestOrders);
            this.parts.set(low.content);
            done();
          },
          error: failed,
        });
        break;
      case 'Work orders':
        if (this.filter()) params = params.set('status', this.filter());
        this.current = this.http.get<Page<Order>>('/api/work-orders', { params }).subscribe({
          next: (data) => {
            this.orders.set(data.content);
            done(data.page.totalPages);
          },
          error: failed,
        });
        break;
      case 'Inventory':
        params = params.set('lowStock', this.low()).set('search', this.filter());
        this.current = this.http.get<Page<Part>>('/api/parts', { params }).subscribe({
          next: (data) => {
            this.parts.set(data.content);
            done(data.page.totalPages);
          },
          error: failed,
        });
    }
  }
}
