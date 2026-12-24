import { CurrencyPipe } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  OnInit,
  OnDestroy,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Subscription, finalize } from 'rxjs';
import { Icon } from '../core/icon';
import { Session } from '../core/session';

interface Part {
  id: number;
  reference: string;
  name: string;
  description: string | null;
  unitPrice: number;
  stockQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  minimumStock: number;
  lowStock: boolean;
}
interface PartsPage {
  content: Part[];
  page: { number: number; totalPages: number; totalElements: number };
}
type Action = 'create' | 'edit' | 'restock' | 'delete';
const units = [
  Validators.required,
  Validators.min(0),
  Validators.max(2147483647),
  Validators.pattern(/^\d+$/),
];

@Component({
  selector: 'wm-inventory',
  imports: [CurrencyPipe, ReactiveFormsModule, Icon, MatProgressBarModule],
  templateUrl: './inventory.html',
  styleUrl: './inventory.scss',
})
export class Inventory implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private request?: Subscription;
  private mutation?: Subscription;
  readonly initiallyLow = input(false);
  readonly canEdit = computed(() => this.session.account()?.role === 'ADMIN');
  readonly data = signal<PartsPage | null>(null);
  readonly selected = signal<Part | null>(null);
  readonly mode = signal<Action>('create');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly feedback = signal('');
  readonly failed = signal(false);
  readonly query = this.fb.control('');
  readonly applied = signal('');
  readonly low = signal(false);
  readonly sort = signal('name,asc');
  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(150)]],
    reference: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(80)]],
    description: [''],
    unitPrice: [
      0,
      [Validators.required, Validators.min(0), Validators.pattern(/^\d{1,10}(\.\d{1,2})?$/)],
    ],
    stockQuantity: [0, units],
    minimumStock: [0, units],
  });
  readonly quantity = this.fb.control(1, [...units, Validators.min(1)]);

  ngOnInit() {
    this.low.set(this.initiallyLow());
    this.load();
  }
  ngOnDestroy() {
    this.request?.unsubscribe();
    this.mutation?.unsubscribe();
  }

  clear() {
    this.query.reset();
    this.load();
  }

  load(page = 0) {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.failed.set(false);
    this.applied.set(this.query.value.trim());
    this.request = this.http
      .get<PartsPage>('/api/parts', {
        params: {
          page,
          size: 10,
          sort: this.sort(),
          search: this.applied(),
          lowStock: this.low(),
        },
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

  open(mode: Action, part: Part | null = null) {
    if (!this.canEdit() || this.saving()) return;
    this.mode.set(mode);
    this.selected.set(part);
    this.feedback.set('');
    this.error.set('');
    this.form.reset({
      name: part?.name ?? '',
      reference: part?.reference ?? '',
      description: part?.description ?? '',
      unitPrice: part?.unitPrice ?? 0,
      minimumStock: part?.minimumStock ?? 0,
      stockQuantity: part?.stockQuantity ?? 0,
    });
    this.quantity.reset(1);
    this.dialog().nativeElement.showModal();
  }

  submit() {
    if (!this.canEdit() || this.saving()) return;
    const mode = this.mode();
    const part = this.selected();
    if (mode !== 'create' && !part) return;
    if ((mode === 'create' || mode === 'edit') && this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (mode === 'restock' && this.quantity.invalid) {
      this.quantity.markAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const fields = {
      name: raw.name.trim(),
      reference: raw.reference.trim(),
      description: raw.description.trim() || null,
      minimumStock: raw.minimumStock,
      unitPrice: raw.unitPrice,
    };
    const url = '/api/parts/' + part?.id;
    const operation = () => {
      switch (mode) {
        case 'create':
          return this.http.post('/api/parts', { ...fields, stockQuantity: raw.stockQuantity });
        case 'edit':
          return this.http.put(url, fields);
        case 'restock':
          return this.http.patch(url + '/stock', { quantity: this.quantity.value });
        case 'delete':
          return this.http.delete(url);
      }
    };
    this.saving.set(true);
    this.error.set('');
    this.mutation = operation()
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => {
          this.dialog().nativeElement.close();
          const messages = {
            create: 'Part added.',
            edit: 'Part updated.',
            restock: 'Stock received.',
            delete: 'Part deleted.',
          };
          this.feedback.set(messages[mode]);
          if (mode === 'create') {
            this.query.reset();
            this.low.set(false);
            this.sort.set('id,desc');
          }
          this.load(mode === 'create' ? 0 : this.data()?.page.number);
        },
        error: (err: HttpErrorResponse) => {
          if (err.status === 409)
            this.error.set(
              mode === 'delete'
                ? 'This part is linked to a work order and cannot be deleted.'
                : 'That reference is already in use.',
            );
          else if (err.status === 404)
            this.error.set('Part no longer exists. Close this window and refresh.');
          else if (err.status === 400)
            this.error.set(err.error?.detail || 'Check the values and try again.');
          else this.error.set('Could not save this change. Try again.');
        },
      });
  }
}
