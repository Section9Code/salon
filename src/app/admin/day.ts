import { DatePipe } from '@angular/common';
import { Component, input, linkedSignal, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { dayAppointments, listClasses, setStatus, Status } from '../db';
import { dayRange, toDateStr } from '../util';

@Component({
  selector: 'app-day',
  imports: [DatePipe, RouterLink, MatButtonModule],
  template: `
    <div class="row">
      <button mat-stroked-button (click)="shift(-1)" aria-label="Previous day">‹</button>
      <input type="date" [value]="day()" (change)="day.set($any($event.target).value || today())" aria-label="Date" />
      <button mat-stroked-button (click)="shift(1)" aria-label="Next day">›</button>
      <button mat-button (click)="day.set(today())">Today</button>
      <select (change)="classId.set($any($event.target).value)" aria-label="Class">
        <option value="">All classes</option>
        @for (c of classes.value(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
      </select>
      <span class="spacer"></span>
      <a mat-flat-button routerLink="/admin/book" [queryParams]="{ date: day() }">New booking</a>
    </div>

    <h1>{{ dayStart() | date: 'EEEE d MMMM y' }}</h1>

    @if (appts.error()) { <p class="error" role="alert">Could not load appointments.</p> }
    <table>
      <thead>
        <tr><th>Time</th><th>Customer</th><th>Student</th><th>Class</th><th>Work</th><th>Status</th><th></th></tr>
      </thead>
      <tbody>
        @for (a of appts.value(); track a.id) {
          <tr [class.cancelled]="a.status === 'cancelled'">
            <td>{{ a.start.toDate() | date: 'HH:mm' }}–{{ a.end.toDate() | date: 'HH:mm' }}</td>
            <td><a [routerLink]="['/admin/customers', a.customerId]">{{ a.customerName }}</a><br /><small>{{ a.customerPhone }}</small></td>
            <td>{{ a.studentName }}</td>
            <td>{{ className(a.classId) }}</td>
            <td class="wrap">{{ a.description }}</td>
            <td>{{ a.status }}</td>
            <td class="actions">
              <a mat-button [routerLink]="['/admin/book', a.id]">Edit</a>
              @if (a.status === 'booked') {
                <button mat-button (click)="mark(a.id, 'completed')">Completed</button>
                <button mat-button (click)="mark(a.id, 'no-show')">No-show</button>
                <button mat-button (click)="mark(a.id, 'cancelled')">Cancel</button>
              } @else {
                <button mat-button (click)="mark(a.id, 'booked')">Re-open</button>
              }
            </td>
          </tr>
        } @empty {
          <tr><td colspan="7">{{ appts.isLoading() ? 'Loading…' : 'No appointments.' }}</td></tr>
        }
      </tbody>
    </table>
  `,
})
export class Day {
  /** Optional ?date=YYYY-MM-DD */
  date = input<string>();
  today = () => toDateStr(new Date());
  day = linkedSignal(() => this.date() || this.today());
  classId = signal('');
  dayStart = () => dayRange(this.day())[0];

  classes = resource({ loader: listClasses });
  appts = resource({
    params: () => ({ day: this.day(), classId: this.classId() }),
    loader: ({ params }) => dayAppointments(params.day, params.classId || undefined),
  });

  className(id: string) {
    return this.classes.value()?.find((c) => c.id === id)?.name ?? '';
  }

  shift(days: number) {
    const d = this.dayStart();
    d.setDate(d.getDate() + days);
    this.day.set(toDateStr(d));
  }

  async mark(id: string, status: Status) {
    await setStatus(id, status);
    this.appts.reload();
  }
}
