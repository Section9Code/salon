import { Component, ElementRef, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { signInWithGoogle } from '../auth';
import { focusFirstInvalid } from '../util';
import { auth } from '../firebase';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <main class="narrow">
      <h1 class="brand">Salon Manager</h1>
      <form [formGroup]="form" (ngSubmit)="login()" class="stack">
        <mat-form-field>
          <mat-label>Email</mat-label>
          <input matInput type="email" formControlName="email" autocomplete="email" spellcheck="false" required />
        </mat-form-field>
        <mat-form-field>
          <mat-label>Password</mat-label>
          <input matInput type="password" formControlName="password" autocomplete="current-password" required />
        </mat-form-field>
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        @if (message()) { <p role="status">{{ message() }}</p> }
        <div class="row">
          <button mat-flat-button [disabled]="busy()">Log in</button>
          <button mat-button type="button" (click)="reset()" [disabled]="busy()">Forgot password?</button>
        </div>
      </form>
      <p class="or">or</p>
      <button mat-stroked-button class="wide" (click)="google()" [disabled]="busy()">Sign in with Google</button>
      <p>Student without a Google account? <a routerLink="/register">Create an account with your email</a></p>
    </main>
  `,
})
export class Login {
  private router = inject(Router);
  private host: HTMLElement = inject(ElementRef).nativeElement;
  form = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    password: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });
  error = signal('');
  message = signal('');
  busy = signal(false);

  async login() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstInvalid(this.host);
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const { email, password } = this.form.getRawValue();
      await signInWithEmailAndPassword(auth, email, password);
      await this.router.navigateByUrl('/');
    } catch {
      this.error.set('Wrong email or password.');
    } finally {
      this.busy.set(false);
    }
  }

  async google() {
    this.busy.set(true);
    this.error.set(await signInWithGoogle(this.router));
    this.busy.set(false);
  }

  async reset() {
    const email = this.form.controls.email.value;
    this.message.set('');
    if (!email) {
      this.host.querySelector<HTMLElement>('input[type=email]')?.focus();
      return this.error.set('Enter your email above, then choose Forgot password again.');
    }
    this.busy.set(true);
    await sendPasswordResetEmail(auth, email).catch(() => {});
    this.busy.set(false);
    this.error.set('');
    this.message.set('If that account exists, a reset email has been sent.');
  }
}
