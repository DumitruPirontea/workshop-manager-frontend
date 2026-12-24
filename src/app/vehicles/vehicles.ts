import { DecimalPipe, TitleCasePipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  OnInit,
  OnDestroy,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { EMPTY, Subscription, expand, finalize, reduce } from 'rxjs';
import { Icon } from '../core/icon';
import { Session } from '../core/session';

interface Owner {
  id: number;
  firstName: string;
  lastName: string;
}
interface Vehicle {
  id: number;
  customerId: number;
  licensePlate: string;
  brand: string;
  model: string;
  year: number;
  mileage: number;
  fuelType: string;
}
interface Page<T> {
  content: T[];
  page: { number: number; totalPages: number; totalElements: number };
}

@Component({
  selector: 'wm-vehicles',
  imports: [DecimalPipe, TitleCasePipe, Icon, ReactiveFormsModule, MatProgressBarModule],
  templateUrl: './vehicles.html',
  styleUrl: './vehicles.scss',
})
export class Vehicles implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private request?: Subscription;
  private directory?: Subscription;
  private mutation?: Subscription;
  readonly canEdit = computed(() => this.session.account()?.role === 'ADMIN');
  readonly data = signal<Page<Vehicle> | null>(null);
  readonly owners = signal<Owner[]>([]);
  readonly names = computed(
    () => new Map(this.owners().map((o) => [o.id, o.firstName + ' ' + o.lastName])),
  );
  readonly fuels = ['PETROL', 'DIESEL', 'HYBRID', 'ELECTRIC', 'OTHER'];
  readonly selected = signal<Vehicle | null>(null);
  readonly deleting = signal(false);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly feedback = signal('');
  readonly failed = signal(false);
  readonly search = signal('');
  readonly owner = signal('');
  readonly sort = signal('licensePlate,asc');
  readonly form = inject(FormBuilder).nonNullable.group({
    customerId: [0, [Validators.required, Validators.min(1)]],
    licensePlate: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(20)]],
    brand: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(80)]],
    model: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    year: [
      new Date().getFullYear(),
      [
        Validators.required,
        Validators.min(1886),
        Validators.max(9999),
        Validators.pattern(/^\d+$/),
      ],
    ],
    mileage: [
      0,
      [
        Validators.required,
        Validators.min(0),
        Validators.max(2147483647),
        Validators.pattern(/^\d+$/),
      ],
    ],
    fuelType: ['PETROL', Validators.required],
  });

  ngOnInit() {
    this.refresh();
  }
  ngOnDestroy() {
    this.request?.unsubscribe();
    this.directory?.unsubscribe();
    this.mutation?.unsubscribe();
  }

  refresh() {
    this.directory?.unsubscribe();
    this.request?.unsubscribe();
    this.failed.set(false);
    this.loading.set(true);
    const customers = (page: number) =>
      this.http.get<Page<Owner>>('/api/customers', { params: { page, size: 100, sort: 'id,asc' } });
    this.directory = customers(0)
      .pipe(
        expand((result) =>
          result.page.number + 1 < result.page.totalPages
            ? customers(result.page.number + 1)
            : EMPTY,
        ),
        reduce((all, result) => all.concat(result.content), [] as Owner[]),
      )
      .subscribe({
        next: (owners) => {
          this.owners.set(owners.sort((a, b) => a.lastName.localeCompare(b.lastName)));
          if (!this.names().has(Number(this.owner()))) this.owner.set('');
          this.load();
        },
        error: () => {
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }

  load(page = 0) {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.failed.set(false);
    const params: Record<string, string | number> = {
      page,
      size: 10,
      sort: this.sort(),
      search: this.search(),
    };
    if (this.owner()) params['customerId'] = this.owner();
    this.request = this.http.get<Page<Vehicle>>('/api/vehicles', { params }).subscribe({
      next: (result) => {
        if (page > 0 && !result.content.length) {
          this.load(Math.max(0, result.page.totalPages - 1));
          return;
        }
        this.data.set(result);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  filter(term: string) {
    this.feedback.set('');
    this.search.set(term.trim());
    this.load();
  }

  open(vehicle: Vehicle | null = null, deleting = false) {
    if (!this.canEdit()) return;
    this.selected.set(vehicle);
    this.deleting.set(deleting);
    this.feedback.set('');
    this.error.set('');
    this.form.reset({
      customerId: vehicle?.customerId ?? Number(this.owner()),
      licensePlate: vehicle?.licensePlate ?? '',
      brand: vehicle?.brand ?? '',
      model: vehicle?.model ?? '',
      year: vehicle?.year ?? new Date().getFullYear(),
      mileage: vehicle?.mileage ?? 0,
      fuelType: vehicle?.fuelType ?? 'PETROL',
    });
    this.dialog().nativeElement.showModal();
  }

  submit() {
    if (!this.canEdit() || this.saving()) return;
    const vehicle = this.selected();
    const remove = this.deleting();
    if (!remove && this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const body = {
      ...raw,
      licensePlate: raw.licensePlate.trim().toUpperCase(),
      brand: raw.brand.trim(),
      model: raw.model.trim(),
    };
    const url = '/api/vehicles';
    const action = vehicle
      ? remove
        ? this.http.delete(url + '/' + vehicle.id)
        : this.http.put(url + '/' + vehicle.id, body)
      : this.http.post(url, body);
    this.saving.set(true);
    this.error.set('');
    this.mutation = action.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.dialog().nativeElement.close();
        this.feedback.set(
          remove ? 'Vehicle deleted.' : vehicle ? 'Vehicle updated.' : 'Vehicle added.',
        );
        if (!vehicle) {
          this.search.set('');
          this.sort.set('id,desc');
          this.owner.set('');
        }
        this.load(vehicle ? this.data()?.page.number : 0);
      },
      error: (err: HttpErrorResponse) => {
        if (err.status === 409)
          this.error.set(
            remove
              ? 'This vehicle has work orders and cannot be deleted.'
              : 'That license plate is already registered.',
          );
        else if (err.status === 404)
          this.error.set('Vehicle or customer no longer exists. Close this window and refresh.');
        else this.error.set('Could not save this change. Check the details and try again.');
      },
    });
  }
}
