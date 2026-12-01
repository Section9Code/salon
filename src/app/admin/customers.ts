import { Component, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { searchCustomers } from '../db';

@Component({
  selector: 'app-customers',
  imports: [RouterLink, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <div class="row">
      <h1>Customers</h1>
      <span class="spacer"></span>
      <a mat-flat-button routerLink="new">Add customer</a>
    </div>
    <mat-form-field class="wide">
      <mat-label>Search by phone or name</mat-label>
      <input matInput type="search" name="search" (input)="type($any($event.target).value)" autocomplete="off" spellcheck="false" />
    </mat-form-field>
    @if (customers.error()) {
      <p class="error" role="alert">
        Couldn't load customers. Check your connection.
        <button mat-button (click)="customers.reload()">Try again</button>
      </p>
    } @else {
      <table>
        <thead><tr><th>Name</th><th>Phone</th><th>Email</th></tr></thead>
        <tbody>
          @for (c of customers.hasValue() ? customers.value() : []; track c.id) {
            <tr>
              <td><a [routerLink]="c.id">{{ c.name }}</a></td>
              <td>{{ c.phone }}</td>
              <td>{{ c.email }}</td>
            </tr>
          } @empty {
            <tr><td colspan="3">{{ customers.isLoading() ? 'Loading…' : 'No customers found.' }}</td></tr>
          }
        </tbody>
      </table>
    }
  `,
})
export class Customers {
  term = signal('');
  customers = resource({ params: () => this.term(), loader: ({ params }) => searchCustomers(params) });
  private timer?: ReturnType<typeof setTimeout>;

  /** Search once typing pauses, not on every key. */
  type(v: string) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.term.set(v), 250);
  }
}
