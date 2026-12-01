import { Component, ElementRef, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { createUserWithEmailAndPassword, sendEmailVerification } from 'firebase/auth';
import { auth } from '../firebase';
import { focusFirstInvalid } from '../util';

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <main class="narrow">
      <h1>Student account</h1>
      <p>Use the email address your tutor has on record for you. If it is a Google account, just use <a routerLink="/login">Sign in with Google</a> instead.</p>
      <form [formGroup]="form" (ngSubmit)="register()" class="stack">
        <mat-form-field>
          <mat-label>Email</mat-label>
          <input matInput type="email" formControlName="email" autocomplete="email" spellcheck="false" required />
        </mat-form-field>
        <mat-form-field>
          <mat-label>Password (at least 8 characters)</mat-label>
          <input matInput type="password" formControlName="password" autocomplete="new-password" required />
        </mat-form-field>
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <button mat-flat-button [disabled]="busy()">Create account</button>
      </form>
      <p><a routerLink="/login">Back to log in</a></p>
    </main>
  `,
})
export class Register {
  private router = inject(Router);
  private host: HTMLElement = inject(ElementRef).nativeElement;
  form = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(8)] }),
  });
  error = signal('');
  busy = signal(false);

  async register() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstInvalid(this.host);
      return this.error.set('Enter a valid email and a password of at least 8 characters.');
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const { email, password } = this.form.getRawValue();
      const { user } = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      await sendEmailVerification(user);
      await this.router.navigateByUrl('/me');
    } catch (e) {
      const code = (e as { code?: string }).code;
      this.error.set(code === 'auth/email-already-in-use'
        ? 'An account with this email already exists. Log in instead.'
        : 'Could not create the account. Try again.');
    } finally {
      this.busy.set(false);
    }
  }
}
