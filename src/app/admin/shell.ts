import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { logout } from '../auth';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatButtonModule, MatToolbarModule],
  template: `
    <button class="skip" type="button" (click)="main.focus()">Skip to content</button>
    <mat-toolbar>
      <span class="brand">Salon Manager</span>
      <nav aria-label="Main">
        <a mat-button routerLink="/admin" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Day</a>
        <a mat-button routerLink="/admin/book" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">New booking</a>
        <a mat-button routerLink="/admin/customers" routerLinkActive="active">Customers</a>
        <a mat-button routerLink="/admin/classes" routerLinkActive="active">Classes</a>
      </nav>
      <span class="spacer"></span>
      <button mat-button (click)="logout()">Log out</button>
    </mat-toolbar>
    <main #main tabindex="-1"><router-outlet /></main>
  `,
})
export class Shell {
  private router = inject(Router);
  logout() {
    return logout(this.router);
  }
}
