import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, resource, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { Customer, customerHistory, deleteCustomer, get, save } from '../db';
import { isValidEmail, isValidPhone, normalisePhone } from '../util';

@Component({
  selector: 'app-customer-detail',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <p><a routerLink="/admin/customers">← Customers</a></p>
    <h1>{{ isNew() ? 'New customer' : form.controls.name.value }}</h1>

    <form [formGroup]="form" (ngSubmit)="submit()" class="stack">
      <mat-form-field><mat-label>Name</mat-label><input matInput formControlName="name" required /></mat-form-field>
      <mat-form-field><mat-label>Phone</mat-label><input matInput type="tel" formControlName="phone" required /></mat-form-field>
      <mat-form-field><mat-label>Email (optional)</mat-label><input matInput type="email" formControlName="email" /></mat-form-field>
      <mat-form-field><mat-label>Notes (optional)</mat-label><textarea matInput formControlName="notes" rows="3"></textarea></mat-form-field>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      @if (message()) { <p role="status">{{ message() }}</p> }
      <div class="row">
        <button mat-flat-button>Save</button>
        @if (!isNew()) {
          <a mat-stroked-button routerLink="/admin/book" [queryParams]="{ customerId: id() }">New booking</a>
          <span class="spacer"></span>
          <button mat-button type="button" class="danger" (click)="remove()">Delete customer</button>
        }
      </div>
    </form>

    @if (!isNew()) {
      <h2>Appointments</h2>
      <table>
        <thead><tr><th>Date</th><th>Time</th><th>Student</th><th>Work</th><th>Status</th><th></th></tr></thead>
        <tbody>
          @for (a of history.value(); track a.id) {
            <tr [class.cancelled]="a.status === 'cancelled'">
              <td>{{ a.start.toDate() | date: 'EEE d MMM y' }}</td>
              <td>{{ a.start.toDate() | date: 'HH:mm' }}</td>
              <td>{{ a.studentName }}</td>
              <td class="wrap">{{ a.description }}</td>
              <td>{{ a.status }}</td>
              <td><a mat-button [routerLink]="['/admin/book', a.id]">Edit</a></td>
            </tr>
          } @empty {
            <tr><td colspan="6">{{ history.isLoading() ? 'Loading…' : 'No appointments yet.' }}</td></tr>
          }
        </tbody>
      </table>
    }
  `,
})
export class CustomerDetail {
  private router = inject(Router);
  /** Customer id, or "new". */
  id = input.required<string>();
  isNew = () => this.id() === 'new';
  history = resource({
    params: () => (this.isNew() ? undefined : this.id()),
    loader: ({ params }) => customerHistory(params),
  });
  error = signal('');
  message = signal('');
  form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    phone: new FormControl('', { nonNullable: true, validators: Validators.required }),
    email: new FormControl('', { nonNullable: true }),
    notes: new FormControl('', { nonNullable: true, validators: Validators.maxLength(2000) }),
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
  }

  private async load(id: string) {
    this.form.reset();
    this.error.set('');
    if (id === 'new') return;
    const c = await get<Customer>('customers', id);
    if (!c) return this.error.set('Customer not found.');
    this.form.setValue({ name: c.name, phone: c.phone, email: c.email ?? '', notes: c.notes ?? '' });
  }

  async submit() {
    this.error.set('');
    this.message.set('');
    const v = this.form.getRawValue();
    const name = v.name.trim();
    const phone = normalisePhone(v.phone);
    const email = v.email.trim().toLowerCase();
    if (!name || !isValidPhone(phone)) return this.error.set('Enter a name and a valid UK phone number.');
    if (email && !isValidEmail(email)) return this.error.set('The email is not valid.');
    const id = await save('customers', this.isNew() ? null : this.id(), {
      name, nameLower: name.toLowerCase(), phone, email, notes: v.notes.trim(),
    });
    if (this.isNew()) await this.router.navigate(['/admin/customers', id], { replaceUrl: true });
    else this.message.set('Saved.');
  }

  async remove() {
    if (!confirm('Delete this customer and all their appointments? This cannot be undone.')) return;
    await deleteCustomer(this.id());
    await this.router.navigateByUrl('/admin/customers');
  }
}
