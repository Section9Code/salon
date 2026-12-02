import { Component, ElementRef, inject, input, resource, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { get, listStudents, SalonClass, save, Student, updateStudent } from '../db';
import { focusFirstInvalid } from '../util';

@Component({
  selector: 'app-class-detail',
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule],
  host: { '(window:beforeunload)': 'dirty() ? $event.preventDefault() : null' },
  template: `
    <p><a routerLink="/admin/classes"><span aria-hidden="true">←</span> Classes</a></p>
    @if (cls.error()) {
      <p class="error" role="alert">
        Couldn't load this class. Check your connection.
        <button mat-button type="button" (click)="cls.reload(); students.reload()">Try again</button>
      </p>
    } @else if (!cls.hasValue()) {
      <p class="hint" role="status">Loading the class…</p>
    } @else if (!cls.value()) {
      <p class="error" role="alert">This class no longer exists. <a routerLink="/admin/classes">Back to classes</a></p>
    } @else {
    <h1>{{ cls.value()?.name }}</h1>
    @if (cls.value()?.description) { <p>{{ cls.value()?.description }}</p> }

    <h2>Students</h2>
    @if (students.error()) {
      <p class="error" role="alert">
        Couldn't load the students. Check your connection.
        <button mat-button type="button" (click)="students.reload()">Try again</button>
      </p>
    } @else {
      <table>
        <thead><tr><th>Name</th><th>Email</th><th>Active</th><th></th></tr></thead>
        <tbody>
          @for (s of students.hasValue() ? students.value() : []; track s.id) {
            <tr [class.cancelled]="!s.active">
              <td>{{ s.name }}</td>
              <td>{{ s.email }}</td>
              <td>{{ s.active ? 'Yes' : 'No' }}</td>
              <td class="actions">
                <button mat-button (click)="edit(s)">Edit</button>
                <button mat-button (click)="toggle(s)">{{ s.active ? 'Deactivate' : 'Activate' }}</button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="4">{{ students.isLoading() ? 'Loading…' : 'No students yet.' }}</td></tr>
          }
        </tbody>
      </table>
    }

    <h2>{{ editing() ? 'Edit student' : 'Add a student' }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" class="stack">
      <mat-form-field>
        <mat-label>Name</mat-label>
        <input matInput name="name" formControlName="name" autocomplete="off" required />
        <mat-error>Enter a name.</mat-error>
      </mat-form-field>
      <mat-form-field>
        <mat-label>Email</mat-label>
        <input matInput type="email" name="email" formControlName="email" autocomplete="off" spellcheck="false" required />
        <mat-hint>The student registers with this email to see their appointments.</mat-hint>
        <mat-error>Enter an email like name&#64;example.com.</mat-error>
      </mat-form-field>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      <div class="row">
        <button mat-flat-button [disabled]="busy()">{{ busy() ? 'Saving…' : editing() ? 'Save' : 'Add student' }}</button>
        @if (editing()) { <button mat-button type="button" (click)="cancel()">Cancel</button> }
      </div>
    </form>
    }
  `,
})
export class ClassDetail {
  private host: HTMLElement = inject(ElementRef).nativeElement;
  id = input.required<string>();
  cls = resource({ params: () => this.id(), loader: ({ params }) => get<SalonClass>('classes', params) });
  students = resource({ params: () => this.id(), loader: ({ params }) => listStudents(params) });
  editing = signal<Student | null>(null);
  error = signal('');
  busy = signal(false);
  form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
  });
  dirty = () => this.form.dirty;

  edit(s: Student) {
    this.editing.set(s);
    this.form.reset({ name: s.name, email: s.email });
  }

  cancel() {
    this.editing.set(null);
    this.form.reset();
    this.error.set('');
  }

  async submit() {
    this.error.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return focusFirstInvalid(this.host);
    }
    const v = this.form.getRawValue();
    const data = { name: v.name.trim(), email: v.email.trim().toLowerCase() };
    const s = this.editing();
    const same = (this.students.hasValue() ? this.students.value() : []).find((x) => x.email === data.email && x.id !== s?.id);
    if (same) return this.error.set(`${same.name} is already in this class with that email.`);
    this.busy.set(true);
    try {
      if (s) await updateStudent(s.id, { ...data, classId: s.classId, active: s.active });
      else await save('students', null, { ...data, classId: this.id(), active: true });
    } catch {
      return this.error.set("Couldn't save the student. Check your connection and try again.");
    } finally {
      this.busy.set(false);
    }
    this.cancel();
    this.students.reload();
  }

  async toggle(s: Student) {
    this.error.set('');
    try {
      await save('students', s.id, { active: !s.active });
    } catch {
      return this.error.set(`Couldn't update ${s.name}. Check your connection and try again.`);
    }
    this.students.reload();
  }
}
