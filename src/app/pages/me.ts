import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Router } from '@angular/router';
import { sendEmailVerification } from 'firebase/auth';
import { logout } from '../auth';
import { Appointment, myAppointments, myStudentRecord } from '../db';
import { auth } from '../firebase';

@Component({
  selector: 'app-me',
  imports: [DatePipe, NgTemplateOutlet, MatButtonModule, MatToolbarModule],
  template: `
    <mat-toolbar>
      <span>Salon Manager</span>
      <span class="spacer"></span>
      <button mat-button (click)="logout()">Log out</button>
    </mat-toolbar>
    <main>
      @switch (state()) {
        @case ('loading') { <p>Loading…</p> }
        @case ('verify') {
          <h1>Check your email</h1>
          <p>We sent a link to <strong>{{ email }}</strong>. Click it, then come back here.</p>
          <div class="row">
            <button mat-flat-button (click)="checkVerified()">I have verified</button>
            <button mat-button (click)="resend()">Send the email again</button>
          </div>
          @if (message()) { <p role="status">{{ message() }}</p> }
        }
        @case ('not-added') {
          <h1>Not set up yet</h1>
          <p>Your tutor has not added <strong>{{ email }}</strong> to a class yet. Ask them to add it, then log in again.</p>
        }
        @case ('ok') {
          <h1>Hi {{ name() }}</h1>
          <h2>Upcoming</h2>
          <ng-container *ngTemplateOutlet="list; context: { $implicit: upcoming() }" />
          <h2>Past</h2>
          <ng-container *ngTemplateOutlet="list; context: { $implicit: past() }" />
        }
      }
      <ng-template #list let-items>
        <table>
          <thead><tr><th>Date</th><th>Time</th><th>Customer</th><th>Work</th><th>Status</th></tr></thead>
          <tbody>
            @for (a of $any(items); track a.id) {
              <tr [class.cancelled]="a.status === 'cancelled'">
                <td>{{ a.start.toDate() | date: 'EEE d MMM' }}</td>
                <td>{{ a.start.toDate() | date: 'HH:mm' }}–{{ a.end.toDate() | date: 'HH:mm' }}</td>
                <td>{{ a.customerName.split(' ')[0] }}</td>
                <td>{{ a.description }}</td>
                <td>{{ a.status }}</td>
              </tr>
            } @empty {
              <tr><td colspan="5">None.</td></tr>
            }
          </tbody>
        </table>
      </ng-template>
    </main>
  `,
})
export class Me {
  private router = inject(Router);
  state = signal<'loading' | 'verify' | 'not-added' | 'ok'>('loading');
  name = signal('');
  upcoming = signal<Appointment[]>([]);
  past = signal<Appointment[]>([]);
  message = signal('');
  email = auth.currentUser?.email?.toLowerCase() ?? '';

  constructor() {
    this.load();
  }

  async load() {
    const user = auth.currentUser!;
    if (!user.emailVerified) return this.state.set('verify');
    const student = await myStudentRecord(this.email);
    if (!student) return this.state.set('not-added');
    const all = await myAppointments(this.email);
    const now = Date.now();
    this.upcoming.set(all.filter((a) => a.end.toMillis() >= now));
    this.past.set(all.filter((a) => a.end.toMillis() < now).reverse());
    this.name.set(student.name);
    this.state.set('ok');
  }

  async checkVerified() {
    const user = auth.currentUser!;
    await user.reload();
    await user.getIdToken(true); // the rules read email_verified from the token
    if (!user.emailVerified) return this.message.set('Not verified yet. Click the link in the email first.');
    this.load();
  }

  async resend() {
    await sendEmailVerification(auth.currentUser!);
    this.message.set('Email sent.');
  }

  logout() {
    return logout(this.router);
  }
}
