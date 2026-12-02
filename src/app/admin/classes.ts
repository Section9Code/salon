import { DatePipe } from '@angular/common';
import { Component, ElementRef, inject, resource, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { listClasses, SalonClass, save } from '../db';
import { dayRange, focusFirstInvalid, toDateStr, WEEKDAYS } from '../util';

/** Mon-first order for display. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];

@Component({
  selector: 'app-classes',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, MatButtonModule, MatCheckboxModule, MatDatepickerModule, MatFormFieldModule, MatInputModule],
  host: { '(window:beforeunload)': 'dirty() ? $event.preventDefault() : null' },
  template: `
    <h1>Classes</h1>
    @if (classes.error()) {
      <p class="error" role="alert">
        Couldn't load the classes. Check your connection.
        <button mat-button type="button" (click)="classes.reload()">Try again</button>
      </p>
    } @else {
    <table>
      <thead><tr><th>Name</th><th>Runs</th><th>Active</th><th></th></tr></thead>
      <tbody>
        @for (c of classes.hasValue() ? classes.value() : []; track c.id) {
          <tr [class.cancelled]="!c.active">
            <td><a [routerLink]="c.id">{{ c.name }}</a>@if (c.description) {<br /><small>{{ c.description }}</small>}</td>
            <td class="wrap">
              @if (c.startDate) {
                {{ dayNames(c.days) }} · {{ date(c.startDate) | date: 'd MMM y' }} – {{ date(c.endDate) | date: 'd MMM y' }}
                @if (c.excludedDates.length) { <br /><small>{{ c.excludedDates.length }} {{ c.excludedDates.length === 1 ? 'day' : 'days' }} off</small> }
              } @else {
                <span class="error">No schedule</span>
              }
            </td>
            <td>{{ c.active ? 'Yes' : 'No' }}</td>
            <td class="actions">
              <a mat-stroked-button [routerLink]="c.id">Students</a>
              <button mat-button (click)="edit(c)">Edit</button>
              <button mat-button (click)="toggle(c)">{{ c.active ? 'Deactivate' : 'Activate' }}</button>
            </td>
          </tr>
        } @empty {
          <tr><td colspan="4">{{ classes.isLoading() ? 'Loading…' : 'No classes yet.' }}</td></tr>
        }
      </tbody>
    </table>
    }

    <h2>{{ editing() ? 'Edit class' : 'Add a class' }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" class="stack">
      <mat-form-field>
        <mat-label>Name</mat-label>
        <input matInput name="name" formControlName="name" autocomplete="off" required />
        <mat-error>Enter a name.</mat-error>
      </mat-form-field>
      <mat-form-field><mat-label>Description (optional)</mat-label><input matInput name="description" formControlName="description" autocomplete="off" /></mat-form-field>

      <fieldset>
        <legend>Runs every</legend>
        <div class="row">
          @for (d of week; track d) {
            <mat-checkbox [checked]="days().includes(d)" (change)="toggleDay(d)">{{ weekdays[d] }}</mat-checkbox>
          }
        </div>
        <div class="row">
          <mat-form-field>
            <mat-label>From</mat-label>
            <input matInput [matDatepicker]="fromPicker" formControlName="startDate" required />
            <mat-datepicker-toggle matIconSuffix [for]="fromPicker" />
            <mat-datepicker #fromPicker />
          </mat-form-field>
          <mat-form-field>
            <mat-label>Until</mat-label>
            <input matInput [matDatepicker]="untilPicker" [min]="form.controls.startDate.value" formControlName="endDate" required />
            <mat-datepicker-toggle matIconSuffix [for]="untilPicker" />
            <mat-datepicker #untilPicker [startAt]="form.controls.startDate.value" />
          </mat-form-field>
        </div>
      </fieldset>

      <fieldset>
        <legend>Days off (holidays, half term)</legend>
        <mat-form-field>
          <mat-label>Add a day off</mat-label>
          <input matInput [matDatepicker]="offPicker" [matDatepickerFilter]="classDay"
                 [min]="form.controls.startDate.value" [max]="form.controls.endDate.value"
                 (dateChange)="addOff($event.value); $event.target.value = null" />
          <mat-datepicker-toggle matIconSuffix [for]="offPicker" />
          <mat-datepicker #offPicker [startAt]="form.controls.startDate.value" />
          <mat-hint>Only days the class runs can be picked.</mat-hint>
        </mat-form-field>
        @if (excluded().length) {
          <ul class="matches" aria-label="Days off">
            @for (d of excluded(); track d) {
              <li><button mat-stroked-button type="button" (click)="removeOff(d)" [attr.aria-label]="'Remove ' + d">{{ date(d) | date: 'EEE d MMM y' }} <span aria-hidden="true">✕</span></button></li>
            }
          </ul>
        }
      </fieldset>

      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      <div class="row">
        <button mat-flat-button [disabled]="busy()">{{ busy() ? 'Saving…' : editing() ? 'Save' : 'Add class' }}</button>
        @if (editing()) { <button mat-button type="button" (click)="cancel()">Cancel</button> }
      </div>
    </form>
  `,
})
export class Classes {
  private host: HTMLElement = inject(ElementRef).nativeElement;
  week = WEEK;
  weekdays = WEEKDAYS;
  classes = resource({ loader: listClasses });
  editing = signal<string | null>(null);
  days = signal<number[]>([]);
  excluded = signal<string[]>([]);
  error = signal('');
  busy = signal(false);
  form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    description: new FormControl('', { nonNullable: true, validators: Validators.maxLength(1000) }),
    startDate: new FormControl<Date | null>(null, Validators.required),
    endDate: new FormControl<Date | null>(null, Validators.required),
  });
  /** What the form held when last loaded or cleared; any difference is an unsaved edit. */
  private snap = () => JSON.stringify([this.form.getRawValue(), this.days(), this.excluded()]);
  private clean = this.snap();
  dirty = () => this.snap() !== this.clean;

  /** Day-off picker only offers weekdays the class runs. */
  classDay = (d: Date | null) => !!d && this.days().includes(d.getDay());

  date = (d: string) => dayRange(d)[0];
  dayNames = (days: number[]) => WEEK.filter((d) => days.includes(d)).map((d) => WEEKDAYS[d]).join(', ');

  toggleDay(d: number) {
    this.days.update((ds) => (ds.includes(d) ? ds.filter((x) => x !== d) : [...ds, d].sort()));
  }

  addOff(date: Date | null) {
    const d = date && toDateStr(date);
    if (d && !this.excluded().includes(d)) this.excluded.update((xs) => [...xs, d].sort());
  }

  removeOff(d: string) {
    this.excluded.update((xs) => xs.filter((x) => x !== d));
  }

  edit(c: SalonClass) {
    this.editing.set(c.id);
    this.form.setValue({
      name: c.name,
      description: c.description,
      startDate: c.startDate ? this.date(c.startDate) : null,
      endDate: c.endDate ? this.date(c.endDate) : null,
    });
    this.days.set(c.days ?? []);
    this.excluded.set(c.excludedDates ?? []);
    this.error.set('');
    this.clean = this.snap();
  }

  cancel() {
    this.editing.set(null);
    this.form.reset();
    this.days.set([]);
    this.excluded.set([]);
    this.error.set('');
    this.clean = this.snap();
  }

  async submit() {
    const v = this.form.getRawValue();
    if (this.form.invalid || !this.days().length || !v.startDate || !v.endDate) {
      this.form.markAllAsTouched();
      focusFirstInvalid(this.host);
      return this.error.set('Enter a name, at least one weekday, and valid from/until dates.');
    }
    const startDate = toDateStr(v.startDate);
    const endDate = toDateStr(v.endDate);
    if (endDate < startDate) return this.error.set('“Until” must be on or after “From”.');
    const data = {
      name: v.name.trim(),
      description: v.description.trim(),
      days: this.days(),
      startDate,
      endDate,
      // Days off outside the range are dropped.
      excludedDates: this.excluded().filter((d) => d >= startDate && d <= endDate),
    };
    this.busy.set(true);
    try {
      await save('classes', this.editing(), this.editing() ? data : { ...data, active: true });
    } catch {
      return this.error.set("Couldn't save the class. Check your connection and try again.");
    } finally {
      this.busy.set(false);
    }
    this.cancel();
    this.classes.reload();
  }

  async toggle(c: SalonClass) {
    this.error.set('');
    try {
      await save('classes', c.id, { active: !c.active });
    } catch {
      return this.error.set(`Couldn't update ${c.name}. Check your connection and try again.`);
    }
    this.classes.reload();
  }
}
