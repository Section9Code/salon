import { Component, effect, ElementRef, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Appointment, Student } from '../db';

/** A booking range for one student, in minutes after midnight. */
export interface Slot { studentId: string; startMin: number; endMin: number }

// ponytail: fixed 08:00–18:00 grid; bookings outside it are clamped to the edges. Make it per-class if salons run evenings.
export const DAY_START = 8 * 60;
export const DAY_END = 18 * 60;
const STEP = 15; // minutes per row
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
/** Taller rows for fingers. styles.css draws the hour lines from --row. */
const rowPx = () => (globalThis.matchMedia?.('(pointer: coarse)').matches ? 28 : 18);
const TAP_SLOP = 10; // px a finger may move and still count as a tap

@Component({
  selector: 'app-slot-grid',
  imports: [RouterLink],
  template: `
    <div class="slot-grid" [class.readonly]="readonly()" [class.grouped]="classNames()" [style.--row]="rowPx + 'px'">
      <div class="slot-times" aria-hidden="true">
        <div class="slot-head"></div>
        <div class="slot-body" [style.height.px]="height">
          @for (h of hours; track h) {
            <span class="slot-hour" [style.top.px]="y(h)">{{ hhmm(h) }}</span>
          }
        </div>
      </div>
      @for (s of students(); track s.id; let i = $index) {
        <div class="slot-col" [class.group-start]="groupStart(i)" role="group" [attr.aria-label]="s.name">
          <div class="slot-head">
            @if (classNames(); as names) { <small class="slot-class">{{ groupStart(i) ? names[s.classId] : '' }}</small> }
            {{ s.name }}
          </div>
          <div class="slot-body" [style.height.px]="height"
               (pointerdown)="down($event, s.id)" (pointermove)="move($event)"
               (pointerup)="up($event)" (pointercancel)="cancel()">
            @for (b of bookingsFor(s.id); track b.id) {
              @if (readonly()) {
                <a class="slot-block" [routerLink]="['/admin/book', b.id]" [attr.data-status]="b.status"
                   [title]="b.customerName + ': ' + b.description + ' (' + b.status + ')'"
                   [style.top.px]="y(minsOf(b.start.toDate()))"
                   [style.height.px]="h(minsOf(b.start.toDate()), minsOf(b.end.toDate()))">
                  {{ hhmm(minsOf(b.start.toDate())) }}–{{ hhmm(minsOf(b.end.toDate())) }}
                  <span class="slot-who">{{ b.customerName }}</span>
                  <span class="slot-who slot-work">{{ b.description }}</span>
                </a>
              } @else {
              <div class="slot-block" [style.top.px]="y(minsOf(b.start.toDate()))"
                   [style.height.px]="h(minsOf(b.start.toDate()), minsOf(b.end.toDate()))">
                {{ hhmm(minsOf(b.start.toDate())) }}–{{ hhmm(minsOf(b.end.toDate())) }}
                <span class="slot-who">{{ b.customerName }}</span>
              </div>
              }
            }
            @if (shown(s.id); as sel) {
              <div class="slot-sel" [class.clash]="clash() && !draft()" [style.top.px]="y(sel.startMin)" [style.height.px]="h(sel.startMin, sel.endMin)">
                {{ hhmm(sel.startMin) }}–{{ hhmm(sel.endMin) }}
                @if (clash() && !draft()) { <span class="slot-clash">Clash</span> }
              </div>
            }
          </div>
        </div>
      } @empty {
        <p class="slot-empty">No active students in this class. <a routerLink="/admin/classes">Add students in Classes</a></p>
      }
    </div>
  `,
})
export class SlotGrid {
  students = input.required<Student[]>();
  bookings = input.required<Appointment[]>();
  selection = input<Slot | null>(null);
  /** The selection overlaps an existing booking. */
  clash = input(false);
  selected = output<Slot>();
  /** Day view: nothing to select; each booking links to its edit page. */
  readonly = input(false);
  /** Class id -> name. When set, each class's first column is labelled with it. */
  classNames = input<Record<string, string>>();

  private host: HTMLElement = inject(ElementRef).nativeElement;
  readonly rowPx = rowPx();
  readonly height = ROWS * this.rowPx;
  readonly hours = Array.from({ length: (DAY_END - DAY_START) / 60 + 1 }, (_, i) => DAY_START + i * 60);
  readonly hhmm = toHHMM;
  readonly minsOf = minsOf;

  /** Row indexes while dragging. */
  draft = signal<{ studentId: string; a: number; b: number } | null>(null);
  constructor() {
    // Keep the selection on screen when it is set from the fields, or when the grid opens on an edit.
    effect(() => {
      const s = this.selection();
      if (!s) return;
      setTimeout(() => {
        const box = this.host.querySelector<HTMLElement>('.slot-grid');
        if (!box) return;
        const head = this.rowPx * 2.5; // sticky student names
        const [top, bottom] = [this.y(s.startMin) + head, this.y(s.endMin) + head];
        if (top < box.scrollTop + head || bottom > box.scrollTop + box.clientHeight) {
          box.scrollTo({ top: Math.max(0, top - head - this.rowPx * 2), behavior: 'smooth' });
        }
      });
    });
  }

  /** Touch/pen: a press that becomes a tap unless the finger moves (then the page scrolls). */
  private tap: { studentId: string; row: number; x: number; y: number } | null = null;

  y = (min: number) => ((clamp(min, DAY_START, DAY_END) - DAY_START) / STEP) * this.rowPx;
  h = (start: number, end: number) => Math.max(this.y(end) - this.y(start), 2);

  groupStart(i: number) {
    return !!this.classNames() && this.students()[i - 1]?.classId !== this.students()[i].classId;
  }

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
    if (this.readonly() || e.button !== 0) return;
    const row = this.rowAt(e);
    if (e.pointerType !== 'mouse') {
      this.tap = { studentId, row, x: e.clientX, y: e.clientY };
      return;
    }
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this.draft.set({ studentId, a: row, b: row });
  }

  move(e: PointerEvent) {
    const d = this.draft();
    if (d) this.draft.set({ ...d, b: this.rowAt(e) });
  }

  up(e: PointerEvent) {
    const t = this.tap;
    if (t) {
      this.tap = null;
      if (Math.hypot(e.clientX - t.x, e.clientY - t.y) < TAP_SLOP) this.selected.emit(rowsToSlot(t.studentId, t.row, t.row));
      return;
    }
    const d = this.draft();
    if (!d) return;
    this.draft.set(null);
    this.selected.emit(this.toSlot(d));
  }

  cancel() {
    this.tap = null;
    this.draft.set(null);
  }

  private toSlot({ studentId, a, b }: { studentId: string; a: number; b: number }): Slot {
    return rowsToSlot(studentId, a, b);
  }

  private rowAt(e: PointerEvent) {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return clamp(Math.floor((e.clientY - rect.top) / this.rowPx), 0, ROWS - 1);
  }
}
