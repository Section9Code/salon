import { DatePipe } from '@angular/common';
import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import {
  Appointment, Customer, get, listClasses, listStudents, NewCustomer, saveBooking,
  SalonClass, searchCustomers, Student, studentDay,
} from '../db';
import { isValidEmail, isValidPhone, normalisePhone, overlaps, toDateStr, toTimeStr } from '../util';

const text = (v = "", validators: ValidatorFn[] = []) =>
  new FormControl(v, { nonNullable: true, validators });

@Component({
  selector: 'app-book',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <h1>{{ id() ? 'Edit booking' : 'New booking' }}</h1>
    <form [formGroup]="form" (ngSubmit)="submit()" class="stack wide">
      <fieldset>
        <legend>Customer</legend>
        @if (customer(); as c) {
          <p><strong>{{ c.name }}</strong> · {{ c.phone }}@if (c.email) { · {{ c.email }}}</p>
          @if (c.notes) { <p class="notes">{{ c.notes }}</p> }
          @if (!id()) { <button mat-button type="button" (click)="customer.set(null)">Change customer</button> }
        } @else {
          <mat-form-field>
            <mat-label>Phone number</mat-label>
            <input matInput type="tel" formControlName="phone" (input)="search()" autocomplete="off" />
            <mat-hint>Type to find an existing customer</mat-hint>
          </mat-form-field>
          @if (matches().length) {
            <ul class="matches" aria-label="Matching customers">
              @for (m of matches(); track m.id) {
                <li><button mat-stroked-button type="button" (click)="pick(m)">{{ m.name }} · {{ m.phone }}</button></li>
              }
            </ul>
          }
          <p>Or a new customer:</p>
          <mat-form-field><mat-label>Name</mat-label><input matInput formControlName="name" autocomplete="off" /></mat-form-field>
          <mat-form-field><mat-label>Email (optional)</mat-label><input matInput type="email" formControlName="email" autocomplete="off" /></mat-form-field>
          <mat-form-field><mat-label>Notes (optional)</mat-label><textarea matInput formControlName="notes" rows="2"></textarea></mat-form-field>
        }
      </fieldset>

      <fieldset>
        <legend>Student</legend>
        <mat-form-field>
          <mat-label>Class</mat-label>
          <select matNativeControl formControlName="classId" (change)="classChanged()" required>
            <option value=""></option>
            @for (c of classes(); track c.id) {
              @if (c.active || c.id === form.controls.classId.value) { <option [value]="c.id">{{ c.name }}</option> }
            }
          </select>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Student</mat-label>
          <select matNativeControl formControlName="studentId" required>
            <option value=""></option>
            @for (s of students(); track s.id) {
              @if (s.active || s.id === form.controls.studentId.value) { <option [value]="s.id">{{ s.name }}</option> }
            }
          </select>
        </mat-form-field>
      </fieldset>

      <fieldset>
        <legend>When</legend>
        <div class="row">
          <mat-form-field><mat-label>Date</mat-label><input matInput type="date" formControlName="date" required /></mat-form-field>
          <mat-form-field><mat-label>Start time</mat-label><input matInput type="time" step="900" formControlName="time" required /></mat-form-field>
          <mat-form-field><mat-label>Duration (minutes)</mat-label><input matInput type="number" min="15" max="480" step="15" formControlName="duration" required /></mat-form-field>
        </div>
      </fieldset>

      <mat-form-field>
        <mat-label>Work to be done</mat-label>
        <textarea matInput formControlName="description" rows="3" required></textarea>
      </mat-form-field>

      @if (clashes().length) {
        <div class="warning" role="alert">
          <p><strong>This student is already booked at that time:</strong></p>
          <ul>
            @for (a of clashes(); track a.id) {
              <li>{{ a.start.toDate() | date: 'HH:mm' }}–{{ a.end.toDate() | date: 'HH:mm' }} {{ a.customerName }}: {{ a.description }}</li>
            }
          </ul>
          <button mat-flat-button (click)="force = true">Book anyway</button>
        </div>
      }
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

      <div class="row">
        <button mat-flat-button [disabled]="busy()">Save booking</button>
        <a mat-button routerLink="/admin">Cancel</a>
      </div>
    </form>
  `,
})
export class Book {
  private router = inject(Router);
  /** Route param: appointment being edited. */
  id = input<string>();
  /** Query params: prefill customer and/or date. */
  customerId = input<string>();
  date = input<string>();

  customer = signal<Customer | null>(null);
  matches = signal<Customer[]>([]);
  classes = signal<SalonClass[]>([]);
  students = signal<Student[]>([]);
  clashes = signal<Appointment[]>([]);
  error = signal('');
  busy = signal(false);
  force = false;

  form = new FormGroup({
    phone: text(),
    name: text(),
    email: text(),
    notes: text(),
    classId: text('', [Validators.required]),
    studentId: text('', [Validators.required]),
    date: text('', [Validators.required]),
    time: text('', [Validators.required]),
    duration: new FormControl(60, { nonNullable: true, validators: [Validators.required, Validators.min(15), Validators.max(480)] }),
    description: text('', [Validators.required, Validators.maxLength(1000)]),
  });

  constructor() {
    listClasses().then((cs) => this.classes.set(cs));
    effect(() => {
      const [id, customerId, date] = [this.id(), this.customerId(), this.date()];
      untracked(() => this.init(id, customerId, date));
    });
  }

  private async init(id?: string, customerId?: string, date?: string) {
    this.form.reset({ date: date || toDateStr(new Date()) });
    this.customer.set(null);
    this.clashes.set([]);
    this.error.set('');
    if (id) {
      const a = await get<Appointment>('appointments', id);
      if (!a) return this.error.set('Booking not found.');
      this.customer.set(await get<Customer>('customers', a.customerId));
      this.form.patchValue({
        classId: a.classId,
        date: toDateStr(a.start.toDate()),
        time: toTimeStr(a.start.toDate()),
        duration: a.durationMins,
        description: a.description,
      });
      await this.loadStudents();
      this.form.patchValue({ studentId: a.studentId });
    } else if (customerId) {
      this.customer.set(await get<Customer>('customers', customerId));
    }
  }

  async search() {
    const term = this.form.controls.phone.value;
    if (term.trim().length < 3) return this.matches.set([]);
    const found = await searchCustomers(term);
    if (this.form.controls.phone.value === term) this.matches.set(found); // ignore stale responses
  }

  pick(c: Customer) {
    this.customer.set(c);
    this.matches.set([]);
  }

  async classChanged() {
    this.form.patchValue({ studentId: '' });
    await this.loadStudents();
  }

  private async loadStudents() {
    const classId = this.form.controls.classId.value;
    this.students.set(classId ? await listStudents(classId) : []);
  }

  async submit() {
    const force = this.force;
    this.force = false;
    this.error.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return this.error.set('Fill in the class, student, date, time, duration (15–480) and the work to be done.');
    }
    const v = this.form.getRawValue();

    const customer = this.customer();
    let newCustomer: NewCustomer | undefined;
    if (!customer) {
      const phone = normalisePhone(v.phone);
      const email = v.email.trim().toLowerCase();
      if (!v.name.trim() || !isValidPhone(phone)) return this.error.set('Pick a customer, or enter a name and a valid UK phone number.');
      if (email && !isValidEmail(email)) return this.error.set('The customer email is not valid.');
      newCustomer = { name: v.name.trim(), nameLower: v.name.trim().toLowerCase(), phone, email, notes: v.notes.trim() };
    }

    const student = this.students().find((s) => s.id === v.studentId)!;
    const start = new Date(`${v.date}T${v.time}`);
    const durationMins = Math.round(v.duration);
    const end = new Date(start.getTime() + durationMins * 60_000);

    this.busy.set(true);
    try {
      if (!force) {
        // ponytail: client-side check, not transactional; see SPEC §6.
        const clashes = (await studentDay(student.id, v.date)).filter(
          (a) => a.id !== this.id() && a.status !== 'cancelled' && overlaps(start, end, a.start.toDate(), a.end.toDate()),
        );
        this.clashes.set(clashes);
        if (clashes.length) return;
      }
      await saveBooking(this.id() ?? null, {
        customerId: customer?.id ?? '',
        customerName: customer?.name ?? newCustomer!.name,
        customerPhone: customer?.phone ?? newCustomer!.phone,
        studentId: student.id,
        studentName: student.name,
        studentEmail: student.email,
        classId: student.classId,
        start: Timestamp.fromDate(start),
        durationMins,
        end: Timestamp.fromDate(end),
        description: v.description.trim(),
      }, newCustomer);
      await this.router.navigate(['/admin'], { queryParams: { date: v.date } });
    } catch {
      this.error.set('Could not save the booking. Try again.');
    } finally {
      this.busy.set(false);
    }
  }
}
