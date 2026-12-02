import {
  addDoc, collection, doc, getDoc, getDocs, limit, orderBy, query, QueryConstraint,
  serverTimestamp, Timestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { dayRange, normalisePhone } from './util';

export interface SalonClass {
  id: string; name: string; description: string; active: boolean;
  /** Weekdays the class runs, 0 = Sunday … 6 = Saturday (Date.getDay()). */
  days: number[];
  /** Inclusive YYYY-MM-DD range. */
  startDate: string; endDate: string;
  /** YYYY-MM-DD dates with no class (holidays, half term). */
  excludedDates: string[];
}
export interface Student { id: string; name: string; email: string; classId: string; active: boolean }
export interface Customer { id: string; name: string; nameLower: string; searchKeys: string[]; phone: string; email: string; notes: string }
export type Status = 'booked' | 'completed' | 'cancelled' | 'no-show';
export interface Appointment {
  id: string;
  customerId: string; customerName: string; customerPhone: string;
  studentId: string; studentName: string; studentEmail: string; classId: string;
  start: Timestamp; durationMins: number; end: Timestamp;
  description: string; status: Status;
  /** Copy of the customer's notes, passed on to the student's view. */
  customerNotes?: string;
}
/** What a student may see of an appointment: no surname, no phone. Same id as the appointment. */
export interface StudentAppointment {
  id: string; studentEmail: string; start: Timestamp; end: Timestamp;
  description: string; status: Status; customerFirstName: string; customerNotes: string;
}
const firstName = (name: string) => name.split(' ')[0];
/** Students cannot read `appointments`; every write there is mirrored to this collection in the same batch. */
const viewRef = (id: string) => doc(db, 'studentAppointments', id);
export type NewCustomer = Omit<Customer, 'id'>;
export type BookingInput = Omit<Appointment, 'id' | 'status'>;

const list = async <T>(path: string, ...c: QueryConstraint[]) =>
  (await getDocs(query(collection(db, path), ...c))).docs.map((d) => ({ id: d.id, ...d.data() }) as T);

export async function get<T>(path: string, id: string): Promise<T | null> {
  const s = await getDoc(doc(db, path, id));
  return s.exists() ? ({ id: s.id, ...s.data() } as T) : null;
}

/** Creates (id null) or updates a document. Returns the id. */
export async function save(path: string, id: string | null, data: object): Promise<string> {
  if (id) {
    await updateDoc(doc(db, path, id), data);
    return id;
  }
  return (await addDoc(collection(db, path), { ...data, createdAt: serverTimestamp() })).id;
}

const byName = <T extends { name: string }>(xs: T[]) => xs.sort((a, b) => a.name.localeCompare(b.name));

// Classes and students
export const listClasses = async () => byName(await list<SalonClass>('classes'));
export const listStudents = async (classId: string) =>
  byName(await list<Student>('students', where('classId', '==', classId)));

/** Updates a student and the copies of their name/email on their appointments. */
export async function updateStudent(id: string, data: Omit<Student, 'id'>) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'students', id), data);
  // shortcut: one batch caps at 500 writes (250 appointments), chunk if a student ever has more.
  for (const a of await list<Appointment>('appointments', where('studentId', '==', id))) {
    batch.update(doc(db, 'appointments', a.id), { studentName: data.name, studentEmail: data.email });
    batch.set(viewRef(a.id), { studentEmail: data.email }, { merge: true });
  }
  await batch.commit();
}

// Customers
/** Updates a customer and the copies of their name/phone/notes on their appointments. */
export async function updateCustomer(id: string, data: NewCustomer) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'customers', id), data);
  // shortcut: one batch caps at 500 writes (250 appointments), chunk if a customer ever has more.
  for (const a of await list<Appointment>('appointments', where('customerId', '==', id))) {
    batch.update(doc(db, 'appointments', a.id), { customerName: data.name, customerPhone: data.phone, customerNotes: data.notes });
    batch.set(viewRef(a.id), { customerFirstName: firstName(data.name), customerNotes: data.notes }, { merge: true });
  }
  await batch.commit();
}

export function searchCustomers(term: string) {
  term = term.trim();
  if (!term) return list<Customer>('customers', orderBy('createdAt', 'desc'), limit(20));
  const isPhone = /^[\d\s+()-]+$/.test(term);
  // One word: the start of any word in the name. Several words: the start of the full name.
  if (!isPhone && !/\s/.test(term)) {
    return list<Customer>('customers', where('searchKeys', 'array-contains', term.toLowerCase()), limit(20)).then(byName);
  }
  const field = isPhone ? 'phone' : 'nameLower';
  const prefix = isPhone ? normalisePhone(term) : term.toLowerCase();
  return list<Customer>('customers', where(field, '>=', prefix), where(field, '<=', prefix + ''), orderBy(field), limit(20));
}

export async function deleteCustomer(id: string) {
  const batch = writeBatch(db);
  for (const a of await customerHistory(id)) {
    batch.delete(doc(db, 'appointments', a.id));
    batch.delete(viewRef(a.id));
  }
  batch.delete(doc(db, 'customers', id));
  await batch.commit();
}

// Appointments
export function dayAppointments(day: string, classId?: string) {
  const [from, to] = dayRange(day);
  return rangeAppointments(from, to, classId);
}

/** Appointments starting in [from, to), optionally for one class, sorted by start. */
export function rangeAppointments(from: Date, to: Date, classId?: string) {
  return list<Appointment>('appointments',
    ...(classId ? [where('classId', '==', classId)] : []),
    where('start', '>=', from), where('start', '<', to), orderBy('start'));
}

export function studentDay(studentId: string, day: string) {
  const [from, to] = dayRange(day);
  return list<Appointment>('appointments',
    where('studentId', '==', studentId), where('start', '>=', from), where('start', '<', to), orderBy('start'));
}

export const customerHistory = (customerId: string) =>
  list<Appointment>('appointments', where('customerId', '==', customerId), orderBy('start', 'desc'));

export const myStudentRecord = async (email: string) =>
  (await list<Student>('students', where('email', '==', email), limit(1)))[0] ?? null;

export const myAppointments = (email: string) =>
  list<StudentAppointment>('studentAppointments', where('studentEmail', '==', email), orderBy('start'));

export function setStatus(id: string, status: Status) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'appointments', id), { status });
  batch.set(viewRef(id), { status }, { merge: true });
  return batch.commit();
}

/** Saves a booking, creating the customer in the same batch when `newCustomer` is given. */
export async function saveBooking(id: string | null, booking: BookingInput, newCustomer?: NewCustomer) {
  const batch = writeBatch(db);
  let customerId = booking.customerId;
  if (newCustomer) {
    const ref = doc(collection(db, 'customers'));
    customerId = ref.id;
    batch.set(ref, { ...newCustomer, createdAt: serverTimestamp() });
  }
  const data = { ...booking, customerId };
  const ref = id ? doc(db, 'appointments', id) : doc(collection(db, 'appointments'));
  if (id) batch.update(ref, data);
  else batch.set(ref, { ...data, status: 'booked', createdBy: auth.currentUser!.uid, createdAt: serverTimestamp() });
  batch.set(viewRef(ref.id), {
    studentEmail: data.studentEmail, start: data.start, end: data.end, description: data.description,
    customerFirstName: firstName(data.customerName), customerNotes: data.customerNotes ?? '',
    ...(id ? {} : { status: 'booked' }),
  }, { merge: true });
  await batch.commit();
  return ref.id;
}
