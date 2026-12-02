import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Router } from '@angular/router';
import { sendEmailVerification } from 'firebase/auth';
import { logout } from '../auth';
import { myAppointments, myStudentRecord, StudentAppointment } from '../db';
import { auth } from '../firebase';
import { UPCOMING, upcomingGroup } from '../util';

@Component({
  selector: 'app-me',
  imports: [DatePipe, NgTemplateOutlet, MatButtonModule, MatToolbarModule],
  template: `
    <mat-toolbar>
      <span class="brand">Salon Manager</span>
      <span class="spacer"></span>
      <button mat-button (click)="logout()">Log out</button>
    </mat-toolbar>
    <main>
      @switch (state()) {
        @case ('loading') { <p role="status">Loading…</p> }
        @case ('error') {
          <p class="error" role="alert">Couldn't load your appointments. Check your connection.</p>
          <button mat-flat-button (click)="retry()">Try again</button>
        }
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
          @for (g of groups(); track g.label) {
            <h3>{{ g.label }}</h3>
            <ng-container *ngTemplateOutlet="list; context: { $implicit: g.items }" />
          } @empty {
            <p class="hint">No upcoming appointments.</p>
          }
          <details class="past">
            <summary>Past ({{ past().length }})</summary>
            <ng-container *ngTemplateOutlet="list; context: { $implicit: past(), empty: 'No past appointments.' }" />
          </details>
        }
      }
      <ng-template #list let-items let-empty="empty">
        <table>
          <thead><tr><th>Date</th><th>Time</th><th>Customer</th><th>Work</th><th>Status</th></tr></thead>
          <tbody>
            @for (a of $any(items); track a.id) {
              <tr [class.cancelled]="a.status === 'cancelled'">
                <td>{{ a.start.toDate() | date: 'EEE d MMM' }}</td>
                <td>{{ a.start.toDate() | date: 'HH:mm' }}–{{ a.end.toDate() | date: 'HH:mm' }}</td>
                <td>
                  {{ a.customerFirstName }}
                  @if (a.customerNotes) { <br /><small class="notes">{{ a.customerNotes }}</small> }
                </td>
                <td>{{ a.description }}</td>
                <td><span class="status" [attr.data-status]="a.status">{{ a.status }}</span></td>
              </tr>
            } @empty {
              <tr><td colspan="5">{{ empty }}</td></tr>
            }
          </tbody>
        </table>
      </ng-template>
    </main>
  `,
})
export class Me {
  private router = inject(Router);
  state = signal<'loading' | 'error' | 'verify' | 'not-added' | 'ok'>('loading');
  name = signal('');
  upcoming = signal<StudentAppointment[]>([]);
  past = signal<StudentAppointment[]>([]);
  /** Upcoming, split into Today / This week / Next week / Later; empty groups are left out. */
  groups = computed(() => {
    const now = new Date();
    return UPCOMING.map((label) => ({ label, items: this.upcoming().filter((a) => upcomingGroup(a.start.toDate(), now) === label) }))
      .filter((g) => g.items.length);
  });
  message = signal('');
  email = auth.currentUser?.email?.toLowerCase() ?? '';

  constructor() {
    this.load();
  }

  retry() {
    this.state.set('loading');
    this.load();
  }

  async load() {
    try {
      await this.fetch();
    } catch {
      this.state.set('error');
    }
  }

  private async fetch() {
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
    try {
      await user.reload();
      await user.getIdToken(true); // the rules read email_verified from the token
    } catch {
      return this.message.set("Couldn't check. Check your connection, then try again.");
    }
    if (!user.emailVerified) return this.message.set('Not verified yet. Click the link in the email first.');
    this.load();
  }

  async resend() {
    try {
      await sendEmailVerification(auth.currentUser!);
      this.message.set('Email sent. Check your inbox and spam folder.');
    } catch {
      this.message.set("Couldn't send the email. Wait a minute, then try again.");
    }
  }

  logout() {
    return logout(this.router);
  }
}
