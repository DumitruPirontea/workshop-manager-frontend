import { DatePipe } from '@angular/common';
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
import { Subscription, finalize } from 'rxjs';
import { Icon } from '../core/icon';
import { Session } from '../core/session';

interface Customer {
  id: number;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  createdAt: string;
}
interface CustomerPage {
  content: Customer[];
  page: { number: number; totalPages: number; totalElements: number };
}

@Component({
  selector: 'wm-customers',
  imports: [DatePipe, Icon, ReactiveFormsModule, MatProgressBarModule],
  templateUrl: './customers.html',
  styleUrl: './customers.scss',
})
export class Customers implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private request?: Subscription;
  private mutation?: Subscription;
  readonly canEdit = computed(() => this.session.account()?.role === 'ADMIN');
  readonly data = signal<CustomerPage | null>(null);
  readonly selected = signal<Customer | null>(null);
  readonly deleting = signal(false);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly feedback = signal('');
  readonly failed = signal(false);
  readonly search = signal('');
  readonly sort = signal('lastName,asc');
  readonly form = inject(FormBuilder).nonNullable.group({
    firstName: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    lastName: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    email: ['', [Validators.email, Validators.maxLength(254)]],
    phone: ['', Validators.maxLength(30)],
  });

  ngOnInit() {
    this.load();
  }
  ngOnDestroy() {
    this.request?.unsubscribe();
    this.mutation?.unsubscribe();
  }

  load(page = 0) {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.failed.set(false);
    this.request = this.http
      .get<CustomerPage>('/api/customers', {
        params: { page, size: 10, sort: this.sort(), search: this.search() },
      })
      .subscribe({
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
    this.search.set(term.trim());
    this.feedback.set('');
    this.load();
  }

  open(customer: Customer | null = null, deleting = false) {
    if (!this.canEdit()) return;
    this.selected.set(customer);
    this.deleting.set(deleting);
    this.feedback.set('');
    this.error.set('');
    this.form.reset({
      firstName: customer?.firstName ?? '',
      lastName: customer?.lastName ?? '',
      email: customer?.email ?? '',
      phone: customer?.phone ?? '',
    });
    this.dialog().nativeElement.showModal();
  }

  submit() {
    if (!this.canEdit() || this.saving()) return;
    const customer = this.selected();
    const remove = this.deleting();
    if (!remove && this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const body = {
      firstName: raw.firstName.trim(),
      lastName: raw.lastName.trim(),
      email: raw.email.trim() || null,
      phone: raw.phone.trim() || null,
    };
    const url = '/api/customers';
    const action = customer
      ? remove
        ? this.http.delete(url + '/' + customer.id)
        : this.http.put(url + '/' + customer.id, body)
      : this.http.post(url, body);
    this.saving.set(true);
    this.error.set('');
    this.mutation = action.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.dialog().nativeElement.close();
        this.feedback.set(
          remove ? 'Customer deleted.' : customer ? 'Customer updated.' : 'Customer created.',
        );
        if (!customer) {
          this.search.set('');
          this.sort.set('id,desc');
        }
        this.load(customer ? this.data()?.page.number : 0);
      },
      error: (err: HttpErrorResponse) => {
        if (err.status === 409 && remove)
          this.error.set(
            'This customer has vehicles. Reassign or remove them before deleting the customer.',
          );
        else if (err.status === 404)
          this.error.set('Customer no longer exists. Close this window and refresh the list.');
        else this.error.set('Could not save this change. Check the details and try again.');
      },
    });
  }
}
