import { Component, input, resource, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { get, listStudents, SalonClass, save, Student, updateStudent } from '../db';

@Component({
  selector: 'app-class-detail',
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <p><a routerLink="/admin/classes">← Classes</a></p>
    <h1>{{ cls.value()?.name }}</h1>
    @if (cls.value()?.description) { <p>{{ cls.value()?.description }}</p> }

    <h2>Students</h2>
    <table>
      <thead><tr><th>Name</th><th>Email</th><th>Active</th><th></th></tr></thead>
      <tbody>
        @for (s of students.value(); track s.id) {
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

    <h2>{{ editing() ? 'Edit student' : 'Add a student' }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" class="stack">
      <mat-form-field><mat-label>Name</mat-label><input matInput formControlName="name" required /></mat-form-field>
      <mat-form-field>
        <mat-label>Email</mat-label>
        <input matInput type="email" formControlName="email" required />
        <mat-hint>The student registers with this email to see their appointments.</mat-hint>
      </mat-form-field>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      <div class="row">
        <button mat-flat-button>{{ editing() ? 'Save' : 'Add student' }}</button>
        @if (editing()) { <button mat-button type="button" (click)="cancel()">Cancel</button> }
      </div>
    </form>
  `,
})
export class ClassDetail {
  id = input.required<string>();
  cls = resource({ params: () => this.id(), loader: ({ params }) => get<SalonClass>('classes', params) });
  students = resource({ params: () => this.id(), loader: ({ params }) => listStudents(params) });
  editing = signal<Student | null>(null);
  error = signal('');
  form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
  });

  edit(s: Student) {
    this.editing.set(s);
    this.form.setValue({ name: s.name, email: s.email });
  }

  cancel() {
    this.editing.set(null);
    this.form.reset();
    this.error.set('');
  }

  async submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return this.error.set('Enter a name and a valid email.');
    }
    const v = this.form.getRawValue();
    const data = { name: v.name.trim(), email: v.email.trim().toLowerCase() };
    const s = this.editing();
    if (s) await updateStudent(s.id, { ...data, classId: s.classId, active: s.active });
    else await save('students', null, { ...data, classId: this.id(), active: true });
    this.cancel();
    this.students.reload();
  }

  async toggle(s: Student) {
    await save('students', s.id, { active: !s.active });
    this.students.reload();
  }
}
