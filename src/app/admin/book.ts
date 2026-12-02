import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, ElementRef, inject, input, resource, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { Timestamp } from 'firebase/firestore';
import { map } from 'rxjs';
import {
  Appointment, Customer, dayAppointments, get, listClasses, listStudents, NewCustomer, saveBooking,
  searchCustomers, studentDay,
} from '../db';
import { dayRange, focusFirstInvalid, isValidEmail, isValidPhone, normalisePhone, overlaps, runsOn, shiftDate, toDateStr, toTimeStr } from '../util';
import { Slot, SlotGrid, toHHMM } from './slot-grid';

const SAVE_WAIT_MS = 10_000;
const text = (v = '', validators: ValidatorFn[] = []) => new FormControl(v, { nonNullable: true, validators });

@Component({
  selector: 'app-book',
  imports: [
    NgTemplateOutlet,
    DatePipe, ReactiveFormsModule, RouterLink, MatButtonModule, MatButtonToggleModule, MatDatepickerModule, MatFormFieldModule,
    MatInputModule, SlotGrid,
  ],
  host: { '(window:beforeunload)': 'dirty() ? $event.preventDefault() : null' },
  template: `
    <h1>{{ id() ? 'Edit booking' : 'New booking' }}</h1>
    @if (loading()) {
      <p class="hint" role="status">Loading the booking…</p>
    } @else if (loadFailed()) {
      <p class="error" role="alert">Couldn't load this booking. Check your connection.</p>
      <div class="row">
        <button mat-flat-button type="button" (click)="reload()">Try again</button>
        <a mat-button routerLink="/admin">Back to the day view</a>
      </div>
    } @else if (notFound()) {
      <p class="error" role="alert">This booking no longer exists. It may have been deleted.</p>
      <a mat-flat-button routerLink="/admin">Back to the day view</a>
    } @else {
    <p class="step" aria-live="polite">Step {{ step() }} of 2: {{ step() === 1 ? 'customer' : 'time and student' }}</p>
    <form [formGroup]="form" (ngSubmit)="step() === 1 ? next() : submit()" class="stack wide" [class.full]="step() === 2">
      @if (step() === 1) {
        <fieldset>
          <legend>Customer</legend>
          <mat-form-field>
            <mat-label>Phone number</mat-label>
            <input matInput type="tel" formControlName="phone" (input)="search()" autocomplete="off" data-focus />
            <mat-hint>Type to find an existing customer</mat-hint>
          </mat-form-field>
          @if (matches().length) {
            <ul class="matches" aria-label="Matching customers">
              @for (m of matches(); track m.id) {
                <li><button mat-stroked-button type="button" (click)="pick(m)">{{ m.name }}, {{ m.phone }}</button></li>
              }
            </ul>
            @if (!showNew()) {
              <p><button mat-button type="button" (click)="addNew()">Someone else? Add a new customer</button></p>
            }
          } @else if (searched()) {
            <p class="hint" role="status">No customer with that number yet. Add them below.</p>
          }
          @if (showNew()) {
            <mat-form-field><mat-label>Name</mat-label><input matInput formControlName="name" autocomplete="off" data-new /></mat-form-field>
            <mat-form-field><mat-label>Email (optional)</mat-label><input matInput type="email" formControlName="email" autocomplete="off" spellcheck="false" /></mat-form-field>
            <mat-form-field><mat-label>Notes (optional)</mat-label><textarea matInput formControlName="notes" rows="2"></textarea><mat-hint>Allergies, hair type, anything the student should know</mat-hint></mat-form-field>
          }
        </fieldset>
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <div class="row">
          <button mat-flat-button>Next</button>
          <a mat-button routerLink="/admin" [queryParams]="{ date: value().date }">Cancel</a>
        </div>
      } @else {
        <section class="customer-card" aria-label="Customer">
          <span class="avatar" aria-hidden="true">{{ customerName().charAt(0) }}</span>
          <div>
            <small>Booking for</small>
            <strong>{{ customerName() }}</strong>
            <span class="muted">{{ customerPhone() }}</span>
          </div>
          @if (!id()) { <button mat-stroked-button type="button" (click)="back()">Change</button> }
          @if (customer()?.notes) { <p class="notes"><strong>Notes</strong>{{ customer()?.notes }}</p> }
        </section>

        <div class="row">
          <mat-form-field>
            <mat-label>Date</mat-label>
            <input matInput [matDatepicker]="datePicker" [value]="dateObj()" (dateChange)="setDate($event.value)" required data-focus />
            <mat-datepicker-toggle matIconSuffix [for]="datePicker" />
            <mat-datepicker #datePicker />
          </mat-form-field>
          <button mat-button type="button" (click)="setDate(dayFromNow(0))">Today</button>
          <button mat-button type="button" (click)="setDate(dayFromNow(1))">Tomorrow</button>
          <mat-form-field>
            <mat-label>Class</mat-label>
            <select matNativeControl formControlName="classId" (change)="form.patchValue({ studentId: '' })" required>
              @if (!classesOnDate().length) { <option value="">{{ classes.hasValue() ? 'No classes set up for this day' : 'Choose a class' }}</option> }
              @for (c of classesOnDate(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
            </select>
            @if (classes.isLoading()) { <mat-hint>Loading classes…</mat-hint> }
          </mat-form-field>
        </div>
        @if (classes.hasValue() && value().date && !classesOnDate().length) {
          <div class="warning" role="status">
            <p><strong>No classes on {{ dateObj() | date: 'EEEE d MMMM' }}.</strong> Pick another date to book.</p>
            @if (nextClassDate(); as next) {
              <button mat-flat-button type="button" (click)="setDate(dayRange(next)[0])">Go to {{ dayRange(next)[0] | date: 'EEE d MMM' }}</button>
            } @else {
              <p>No class runs in the next 8 weeks. <a routerLink="/admin/classes">Check the class schedules</a></p>
            }
          </div>
        }
        @if (classes.error()) {
          <p class="error" role="alert">
            Couldn't load the classes. Check your connection.
            <button mat-button type="button" (click)="classes.reload()">Try again</button>
          </p>
        }

        @if (value().classId) {
        <div class="book-layout">
          <div>
          @if (grid.error()) {
            <p class="error" role="alert">
              Couldn't load the students and bookings. Check your connection.
              <button mat-button type="button" (click)="grid.reload()">Try again</button>
            </p>
          } @else if (!grid.hasValue()) {
            <p class="hint" role="status">Loading students and bookings…</p>
          } @else {
            <p class="hint">
              @if (touch) { Tap a student's column to book an hour there, then pick a length below. }
              @else { Click a student's column to book an hour there, or drag to set the length. }
              Shaded blocks are taken. The fields below do the same by keyboard.
            </p>
            <app-slot-grid [students]="gridStudents()" [bookings]="gridBookings()" [selection]="slot()" [clash]="liveClashes().length > 0" (selected)="onSlot($event)" />
          }
          @if (liveClashes().length && !clashes().length) {
            <p class="clash-note" role="status">
              {{ studentName() }} already has {{ clashText(liveClashes()) }}. Pick another time, or save to see your options.
            </p>
          }
          </div>

          <div class="book-details">
            <h2>Appointment</h2>
            <mat-form-field>
              <mat-label>Student</mat-label>
              <select matNativeControl formControlName="studentId" required>
                <option value="">Choose a student</option>
                @for (s of gridStudents(); track s.id) { <option [value]="s.id">{{ s.name }}</option> }
              </select>
            </mat-form-field>
            <div class="pair">
              <mat-form-field><mat-label>Start time</mat-label><input matInput type="time" step="900" formControlName="time" required data-time /></mat-form-field>
              <mat-form-field>
                <mat-label>Minutes</mat-label>
                <input matInput type="number" min="15" max="480" step="15" formControlName="duration" required />
                <mat-hint>{{ durationText() }}</mat-hint>
              </mat-form-field>
            </div>
            <mat-button-toggle-group class="lengths" hideSingleSelectionIndicator [value]="value().duration" (change)="form.patchValue({ duration: $event.value })" aria-label="Length">
              @for (d of lengths; track d.mins) { <mat-button-toggle [value]="d.mins">{{ d.label }}</mat-button-toggle> }
            </mat-button-toggle-group>
            <mat-form-field>
              <mat-label>Work to be done</mat-label>
              <textarea matInput formControlName="description" rows="4" required></textarea>
            </mat-form-field>

            @if (clashes().length) {
              <div class="warning" role="alert">
                <p><strong>{{ studentName() }} already has {{ clashText(clashes()) }}.</strong></p>
                <ul>
                  @for (a of clashes(); track a.id) {
                    <li>{{ a.start.toDate() | date: 'HH:mm' }}–{{ a.end.toDate() | date: 'HH:mm' }} {{ a.customerName }}: {{ a.description }}</li>
                  }
                </ul>
                <div class="row">
                  <button mat-flat-button type="button" (click)="chooseAnother()">Choose another time</button>
                  <button mat-stroked-button type="button" class="danger" (click)="bookAnyway()" [disabled]="busy()">Book anyway</button>
                </div>
              </div>
            }
            <ng-container [ngTemplateOutlet]="bar" />
          </div>
        </div>
        } @else {
          <ng-container [ngTemplateOutlet]="bar" />
        }

        <ng-template #bar>
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <div class="book-bar">
          @if (slot(); as s) {
            <p class="book-summary"><strong>{{ studentName() }}</strong><span>{{ hhmm(s.startMin) }}–{{ hhmm(s.endMin) }}</span></p>
          } @else if (value().classId) {
            <p class="book-summary empty">Pick a student and a start time</p>
          }
          @if (value().classId && !clashes().length) {
            <button mat-flat-button [disabled]="busy()">{{ busy() ? 'Saving…' : id() ? 'Save changes' : 'Book appointment' }}</button>
          }
          <div class="book-secondary">
            @if (!id()) { <button mat-button type="button" (click)="back()">Back</button> }
            <a mat-button routerLink="/admin" [queryParams]="{ date: value().date }">Cancel</a>
          </div>
        </div>
        </ng-template>
      }
    </form>
    }
  `,
})
export class Book {
  private router = inject(Router);
  private snack = inject(MatSnackBar);
  private host: HTMLElement = inject(ElementRef).nativeElement;
  /** Route param: appointment being edited. */
  id = input<string>();
  /** Query params: prefill customer and/or date. */
  customerId = input<string>();
  date = input<string>();

  step = signal<1 | 2>(1);
  customer = signal<Customer | null>(null);
  matches = signal<Customer[]>([]);
  /** Clashes found by the save-time check. Cleared whenever the slot changes. */
  clashes = signal<Appointment[]>([]);
  error = signal('');
  busy = signal(false);
  notFound = signal(false);
  loading = signal(false);
  loadFailed = signal(false);
  /** Bumped on every init so a slow load cannot overwrite a newer one. */
  private run = 0;
  readonly touch = !!globalThis.matchMedia?.('(pointer: coarse)').matches;
  readonly hhmm = toHHMM;
  readonly lengths = [
    { mins: 30, label: '30 min' }, { mins: 45, label: '45 min' }, { mins: 60, label: '1 hr' }, { mins: 90, label: '1½ hr' },
  ];
  /** Step 1: a phone search has returned / the user asked to add a new customer. */
  searched = signal(false);
  private addingNew = signal(false);
  private force = false;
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
  showNew = computed(() => this.addingNew() || (this.searched() && !this.matches().length) || !!this.value().name);

  protected classes = resource({ loader: listClasses });
  private dateStr = computed(() => this.value().date);
  private classId = computed(() => this.value().classId);
  dateObj = computed(() => (this.dateStr() ? dayRange(this.dateStr())[0] : null));

  classesOnDate = computed(() =>
    (this.classes.hasValue() ? this.classes.value() : []).filter(
      (c) => (c.active && runsOn(c, this.dateStr())) || c.id === this.booked().classId,
    ),
  );

  protected dayRange = dayRange;
  /** Next date (within 8 weeks) any active class runs, when none runs on the chosen date. */
  nextClassDate = computed(() => {
    const list = (this.classes.hasValue() ? this.classes.value() : []).filter((c) => c.active);
    for (let n = 1; n <= 56 && this.dateStr(); n++) {
      const d = shiftDate(this.dateStr(), 'day', n);
      if (list.some((c) => runsOn(c, d))) return d;
    }
    return null;
  });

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
    (this.grid.hasValue() ? this.grid.value().students : []).filter((s) => s.active || s.id === this.booked().studentId),
  );
  gridBookings = computed(() =>
    (this.grid.hasValue() ? this.grid.value().bookings : []).filter((b) => b.status !== 'cancelled' && b.id !== this.id()),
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

  /** Bookings already on the grid that overlap the selection: warns before Save. */
  liveClashes = computed(() => {
    const s = this.slot();
    if (!s) return [];
    const [start, end] = [this.at(s.startMin), this.at(s.endMin)];
    return this.gridBookings().filter((b) => b.studentId === s.studentId && overlaps(start, end, b.start.toDate(), b.end.toDate()));
  });
  studentName = computed(() => this.gridStudents().find((s) => s.id === this.value().studentId)?.name ?? 'This student');
  durationText = computed(() => {
    const d = Math.round(this.value().duration || 0);
    const [h, m] = [Math.floor(d / 60), d % 60];
    return [h && `${h} hr`, m && `${m} min`].filter(Boolean).join(' ');
  });

  /** The fields a person types or picks; the auto-chosen class and default date don't count as edits. */
  private snap = () => {
    const { phone, name, email, notes, studentId, time, duration, description } = this.form.getRawValue();
    return JSON.stringify([phone, name, email, notes, studentId, time, duration, description]);
  };
  private clean = this.snap();
  dirty = () => !this.loading() && this.snap() !== this.clean;

  customerName = () => this.customer()?.name ?? this.value().name.trim();
  customerPhone = () => this.customer()?.phone ?? normalisePhone(this.value().phone);

  constructor() {
    effect(() => {
      const [id, customerId, date] = [this.id(), this.customerId(), this.date()];
      untracked(() => this.init(id, customerId, date));
    });
    // A clash list is only true for the slot it was checked against; any edit makes it stale.
    effect(() => {
      this.slot();
      untracked(() => this.clashes.set([]));
    });
    // Default to the first class that day; the grid always has a class to show.
    effect(() => {
      const cs = this.classesOnDate();
      if (cs.length && !untracked(this.classId)) untracked(() => this.form.patchValue({ classId: cs[0].id }));
    });
  }

  private at(min: number) {
    return new Date(`${this.dateStr()}T${toHHMM(min)}`);
  }

  dayFromNow(n: number) {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return d;
  }

  clashText(list: Appointment[]) {
    return list
      .map((a) => `${a.customerName} at ${toTimeStr(a.start.toDate())}–${toTimeStr(a.end.toDate())}`)
      .join(' and ');
  }

  /** Change step and put focus on its first field. */
  toStep(n: 1 | 2) {
    this.step.set(n);
    this.focus('[data-focus]');
  }

  private focus(selector: string) {
    setTimeout(() => this.host.querySelector<HTMLElement>(selector)?.focus());
  }

  addNew() {
    this.addingNew.set(true);
    this.focus('[data-new]');
  }

  chooseAnother() {
    this.clashes.set([]);
    this.focus('[data-time]');
  }

  bookAnyway() {
    this.force = true;
    this.submit();
  }

  reload() {
    this.init(this.id(), this.customerId(), this.date());
  }

  private async init(id?: string, customerId?: string, date?: string) {
    const run = ++this.run;
    this.form.reset({ date: date || toDateStr(new Date()) });
    this.loadFailed.set(false);
    this.customer.set(null);
    this.matches.set([]);
    this.clashes.set([]);
    this.error.set('');
    this.notFound.set(false);
    this.searched.set(false);
    this.addingNew.set(false);
    this.booked.set({ classId: '', studentId: '' });
    this.step.set(1);
    this.clean = this.snap();
    if (!id && !customerId) return this.focus('[data-focus]');
    this.loading.set(true);
    try {
      await this.load(run, id, customerId);
    } catch {
      if (run === this.run) this.loadFailed.set(true);
    } finally {
      if (run === this.run) this.loading.set(false);
    }
  }

  /** Edit: the booking and its customer. New with ?customerId: that customer. */
  private async load(run: number, id?: string, customerId?: string) {
    if (id) {
      const a = await get<Appointment>('appointments', id);
      const c = a && (await get<Customer>('customers', a.customerId));
      if (run !== this.run) return;
      if (!a) return this.notFound.set(true);
      this.booked.set({ classId: a.classId, studentId: a.studentId });
      this.customer.set(c);
      this.form.patchValue({
        classId: a.classId,
        studentId: a.studentId,
        date: toDateStr(a.start.toDate()),
        time: toTimeStr(a.start.toDate()),
        duration: a.durationMins,
        description: a.description,
      });
      this.clean = this.snap();
      this.toStep(2);
    } else if (customerId) {
      const c = await get<Customer>('customers', customerId);
      if (run !== this.run) return;
      if (c) this.pick(c);
      else this.focus('[data-focus]');
    }
  }

  async search() {
    const term = this.form.controls.phone.value;
    if (term.trim().length < 3) {
      this.searched.set(false);
      return this.matches.set([]);
    }
    let found: Customer[];
    try {
      found = await searchCustomers(term);
    } catch {
      if (this.form.controls.phone.value === term) this.error.set("Couldn't search customers. Check your connection.");
      return;
    }
    if (this.form.controls.phone.value !== term) return; // ignore stale responses
    this.error.set('');
    this.matches.set(found);
    this.searched.set(true);
  }

  pick(c: Customer) {
    this.customer.set(c);
    this.matches.set([]);
    this.searched.set(false);
    this.error.set('');
    this.toStep(2);
  }

  /** Back to step 1, keeping a picked customer as the one match so Next/Enter continues with them. */
  back() {
    const c = this.customer();
    if (c) {
      this.matches.set([c]);
      this.searched.set(true);
      this.form.patchValue({ phone: c.phone });
    }
    this.toStep(1);
  }

  /** Step 1 -> 2 with a new customer (validated here, saved with the booking). */
  async next() {
    // Enter with exactly one match on screen picks it.
    if (this.matches().length === 1 && !this.showNew()) return this.pick(this.matches()[0]);
    if (this.matches().length && !this.showNew()) {
      return this.error.set('Pick the customer from the list, or add a new customer.');
    }
    this.customer.set(null);
    const v = this.form.getRawValue();
    const email = v.email.trim();
    if (!v.name.trim() || !isValidPhone(normalisePhone(v.phone))) {
      return this.error.set('Pick a customer from the list, or enter a name and a valid UK phone number.');
    }
    if (email && !isValidEmail(email)) return this.error.set('The customer email is not valid.');
    // Never create a second customer with the same number.
    const phone = normalisePhone(v.phone);
    try {
      const same = (await searchCustomers(phone)).filter((c) => c.phone === phone);
      if (same.length) {
        this.matches.set(same);
        this.addingNew.set(false);
        this.form.patchValue({ name: '', email: '', notes: '' });
        return this.error.set(`${same[0].name} already has this number. Pick them above.`);
      }
    } catch {
      return this.error.set("Couldn't check for an existing customer. Check your connection and try again.");
    }
    this.error.set('');
    this.toStep(2);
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
      focusFirstInvalid(this.host);
      return this.error.set(this.missing());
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

    const checked = this.slot();
    const who = (customer?.name ?? newCustomer!.name).split(' ')[0];
    let savedId: string | undefined;
    this.busy.set(true);
    try {
      if (!force) {
        // ponytail: client-side check, not transactional; see SPEC §6.
        const clashes = (await studentDay(student.id, v.date)).filter(
          (a) => a.id !== this.id() && a.status !== 'cancelled' && overlaps(start, end, a.start.toDate(), a.end.toDate()),
        );
        if (this.slot() !== checked) return; // slot changed while checking; the user saves again
        this.clashes.set(clashes);
        if (clashes.length) return;
      }
      const pending = saveBooking(this.id() ?? null, {
        customerId: customer?.id ?? '',
        customerName: customer?.name ?? newCustomer!.name,
        customerPhone: customer?.phone ?? newCustomer!.phone,
        customerNotes: customer?.notes ?? newCustomer!.notes,
        studentId: student.id,
        studentName: student.name,
        studentEmail: student.email,
        classId: student.classId,
        start: Timestamp.fromDate(start),
        durationMins,
        end: Timestamp.fromDate(end),
        description: v.description.trim(),
      }, newCustomer);
      // Offline, Firestore keeps the write and only resolves once the server has it. Don't leave "Saving…" up forever.
      savedId = await Promise.race([pending, new Promise<undefined>((r) => setTimeout(r, SAVE_WAIT_MS))]);
      if (!savedId) {
        pending.catch(() =>
          this.snack.open(`Couldn't save ${who}'s booking. Open the day view and book it again.`, 'OK'),
        );
      }
    } catch {
      return this.error.set("Couldn't save the booking. Check your connection and try again.");
    } finally {
      this.busy.set(false);
    }

    const when = start.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const saved = !savedId
      ? `No connection right now. ${who}'s booking is saved on this device and will sync when you're back online. Keep this tab open.`
      : this.id() ? `Saved. ${who} with ${student.name}, ${when}` : `Booked! ${who} with ${student.name}, ${when} ✨`;
    this.clean = this.snap();
    await this.router.navigate(['/admin'], { queryParams: { date: v.date, fresh: savedId } });
    this.snack.open(saved, 'OK', { duration: savedId ? 6000 : 12000 });
  }

  /** The first thing the form still needs, in the order the page asks for it. */
  private missing() {
    const c = this.form.controls;
    if (c.classId.invalid) return 'Choose a class.';
    if (c.studentId.invalid || c.time.invalid) return 'Pick a time on the grid, or choose a student and a start time.';
    if (c.duration.invalid) return 'Duration must be between 15 and 480 minutes.';
    return 'Describe the work to be done.';
  }
}
