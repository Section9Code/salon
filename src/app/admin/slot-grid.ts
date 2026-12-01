import { Component, input, output, signal } from '@angular/core';
import { Appointment, Student } from '../db';

/** A booking range for one student, in minutes after midnight. */
export interface Slot { studentId: string; startMin: number; endMin: number }

// ponytail: fixed 08:00–18:00 grid; bookings outside it are clamped to the edges. Make it per-class if salons run evenings.
export const DAY_START = 8 * 60;
export const DAY_END = 18 * 60;
const STEP = 15; // minutes per row
const ROW_PX = 18; // keep in sync with the 72px hour lines in styles.css
const ROWS = (DAY_END - DAY_START) / STEP;
const CLICK_MINS = 60; // a click without dragging books this long

export const toHHMM = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Rows a..b (either order, inclusive) dragged in a column -> booking range. a === b is a click. */
export function rowsToSlot(studentId: string, a: number, b: number): Slot {
  const startMin = DAY_START + Math.min(a, b) * STEP;
  const endMin = a === b ? Math.min(startMin + CLICK_MINS, DAY_END) : DAY_START + (Math.max(a, b) + 1) * STEP;
  return { studentId, startMin, endMin };
}

const minsOf = (d: Date) => d.getHours() * 60 + d.getMinutes();
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

@Component({
  selector: 'app-slot-grid',
  template: `
    <div class="slot-grid">
      <div class="slot-times" aria-hidden="true">
        <div class="slot-head"></div>
        <div class="slot-body" [style.height.px]="height">
          @for (h of hours; track h) {
            <span class="slot-hour" [style.top.px]="y(h)">{{ hhmm(h) }}</span>
          }
        </div>
      </div>
      @for (s of students(); track s.id) {
        <div class="slot-col">
          <div class="slot-head">{{ s.name }}</div>
          <div class="slot-body" [style.height.px]="height"
               (pointerdown)="down($event, s.id)" (pointermove)="move($event)"
               (pointerup)="up()" (pointercancel)="draft.set(null)">
            @for (b of bookingsFor(s.id); track b.id) {
              <div class="slot-block" [style.top.px]="y(minsOf(b.start.toDate()))"
                   [style.height.px]="h(minsOf(b.start.toDate()), minsOf(b.end.toDate()))">
                {{ hhmm(minsOf(b.start.toDate())) }} {{ b.customerName }}
              </div>
            }
            @if (shown(s.id); as sel) {
              <div class="slot-sel" [style.top.px]="y(sel.startMin)" [style.height.px]="h(sel.startMin, sel.endMin)">
                {{ hhmm(sel.startMin) }}–{{ hhmm(sel.endMin) }}
              </div>
            }
          </div>
        </div>
      } @empty {
        <p>No active students in this class.</p>
      }
    </div>
  `,
})
export class SlotGrid {
  students = input.required<Student[]>();
  bookings = input.required<Appointment[]>();
  selection = input<Slot | null>(null);
  selected = output<Slot>();

  readonly height = ROWS * ROW_PX;
  readonly hours = Array.from({ length: (DAY_END - DAY_START) / 60 + 1 }, (_, i) => DAY_START + i * 60);
  readonly hhmm = toHHMM;
  readonly minsOf = minsOf;

  /** Row indexes while dragging. */
  draft = signal<{ studentId: string; a: number; b: number } | null>(null);

  y = (min: number) => ((clamp(min, DAY_START, DAY_END) - DAY_START) / STEP) * ROW_PX;
  h = (start: number, end: number) => Math.max(this.y(end) - this.y(start), 2);

  bookingsFor(studentId: string) {
    return this.bookings().filter((b) => b.studentId === studentId);
  }

  /** The drag in progress, else the current selection, if it is in this column. */
  shown(studentId: string): Slot | null {
    const d = this.draft();
    if (d) return d.studentId === studentId ? this.toSlot(d) : null;
    const s = this.selection();
    return s?.studentId === studentId ? s : null;
  }

  down(e: PointerEvent, studentId: string) {
    if (e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const row = this.rowAt(e);
    this.draft.set({ studentId, a: row, b: row });
  }

  move(e: PointerEvent) {
    const d = this.draft();
    if (d) this.draft.set({ ...d, b: this.rowAt(e) });
  }

  up() {
    const d = this.draft();
    if (!d) return;
    this.draft.set(null);
    this.selected.emit(this.toSlot(d));
  }

  private toSlot({ studentId, a, b }: { studentId: string; a: number; b: number }): Slot {
    return rowsToSlot(studentId, a, b);
  }

  private rowAt(e: PointerEvent) {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return clamp(Math.floor((e.clientY - rect.top) / ROW_PX), 0, ROWS - 1);
  }
}
