import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, resource, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { map } from 'rxjs';
import {
  Appointment, Customer, dayAppointments, get, listClasses, listStudents, NewCustomer, saveBooking,
  searchCustomers, studentDay,
} from '../db';
import { dayRange, isValidEmail, isValidPhone, normalisePhone, overlaps, runsOn, toDateStr, toTimeStr } from '../util';
import { Slot, SlotGrid, toHHMM } from './slot-grid';

const text = (v = '', validators: ValidatorFn[] = []) => new FormControl(v, { nonNullable: true, validators });

@Component({
  selector: 'app-book',
  imports: [
    DatePipe, ReactiveFormsModule, RouterLink, MatButtonModule, MatDatepickerModule, MatFormFieldModule,
    MatInputModule, SlotGrid,
  ],
  template: `
    <h1>{{ id() ? 'Edit booking' : 'New booking' }} <small>· step {{ step() }} of 2</small></h1>
    <form [formGroup]="form" (ngSubmit)="submit()" class="stack wide">
      @if (step() === 1) {
        <fieldset>
          <legend>Customer</legend>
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
        </fieldset>
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <div class="row">
          <button mat-flat-button type="button" (click)="next()">Next</button>
          <a mat-button routerLink="/admin">Cancel</a>
        </div>
      } @else {
        <p class="row">
          <span>
            Customer: <strong>{{ customerName() }}</strong> · {{ customerPhone() }}
            @if (customer()?.notes) { <br /><small class="notes">{{ customer()?.notes }}</small> }
          </span>
          @if (!id()) { <button mat-button type="button" (click)="step.set(1)">Change</button> }
        </p>

        <div class="row">
          <mat-form-field>
            <mat-label>Date</mat-label>
            <input matInput [matDatepicker]="datePicker" [value]="dateObj()" (dateChange)="setDate($event.value)" required />
            <mat-datepicker-toggle matIconSuffix [for]="datePicker" />
            <mat-datepicker #datePicker />
          </mat-form-field>
          <mat-form-field>
            <mat-label>Class</mat-label>
            <select matNativeControl formControlName="classId" (change)="form.patchValue({ studentId: '' })" required>
              <option value=""></option>
              @for (c of classesOnDate(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
            </select>
            @if (!classesOnDate().length) { <mat-hint>No class runs on this date.</mat-hint> }
          </mat-form-field>
        </div>

        @if (value().classId) {
          <p class="hint">Click a student's column to book 1 hour there, or drag to choose the length. Grey blocks are existing bookings.</p>
          @if (grid.isLoading() && !grid.value()) { <p>Loading…</p> }
          <app-slot-grid [students]="gridStudents()" [bookings]="gridBookings()" [selection]="slot()" (selected)="onSlot($event)" />

          <div class="row">
            <mat-form-field>
              <mat-label>Student</mat-label>
              <select matNativeControl formControlName="studentId" required>
                <option value=""></option>
                @for (s of gridStudents(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
              </select>
            </mat-form-field>
            <mat-form-field><mat-label>Start time</mat-label><input matInput type="time" step="900" formControlName="time" required /></mat-form-field>
            <mat-form-field><mat-label>Duration (minutes)</mat-label><input matInput type="number" min="15" max="480" step="15" formControlName="duration" required /></mat-form-field>
          </div>

          <mat-form-field>
            <mat-label>Work to be done</mat-label>
            <textarea matInput formControlName="description" rows="3" required></textarea>
          </mat-form-field>
        }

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
          @if (!id()) { <button mat-button type="button" (click)="step.set(1)">Back</button> }
          <a mat-button routerLink="/admin">Cancel</a>
        </div>
      }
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

  step = signal<1 | 2>(1);
  customer = signal<Customer | null>(null);
  matches = signal<Customer[]>([]);
  clashes = signal<Appointment[]>([]);
  error = signal('');
  busy = signal(false);
  force = false;
  /** The class/student an edited booking already has; stay selectable even if now inactive or off-schedule. */
  private booked = signal({ classId: '', studentId: '' });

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
  value = toSignal(this.form.valueChanges.pipe(map(() => this.form.getRawValue())), { initialValue: this.form.getRawValue() });

  private classes = resource({ loader: listClasses });
  private dateStr = computed(() => this.value().date);
  private classId = computed(() => this.value().classId);
  dateObj = computed(() => (this.dateStr() ? dayRange(this.dateStr())[0] : null));

  classesOnDate = computed(() =>
    (this.classes.value() ?? []).filter(
      (c) => (c.active && runsOn(c, this.dateStr())) || c.id === this.booked().classId,
    ),
  );

  /** Students and bookings for the chosen class and date. */
  grid = resource({
    params: () => (this.classId() && this.dateStr() ? `${this.dateStr()}|${this.classId()}` : undefined),
    loader: async ({ params }) => {
      const [date, classId] = params.split('|');
      const [students, bookings] = await Promise.all([listStudents(classId), dayAppointments(date, classId)]);
      return { students, bookings };
    },
  });
  gridStudents = computed(() =>
    (this.grid.value()?.students ?? []).filter((s) => s.active || s.id === this.booked().studentId),
  );
  gridBookings = computed(() =>
    (this.grid.value()?.bookings ?? []).filter((b) => b.status !== 'cancelled' && b.id !== this.id()),
  );

  slot = computed<Slot | null>(
    () => {
      const { studentId, time, duration } = this.value();
      if (!studentId || !time) return null;
      const [h, m] = time.split(':').map(Number);
      return { studentId, startMin: h * 60 + m, endMin: h * 60 + m + (duration || 0) };
    },
    { equal: (a, b) => a?.studentId === b?.studentId && a?.startMin === b?.startMin && a?.endMin === b?.endMin },
  );

  customerName = () => this.customer()?.name ?? this.value().name.trim();
  customerPhone = () => this.customer()?.phone ?? normalisePhone(this.value().phone);

  constructor() {
    effect(() => {
      const [id, customerId, date] = [this.id(), this.customerId(), this.date()];
      untracked(() => this.init(id, customerId, date));
    });
  }

  private async init(id?: string, customerId?: string, date?: string) {
    this.form.reset({ date: date || toDateStr(new Date()) });
    this.customer.set(null);
    this.matches.set([]);
    this.clashes.set([]);
    this.error.set('');
    this.booked.set({ classId: '', studentId: '' });
    this.step.set(1);
    if (id) {
      const a = await get<Appointment>('appointments', id);
      if (!a) return this.error.set('Booking not found.');
      this.booked.set({ classId: a.classId, studentId: a.studentId });
      this.customer.set(await get<Customer>('customers', a.customerId));
      this.form.patchValue({
        classId: a.classId,
        studentId: a.studentId,
        date: toDateStr(a.start.toDate()),
        time: toTimeStr(a.start.toDate()),
        duration: a.durationMins,
        description: a.description,
      });
      this.step.set(2);
    } else if (customerId) {
      const c = await get<Customer>('customers', customerId);
      if (c) this.pick(c);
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
    this.error.set('');
    this.step.set(2);
  }

  /** Step 1 -> 2 with a new customer (validated here, saved with the booking). */
  next() {
    this.customer.set(null);
    const v = this.form.getRawValue();
    const email = v.email.trim();
    if (!v.name.trim() || !isValidPhone(normalisePhone(v.phone))) {
      return this.error.set('Pick a customer from the list, or enter a name and a valid UK phone number.');
    }
    if (email && !isValidEmail(email)) return this.error.set('The customer email is not valid.');
    this.error.set('');
    this.step.set(2);
  }

  setDate(d: Date | null) {
    if (!d) return;
    this.form.patchValue({ date: toDateStr(d) });
    if (!this.classesOnDate().some((c) => c.id === this.classId())) this.form.patchValue({ classId: '', studentId: '' });
    this.clashes.set([]);
  }

  onSlot(s: Slot) {
    this.form.patchValue({ studentId: s.studentId, time: toHHMM(s.startMin), duration: s.endMin - s.startMin });
    this.clashes.set([]);
  }

  async submit() {
    const force = this.force;
    this.force = false;
    this.error.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return this.error.set('Pick a class and a time slot, and describe the work to be done.');
    }
    const v = this.form.getRawValue();

    const customer = this.customer();
    let newCustomer: NewCustomer | undefined;
    if (!customer) {
      const name = v.name.trim();
      newCustomer = {
        name, nameLower: name.toLowerCase(), phone: normalisePhone(v.phone),
        email: v.email.trim().toLowerCase(), notes: v.notes.trim(),
      };
    }

    const student = this.gridStudents().find((s) => s.id === v.studentId);
    if (!student) return this.error.set('Pick a student.');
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
