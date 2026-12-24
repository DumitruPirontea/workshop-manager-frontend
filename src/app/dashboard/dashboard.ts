import { WorkOrders } from '../work-orders/work-orders';
import { Inventory } from '../inventory/inventory';
import { Vehicles } from '../vehicles/vehicles';
import { Customers } from '../customers/customers';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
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
  imports: [
    WorkOrders,
    Inventory,
    Vehicles,
    Customers,
    Icon,
    CurrencyPipe,
    DatePipe,
    MatProgressBarModule,
  ],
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
  readonly view = signal<View>('Overview');
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly low = signal(false);
  readonly orderId = signal<number | null>(null);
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
  navigate(view: View, orderId: number | null = null, low = false) {
    this.current?.unsubscribe();
    this.orderId.set(orderId);
    this.low.set(low);
    this.view.set(view);
    if (view === 'Overview') this.load();
  }
  load() {
    this.current?.unsubscribe();
    this.loading.set(true);
    this.error.set(false);
    this.current = forkJoin({
      summary: this.http.get<Summary>('/api/dashboard'),
      low: this.http.get<Page<Part>>('/api/parts?lowStock=true&size=5'),
    }).subscribe({
      next: ({ summary, low }) => {
        this.summary.set(summary);
        this.orders.set(summary.latestOrders);
        this.parts.set(low.content);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }
}
