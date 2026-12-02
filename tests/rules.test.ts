// Run with: npm run test:rules (starts the Firestore emulator, needs Java 21+).
import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, Timestamp, updateDoc, where } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;

const start = Timestamp.fromDate(new Date('2027-01-05T10:00:00Z'));
const appt = (over: object = {}) => ({
  customerId: 'c1', customerName: 'Jo Bloggs', customerPhone: '07700900123',
  studentId: 's1', studentName: 'Sam', studentEmail: 'sam@college.ac.uk', classId: 'k1',
  start, durationMins: 60, end: Timestamp.fromMillis(start.toMillis() + 3_600_000),
  description: 'Cut and blow dry', status: 'booked', createdBy: 'admin', createdAt: start,
  ...over,
});
const view = (over: object = {}) => ({
  studentEmail: 'sam@college.ac.uk', start, end: Timestamp.fromMillis(start.toMillis() + 3_600_000),
  description: 'Cut and blow dry', status: 'booked', customerFirstName: 'Jo', customerNotes: '',
  ...over,
});
const cls = (over: object = {}) => ({
  name: 'Lvl 3 Class 26', description: '', active: true,
  days: [1, 2, 4], startDate: '2026-09-01', endDate: '2027-02-28', excludedDates: ['2026-10-26'],
  ...over,
});

const admin = () => env.authenticatedContext('admin', { admin: true }).firestore();
const sam = (verified = true) =>
  env.authenticatedContext('sam', { email: 'sam@college.ac.uk', email_verified: verified }).firestore();
const stranger = () =>
  env.authenticatedContext('x', { email: 'x@example.com', email_verified: true }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-salon-rules',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'appointments/a1'), appt());
    await setDoc(doc(db, 'appointments/a2'), appt({ studentId: 's2', studentEmail: 'other@college.ac.uk' }));
    await setDoc(doc(db, 'studentAppointments/a1'), view());
    await setDoc(doc(db, 'studentAppointments/a2'), view({ studentEmail: 'other@college.ac.uk' }));
    await setDoc(doc(db, 'customers/c1'), { name: 'Jo Bloggs', nameLower: 'jo bloggs', phone: '07700900123', email: '', notes: '' });
    await setDoc(doc(db, 'students/s1'), { name: 'Sam', email: 'sam@college.ac.uk', classId: 'k1', active: true });
    await setDoc(doc(db, 'classes/k1'), cls());
  });
});

describe('admin', () => {
  it('reads and writes everything', async () => {
    const db = admin();
    for (const p of ['appointments/a1', 'appointments/a2', 'customers/c1', 'students/s1', 'classes/k1']) {
      await assertSucceeds(getDoc(doc(db, p)));
    }
    await assertSucceeds(setDoc(doc(db, 'appointments/a3'), appt()));
    await assertSucceeds(updateDoc(doc(db, 'appointments/a1'), { status: 'completed' }));
    await assertSucceeds(setDoc(doc(db, 'studentAppointments/a3'), view()));
    await assertSucceeds(setDoc(doc(db, 'studentAppointments/a4'), { status: 'completed' }, { merge: true }));
    await assertFails(setDoc(doc(db, 'studentAppointments/a5'), view({ customerPhone: '07700900123' })));
    await assertSucceeds(setDoc(doc(db, 'customers/c2'), { name: 'Al', nameLower: 'al', phone: '01614960000', email: '', notes: '' }));
    await assertSucceeds(setDoc(doc(db, 'classes/k2'), cls({ name: 'L3' })));
    await assertSucceeds(setDoc(doc(db, 'students/s3'), { name: 'Kim', email: 'kim@college.ac.uk', classId: 'k1', active: true }));
    await assertSucceeds(deleteDoc(doc(db, 'customers/c1')));
  });

  it('cannot write invalid appointments', async () => {
    const db = admin();
    await assertFails(setDoc(doc(db, 'appointments/x'), appt({ status: 'maybe' })));
    await assertFails(setDoc(doc(db, 'appointments/x'), appt({ description: '' })));
    await assertFails(setDoc(doc(db, 'appointments/x'), appt({ durationMins: 5 })));
    await assertFails(setDoc(doc(db, 'appointments/x'), appt({ end: start })));
    await assertFails(setDoc(doc(db, 'appointments/x'), appt({ studentEmail: 'Sam@College.ac.uk' })));
  });

  it('cannot write invalid class schedules', async () => {
    const db = admin();
    await assertFails(setDoc(doc(db, 'classes/x'), cls({ days: [] })));
    await assertFails(setDoc(doc(db, 'classes/x'), cls({ days: [7] })));
    await assertFails(setDoc(doc(db, 'classes/x'), cls({ endDate: '2026-08-01' })));
    await assertFails(setDoc(doc(db, 'classes/x'), cls({ startDate: '1/9/26' })));
  });

  it('cannot write invalid customers', async () => {
    const db = admin();
    await assertFails(setDoc(doc(db, 'customers/x'), { name: 'Al', nameLower: 'al', phone: '12345', email: '', notes: '' }));
    await assertFails(setDoc(doc(db, 'customers/x'), { name: 'Al', nameLower: 'AL', phone: '01614960000', email: '', notes: '' }));
  });
});

describe('student', () => {
  it('reads own appointments (student view only) and own student record', async () => {
    const db = sam();
    await assertSucceeds(getDoc(doc(db, 'studentAppointments/a1')));
    await assertSucceeds(getDocs(query(collection(db, 'studentAppointments'), where('studentEmail', '==', 'sam@college.ac.uk'))));
    // The full record holds the customer's surname and phone.
    await assertFails(getDoc(doc(db, 'appointments/a1')));
    await assertFails(getDocs(query(collection(db, 'appointments'), where('studentEmail', '==', 'sam@college.ac.uk'))));
    await assertSucceeds(getDocs(query(collection(db, 'students'), where('email', '==', 'sam@college.ac.uk'))));
  });

  it('cannot read other data or write anything', async () => {
    const db = sam();
    await assertFails(getDoc(doc(db, 'studentAppointments/a2')));
    await assertFails(getDocs(collection(db, 'studentAppointments')));
    await assertFails(updateDoc(doc(db, 'studentAppointments/a1'), { status: 'completed' }));
    await assertFails(getDoc(doc(db, 'customers/c1')));
    await assertFails(getDoc(doc(db, 'classes/k1')));
    await assertFails(updateDoc(doc(db, 'appointments/a1'), { status: 'completed' }));
    await assertFails(setDoc(doc(db, 'classes/k9'), cls()));
  });

  it('is denied until the email is verified', async () => {
    await assertFails(getDoc(doc(sam(false), 'studentAppointments/a1')));
    await assertFails(getDoc(doc(sam(false), 'students/s1')));
  });
});

describe('others', () => {
  it('signed-in user without the claim and not a student sees nothing', async () => {
    const db = stranger();
    for (const p of ['appointments/a1', 'studentAppointments/a1', 'customers/c1', 'students/s1', 'classes/k1']) {
      await assertFails(getDoc(doc(db, p)));
    }
    await assertFails(setDoc(doc(db, 'appointments/a9'), appt()));
  });

  it('signed-out user is denied everything', async () => {
    const db = anon();
    for (const p of ['appointments/a1', 'studentAppointments/a1', 'customers/c1', 'students/s1', 'classes/k1']) {
      await assertFails(getDoc(doc(db, p)));
    }
  });
});
