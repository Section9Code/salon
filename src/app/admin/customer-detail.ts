import { DatePipe } from '@angular/common';
import { Component, effect, ElementRef, inject, input, resource, signal, untracked } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { Customer, customerHistory, deleteCustomer, get, save, searchCustomers, updateCustomer } from '../db';
import { focusFirstInvalid, isValidEmail, isValidPhone, nameKeys, normalisePhone } from '../util';

const ukPhone = (c: AbstractControl) => (!c.value || isValidPhone(normalisePhone(c.value)) ? null : { phone: true });
const email = (c: AbstractControl) => (!c.value.trim() || isValidEmail(c.value.trim().toLowerCase()) ? null : { email: true });

@Component({
  selector: 'app-customer-detail',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule],
  host: { '(window:beforeunload)': 'dirty() ? $event.preventDefault() : null' },
  template: `
    <p><a routerLink="/admin/customers"><span aria-hidden="true">←</span> Customers</a></p>
    @if (loadError()) {
      <p class="error" role="alert">
        Couldn't load this customer. Check your connection.
        <button mat-button type="button" (click)="load(id())">Try again</button>
      </p>
    } @else if (notFound()) {
      <p class="error" role="alert">This customer no longer exists. It may have been deleted. <a routerLink="/admin/customers">Back to customers</a></p>
    } @else {
    <h1>{{ isNew() ? 'New customer' : form.controls.name.value }}</h1>

    <form [formGroup]="form" (ngSubmit)="submit()" class="stack">
      <mat-form-field>
        <mat-label>Name</mat-label>
        <input matInput name="name" formControlName="name" autocomplete="off" required />
        <mat-error>Enter a name.</mat-error>
      </mat-form-field>
      <mat-form-field>
        <mat-label>Phone</mat-label>
        <input matInput type="tel" name="phone" formControlName="phone" autocomplete="off" required />
        <mat-error>Enter a UK phone number, like 07700 900123.</mat-error>
      </mat-form-field>
      <mat-form-field>
        <mat-label>Email (optional)</mat-label>
        <input matInput type="email" name="email" formControlName="email" autocomplete="off" spellcheck="false" />
        <mat-error>Enter an email like name&#64;example.com, or leave it empty.</mat-error>
      </mat-form-field>
      <mat-form-field><mat-label>Notes (optional)</mat-label><textarea matInput name="notes" formControlName="notes" rows="3"></textarea></mat-form-field>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      @if (message()) { <p role="status">{{ message() }}</p> }
      <div class="row">
        <button mat-flat-button [disabled]="busy()">{{ busy() ? 'Saving…' : 'Save' }}</button>
        @if (!isNew()) {
          <a mat-stroked-button routerLink="/admin/book" [queryParams]="{ customerId: id() }">New booking</a>
          <span class="spacer"></span>
          <button mat-button type="button" class="danger" (click)="remove()" [disabled]="busy()">Delete customer</button>
        }
      </div>
    </form>

    @if (!isNew()) {
      <h2>Appointments</h2>
      @if (history.error()) {
        <p class="error" role="alert">
          Couldn't load the appointments. Check your connection.
          <button mat-button type="button" (click)="history.reload()">Try again</button>
        </p>
      } @else {
        <table>
          <thead><tr><th>Date</th><th>Time</th><th>Student</th><th>Work</th><th>Status</th><th></th></tr></thead>
          <tbody>
            @for (a of history.hasValue() ? history.value() : []; track a.id) {
              <tr [class.cancelled]="a.status === 'cancelled'">
                <td>{{ a.start.toDate() | date: 'EEE d MMM y' }}</td>
                <td>{{ a.start.toDate() | date: 'HH:mm' }}</td>
                <td>{{ a.studentName }}</td>
                <td class="wrap">{{ a.description }}</td>
                <td><span class="status" [attr.data-status]="a.status">{{ a.status }}</span></td>
                <td><a mat-button [routerLink]="['/admin/book', a.id]">Edit</a></td>
              </tr>
            } @empty {
              <tr><td colspan="6">{{ history.isLoading() ? 'Loading…' : 'No appointments yet.' }}</td></tr>
            }
          </tbody>
        </table>
      }
    }
    }
  `,
})
export class CustomerDetail {
  private router = inject(Router);
  private host: HTMLElement = inject(ElementRef).nativeElement;
  /** Customer id, or "new". */
  id = input.required<string>();
  isNew = () => this.id() === 'new';
  history = resource({
    params: () => (this.isNew() ? undefined : this.id()),
    loader: ({ params }) => customerHistory(params),
  });
  error = signal('');
  message = signal('');
  busy = signal(false);
  notFound = signal(false);
  loadError = signal(false);
  form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    phone: new FormControl('', { nonNullable: true, validators: [Validators.required, ukPhone] }),
    email: new FormControl('', { nonNullable: true, validators: email }),
    notes: new FormControl('', { nonNullable: true, validators: Validators.maxLength(2000) }),
  });
  dirty = () => this.form.dirty;

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
  }

  async load(id: string) {
    this.form.reset();
    this.error.set('');
    this.notFound.set(false);
    this.loadError.set(false);
    if (id === 'new') return;
    let c: Customer | null;
    try {
      c = await get<Customer>('customers', id);
    } catch {
      return this.loadError.set(true);
    }
    if (!c) return this.notFound.set(true);
    this.form.setValue({ name: c.name, phone: c.phone, email: c.email ?? '', notes: c.notes ?? '' });
  }

  async submit() {
    this.error.set('');
    this.message.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return focusFirstInvalid(this.host);
    }
    const v = this.form.getRawValue();
    const name = v.name.trim();
    this.busy.set(true);
    let id: string;
    try {
      const data = {
        name, nameLower: name.toLowerCase(), searchKeys: nameKeys(name), phone: normalisePhone(v.phone),
        email: v.email.trim().toLowerCase(), notes: v.notes.trim(),
      };
      // Never a second customer with the same number (the booking page applies the same rule).
      const same = (await searchCustomers(data.phone)).find((c) => c.phone === data.phone && c.id !== this.id());
      if (same) return this.error.set(`${same.name} already has this number.`);
      if (this.isNew()) id = await save('customers', null, data);
      else await updateCustomer((id = this.id()), data);
    } catch {
      return this.error.set("Couldn't save. Check your connection and try again. Your changes are still here.");
    } finally {
      this.busy.set(false);
    }
    this.form.markAsPristine();
    if (this.isNew()) await this.router.navigate(['/admin/customers', id], { replaceUrl: true });
    else this.message.set('Saved.');
  }

  async remove() {
    if (!confirm('Delete this customer and all their appointments? This cannot be undone.')) return;
    this.busy.set(true);
    try {
      await deleteCustomer(this.id());
    } catch {
      return this.error.set("Couldn't delete the customer. Check your connection and try again.");
    } finally {
      this.busy.set(false);
    }
    this.form.markAsPristine();
    await this.router.navigateByUrl('/admin/customers');
  }
}
