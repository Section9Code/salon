import { Component, resource, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { listClasses, SalonClass, save } from '../db';

@Component({
  selector: 'app-classes',
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <h1>Classes</h1>
    <table>
      <thead><tr><th>Name</th><th>Description</th><th>Active</th><th></th></tr></thead>
      <tbody>
        @for (c of classes.value(); track c.id) {
          <tr [class.cancelled]="!c.active">
            <td><a [routerLink]="c.id">{{ c.name }}</a></td>
            <td class="wrap">{{ c.description }}</td>
            <td>{{ c.active ? 'Yes' : 'No' }}</td>
            <td class="actions">
              <button mat-button (click)="edit(c)">Edit</button>
              <button mat-button (click)="toggle(c)">{{ c.active ? 'Deactivate' : 'Activate' }}</button>
            </td>
          </tr>
        } @empty {
          <tr><td colspan="4">{{ classes.isLoading() ? 'Loading…' : 'No classes yet.' }}</td></tr>
        }
      </tbody>
    </table>

    <h2>{{ editing() ? 'Edit class' : 'Add a class' }}</h2>
    <form [formGroup]="form" (ngSubmit)="submit()" class="stack">
      <mat-form-field><mat-label>Name</mat-label><input matInput formControlName="name" required /></mat-form-field>
      <mat-form-field><mat-label>Description (optional)</mat-label><input matInput formControlName="description" /></mat-form-field>
      <div class="row">
        <button mat-flat-button>{{ editing() ? 'Save' : 'Add class' }}</button>
        @if (editing()) { <button mat-button type="button" (click)="cancel()">Cancel</button> }
      </div>
    </form>
  `,
})
export class Classes {
  classes = resource({ loader: listClasses });
  editing = signal<string | null>(null);
  form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    description: new FormControl('', { nonNullable: true, validators: Validators.maxLength(1000) }),
  });

  edit(c: SalonClass) {
    this.editing.set(c.id);
    this.form.setValue({ name: c.name, description: c.description });
  }

  cancel() {
    this.editing.set(null);
    this.form.reset();
  }

  async submit() {
    if (this.form.invalid) return this.form.markAllAsTouched();
    const v = this.form.getRawValue();
    const data = { name: v.name.trim(), description: v.description.trim() };
    await save('classes', this.editing(), this.editing() ? data : { ...data, active: true });
    this.cancel();
    this.classes.reload();
  }

  async toggle(c: SalonClass) {
    await save('classes', c.id, { active: !c.active });
    this.classes.reload();
  }
}
