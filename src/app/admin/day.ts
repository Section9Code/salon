import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, input, linkedSignal, resource, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { Appointment, listClasses, listStudents, rangeAppointments, setStatus, Status } from '../db';
import { SlotGrid } from './slot-grid';
import { datesIn, dayRange, runsOn, shiftDate, toDateStr, View, viewRange } from '../util';

@Component({
  selector: 'app-day',
  imports: [
    DatePipe, RouterLink, MatButtonModule, MatButtonToggleModule, MatDatepickerModule, MatFormFieldModule, MatInputModule, SlotGrid,
  ],
  template: `
    <div class="row">
      <mat-button-toggle-group [value]="view()" (change)="view.set($event.value)" aria-label="View">
        <mat-button-toggle value="day">Day</mat-button-toggle>
        <mat-button-toggle value="week">Week</mat-button-toggle>
        <mat-button-toggle value="month">Month</mat-button-toggle>
      </mat-button-toggle-group>
      @if (view() === 'day') {
        <mat-button-toggle-group [value]="layout()" (change)="layout.set($event.value)" aria-label="Show as">
          <mat-button-toggle value="list">List</mat-button-toggle>
          <mat-button-toggle value="chart">Chart</mat-button-toggle>
        </mat-button-toggle-group>
      }
      <button mat-stroked-button (click)="shift(-1)" [attr.aria-label]="'Previous ' + view()"><span aria-hidden="true">‹</span></button>
      <button mat-stroked-button (click)="shift(1)" [attr.aria-label]="'Next ' + view()"><span aria-hidden="true">›</span></button>
      <button mat-button (click)="day.set(today())">Today</button>
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>Go to date</mat-label>
        <input matInput [matDatepicker]="picker" [value]="dayStart()" (dateChange)="$event.value && day.set(toDateStr($event.value))" />
        <mat-datepicker-toggle matIconSuffix [for]="picker" />
        <mat-datepicker #picker />
      </mat-form-field>
      <select (change)="classId.set($any($event.target).value)" aria-label="Class">
        <option value="">All classes</option>
        @for (c of classList(); track c.id) { <option [value]="c.id" [selected]="c.id === classId()">{{ c.name }}</option> }
      </select>
      <span class="spacer"></span>
      <a mat-flat-button routerLink="/admin/book" [queryParams]="{ date: day() }">New booking</a>
    </div>

    <h1>
      @switch (view()) {
        @case ('day') { {{ range()[0] | date: 'EEEE d MMMM y' }} }
        @case ('week') { Week of {{ range()[0] | date: 'd MMM' }} – {{ lastDay() | date: 'd MMM y' }} }
        @case ('month') { {{ range()[0] | date: 'MMMM y' }} }
      }
    </h1>

    @if (appts.error()) {
      <p class="error" role="alert">
        Couldn't load the appointments. Check your connection.
        <button mat-button (click)="appts.reload()">Try again</button>
      </p>
    } @else if (chart()) {
      @if (students.error()) {
        <p class="error" role="alert">
          Couldn't load the students. Check your connection.
          <button mat-button (click)="students.reload()">Try again</button>
        </p>
      } @else if (!students.hasValue() || !appts.hasValue()) {
        <p class="hint" role="status">Loading…</p>
      } @else if (!chartStudents().length) {
        <p class="hint">No classes run on this day.</p>
      } @else {
        <p class="hint">Students across the top, grouped by class. Select a booking to open it.</p>
        <app-slot-grid [readonly]="true" [students]="chartStudents()" [bookings]="chartBookings()" [classNames]="classNames()" />
      }
    } @else {
    <table>
      <thead>
        <tr><th>Time</th><th>Customer</th><th>Student</th><th>Class</th><th>Work</th><th>Status</th><th></th></tr>
      </thead>
      @for (g of groups(); track g.date) {
        <tbody>
          <tr class="day-head" [class.today]="g.date === today()">
            <th colspan="7">
              {{ g.start | date: 'EEEE d MMMM' }}
              <small>
                · @if (g.running.length) { {{ g.running.join(', ') }} } @else { no classes }
              </small>
            </th>
          </tr>
          @for (a of g.appts; track a.id) {
            <tr [class.cancelled]="a.status === 'cancelled'" [class.fresh]="a.id === fresh()">
              <td>{{ a.start.toDate() | date: 'HH:mm' }}–{{ a.end.toDate() | date: 'HH:mm' }}</td>
              <td><a [routerLink]="['/admin/customers', a.customerId]">{{ a.customerName }}</a><br /><small>{{ a.customerPhone }}</small></td>
              <td>{{ a.studentName }}</td>
              <td>{{ className(a.classId) }}</td>
              <td class="wrap">{{ a.description }}</td>
              <td><span class="status" [attr.data-status]="a.status">{{ a.status }}</span></td>
              <td class="actions">
                <a mat-button [routerLink]="['/admin/book', a.id]">Edit</a>
                @if (a.status === 'booked') {
                  <button mat-button (click)="mark(a, 'completed')">Completed</button>
                  <button mat-button (click)="mark(a, 'no-show')">No-show</button>
                  <button mat-button (click)="mark(a, 'cancelled')">Cancel</button>
                } @else {
                  <button mat-button (click)="mark(a, 'booked')">Re-open</button>
                }
              </td>
            </tr>
          } @empty {
            <tr><td colspan="7" class="empty">{{ appts.isLoading() ? 'Loading…' : 'No appointments.' }}</td></tr>
          }
        </tbody>
      } @empty {
        <tbody><tr><td colspan="7">{{ appts.isLoading() ? 'Loading…' : 'No appointments this month.' }}</td></tr></tbody>
      }
    </table>
    }
  `,
})
export class Day {
  private router = inject(Router);
  private snack = inject(MatSnackBar);
  /** Optional ?date=YYYY-MM-DD, ?view=week|month, ?class=<id>. The page writes them back so a reload or link keeps the view. */
  date = input<string>();
  viewParam = input<string | undefined>(undefined, { alias: 'view' });
  classParam = input<string | undefined>(undefined, { alias: 'class' });
  /** Optional ?fresh=<appointment id>: the booking just saved, highlighted once. */
  fresh = input<string>();
  today = () => toDateStr(new Date());
  toDateStr = toDateStr;
  view = linkedSignal<View>(() => (['week', 'month'].includes(this.viewParam() ?? '') ? (this.viewParam() as View) : 'day'));
  day = linkedSignal(() => this.date() || this.today());
  private loadedOn = this.today();
  classId = linkedSignal(() => this.classParam() ?? '');
  layoutParam = input<string | undefined>(undefined, { alias: 'layout' });
  layout = linkedSignal<'list' | 'chart'>(() => (this.layoutParam() === 'chart' ? 'chart' : 'list'));
  chart = computed(() => this.view() === 'day' && this.layout() === 'chart');
  dayStart = computed(() => dayRange(this.day())[0]);
  range = computed(() => viewRange(this.day(), this.view()));
  lastDay = computed(() => new Date(this.range()[1].getTime() - 1));

  classes = resource({ loader: listClasses });
  classList = computed(() => (this.classes.hasValue() ? this.classes.value() : []));
  appts = resource({
    params: () => ({ range: this.range(), classId: this.classId() }),
    loader: ({ params }) => rangeAppointments(params.range[0], params.range[1], params.classId || undefined),
  });

  /** Day and week show every day; month only days that have appointments. */
  groups = computed(() => {
    const byDay = new Map<string, Appointment[]>();
    for (const a of this.appts.hasValue() ? this.appts.value() : []) {
      const key = toDateStr(a.start.toDate());
      byDay.set(key, [...(byDay.get(key) ?? []), a]);
    }
    const [from, to] = this.range();
    const dates = this.view() === 'month' ? [...byDay.keys()] : datesIn(from, to);
    const classes = this.classList().filter((c) => c.active);
    return dates.map((date) => ({
      date,
      start: dayRange(date)[0],
      appts: byDay.get(date) ?? [],
      running: classes.filter((c) => runsOn(c, date)).map((c) => c.name),
    }));
  });

  /** Chart: the chosen class, else every class running that day or with a booking on it. */
  private chartClassIds = computed(() => {
    if (!this.chart()) return undefined;
    if (this.classId()) return [this.classId()];
    const booked = new Set((this.appts.hasValue() ? this.appts.value() : []).map((a) => a.classId));
    return this.classList().filter((c) => (c.active && runsOn(c, this.day())) || booked.has(c.id)).map((c) => c.id);
  }, { equal: (a, b) => a?.join() === b?.join() });
  students = resource({
    params: () => this.chartClassIds(),
    loader: async ({ params }) => (await Promise.all(params.map(listStudents))).flat(),
  });
  chartBookings = computed(() => (this.appts.hasValue() ? this.appts.value() : []).filter((a) => a.status !== 'cancelled'));
  chartStudents = computed(() => {
    const booked = new Set(this.chartBookings().map((a) => a.studentId));
    return (this.students.hasValue() ? this.students.value() : []).filter((s) => s.active || booked.has(s.id));
  });
  classNames = computed(() => Object.fromEntries(this.classList().map((c) => [c.id, c.name])));

  className(id: string) {
    return this.classList().find((c) => c.id === id)?.name ?? '';
  }

  constructor() {
    // A tab left open overnight: move on from yesterday, so New booking does not prefill a past date.
    const timer = setInterval(() => {
      const today = this.today();
      if (today === this.loadedOn) return;
      if (this.day() === this.loadedOn) this.day.set(today);
      this.loadedOn = today;
    }, 30_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    effect(() => {
      const queryParams = {
        date: this.day() === this.today() ? null : this.day(),
        view: this.view() === 'day' ? null : this.view(),
        layout: this.layout() === 'chart' ? 'chart' : null,
        class: this.classId() || null,
      };
      untracked(() => this.router.navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl: true }));
    });
  }

  shift(n: number) {
    this.day.set(shiftDate(this.day(), this.view(), n));
  }

  /** Change a booking's status, with an Undo in the snackbar. */
  async mark(a: Appointment, status: Status, undoable = true) {
    try {
      await setStatus(a.id, status);
    } catch {
      this.snack.open(`Couldn't update ${a.customerName}'s booking. Check your connection and try again.`, 'OK');
      return;
    }
    this.appts.reload();
    if (!undoable) return;
    const done = status === 'booked' ? 're-opened' : `marked ${status}`;
    this.snack
      .open(`${a.customerName}'s booking ${done}.`, 'Undo', { duration: 6000 })
      .onAction()
      .subscribe(() => this.mark(a, a.status, false));
  }
}
