// Security rules tests. They run against the DEV Firebase project, not an emulator:
//   GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json npm run test:rules
// They test the rules that are deployed, so run `npm run deploy:rules` first.
// The key is a service account key for the dev project (the one set-admin uses). The tests refuse any other project.
// They create three test logins (rulestest-*@example.com) and documents whose ids start with "rulestest-".
// The documents are deleted afterwards; the logins are kept and reused. No other data is read or changed.
import { deleteApp as deleteAdminApp, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { deleteApp, FirebaseApp, initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken } from 'firebase/auth';
import {
  collection, deleteDoc, doc, Firestore, getDoc, getDocs, getFirestore, query, setDoc, Timestamp, updateDoc, where,
} from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../src/environments/environment.development';

const config = environment.firebase;
const keyPath = process.env['GOOGLE_APPLICATION_CREDENTIALS'];
if (!keyPath) throw new Error('Set GOOGLE_APPLICATION_CREDENTIALS to a service account key for the dev project.');
if (JSON.parse(readFileSync(keyPath, 'utf8')).project_id !== config.projectId) {
  throw new Error(`The key is not for ${config.projectId}. These tests only run against the dev project.`);
}

const adminApp = initializeAdminApp({ projectId: config.projectId }, 'rules-test');
const auth = getAdminAuth(adminApp);
const store = getAdminFirestore(adminApp);

const P = 'rulestest-';
/** Path of a test document: p('customers', 'c1') -> customers/rulestest-c1. */
const p = (col: string, id: string) => `${col}/${P}${id}`;
const EMAILS = { admin: `${P}admin@example.com`, sam: `${P}sam@example.com`, stranger: `${P}stranger@example.com` };
type Who = keyof typeof EMAILS;
const SAM = EMAILS.sam;

const setUser = (who: Who, emailVerified = true) => {
  const props = { email: EMAILS[who], emailVerified };
  return auth.updateUser(P + who, props).catch(() => auth.createUser({ uid: P + who, ...props }));
};

const apps: FirebaseApp[] = [];
/** A Firestore client signed in as that test login (or signed out), with optional token claims. */
async function as(who?: Who, claims?: object): Promise<Firestore> {
  const app = initializeApp(config, `client-${apps.length}`);
  apps.push(app);
  if (who) await signInWithCustomToken(getAuth(app), await auth.createCustomToken(P + who, claims));
  return getFirestore(app);
}

const start = new Date('2027-01-05T10:00:00Z');
const end = new Date(start.getTime() + 3_600_000);
const appt = (over: object = {}) => ({
  customerId: `${P}c1`, customerName: 'Jo Bloggs', customerPhone: '07700900123',
  studentId: `${P}s1`, studentName: 'Sam', studentEmail: SAM, classId: `${P}k1`,
  start: Timestamp.fromDate(start), durationMins: 60, end: Timestamp.fromDate(end),
  description: 'Cut and blow dry', status: 'booked', createdBy: 'admin', createdAt: Timestamp.fromDate(start),
  ...over,
});
const view = (over: object = {}) => ({
  studentEmail: SAM, start: Timestamp.fromDate(start), end: Timestamp.fromDate(end),
  description: 'Cut and blow dry', status: 'booked', customerFirstName: 'Jo', customerNotes: '',
  ...over,
});
const cls = (over: object = {}) => ({
  name: 'Lvl 3 Class 26', description: '', active: true,
  days: [1, 2, 4], startDate: '2026-09-01', endDate: '2027-02-28', excludedDates: ['2026-10-26'],
  ...over,
});
const customer = { name: 'Jo Bloggs', nameLower: 'jo bloggs', phone: '07700900123', email: '', notes: '' };

// Every document a test can create, so each run starts and ends clean.
const TOUCHED = [
  ...['a1', 'a2', 'a3', 'x'].map((id) => p('appointments', id)),
  ...['a1', 'a2', 'a3', 'a4', 'a5'].map((id) => p('studentAppointments', id)),
  ...['c1', 'c2'].map((id) => p('customers', id)),
  ...['s1', 's3'].map((id) => p('students', id)),
  ...['k1', 'k2', 'k9', 'x'].map((id) => p('classes', id)),
];
// The Admin SDK ignores the rules; it only sets up and clears the test documents.
async function reset(seed: boolean) {
  const batch = store.batch();
  for (const path of TOUCHED) batch.delete(store.doc(path));
  if (seed) {
    const stored = { start, end, createdAt: start };
    batch.set(store.doc(p('appointments', 'a1')), { ...appt(), ...stored });
    batch.set(store.doc(p('appointments', 'a2')), { ...appt({ studentId: `${P}s2`, studentEmail: 'other@example.com' }), ...stored });
    batch.set(store.doc(p('studentAppointments', 'a1')), { ...view(), start, end });
    batch.set(store.doc(p('studentAppointments', 'a2')), { ...view({ studentEmail: 'other@example.com' }), start, end });
    batch.set(store.doc(p('customers', 'c1')), customer);
    batch.set(store.doc(p('students', 's1')), { name: 'Sam', email: SAM, classId: `${P}k1`, active: true });
    batch.set(store.doc(p('classes', 'k1')), cls());
  }
  await batch.commit();
}

const denied = (op: Promise<unknown>) => expect(op).rejects.toMatchObject({ code: 'permission-denied' });
const READS = [p('appointments', 'a1'), p('studentAppointments', 'a1'), p('customers', 'c1'), p('students', 's1'), p('classes', 'k1')];

let admin: Firestore, sam: Firestore, stranger: Firestore, anon: Firestore;

beforeAll(async () => {
  await Promise.all([setUser('admin'), setUser('sam'), setUser('stranger')]);
  [admin, sam, stranger, anon] = await Promise.all([as('admin', { admin: true }), as('sam'), as('stranger'), as()]);
});
beforeEach(() => reset(true));
afterAll(async () => {
  await reset(false);
  await Promise.all(apps.map((a) => deleteApp(a)));
  await deleteAdminApp(adminApp);
});

describe('admin', () => {
  it('reads and writes everything', async () => {
    const db = admin;
    for (const path of READS) await getDoc(doc(db, path));
    await setDoc(doc(db, p('appointments', 'a3')), appt());
    await updateDoc(doc(db, p('appointments', 'a1')), { status: 'completed' });
    await setDoc(doc(db, p('studentAppointments', 'a3')), view());
    await setDoc(doc(db, p('studentAppointments', 'a4')), { status: 'completed' }, { merge: true });
    await denied(setDoc(doc(db, p('studentAppointments', 'a5')), view({ customerPhone: '07700900123' })));
    await setDoc(doc(db, p('customers', 'c2')), { name: 'Al', nameLower: 'al', phone: '01614960000', email: '', notes: '' });
    await setDoc(doc(db, p('classes', 'k2')), cls({ name: 'L3' }));
    await setDoc(doc(db, p('students', 's3')), { name: 'Kim', email: 'kim@example.com', classId: `${P}k1`, active: true });
    await deleteDoc(doc(db, p('customers', 'c1')));
  });

  it('cannot write invalid appointments', async () => {
    const x = doc(admin, p('appointments', 'x'));
    await denied(setDoc(x, appt({ status: 'maybe' })));
    await denied(setDoc(x, appt({ description: '' })));
    await denied(setDoc(x, appt({ durationMins: 5 })));
    await denied(setDoc(x, appt({ end: Timestamp.fromDate(start) })));
    await denied(setDoc(x, appt({ studentEmail: 'Sam@Example.com' })));
  });

  it('cannot write invalid class schedules', async () => {
    const x = doc(admin, p('classes', 'x'));
    await denied(setDoc(x, cls({ days: [] })));
    await denied(setDoc(x, cls({ days: [7] })));
    await denied(setDoc(x, cls({ endDate: '2026-08-01' })));
    await denied(setDoc(x, cls({ startDate: '1/9/26' })));
  });

  it('cannot write invalid customers', async () => {
    const c1 = doc(admin, p('customers', 'c1'));
    await denied(setDoc(c1, { ...customer, phone: '+447700900123' }));
    await denied(setDoc(c1, { ...customer, nameLower: 'Jo Bloggs' }));
    await denied(setDoc(c1, { ...customer, name: '', nameLower: '' }));
  });
});

describe('student', () => {
  it('reads own appointments (student view only) and own student record', async () => {
    const db = sam;
    await getDoc(doc(db, p('studentAppointments', 'a1')));
    await getDocs(query(collection(db, 'studentAppointments'), where('studentEmail', '==', SAM)));
    await getDocs(query(collection(db, 'students'), where('email', '==', SAM)));
    // The full record holds the customer's surname and phone.
    await denied(getDoc(doc(db, p('appointments', 'a1'))));
    await denied(getDocs(query(collection(db, 'appointments'), where('studentEmail', '==', SAM))));
  });

  it('cannot read other data or write anything', async () => {
    const db = sam;
    await denied(getDoc(doc(db, p('studentAppointments', 'a2'))));
    await denied(getDocs(collection(db, 'studentAppointments')));
    await denied(updateDoc(doc(db, p('studentAppointments', 'a1')), { status: 'completed' }));
    await denied(getDoc(doc(db, p('customers', 'c1'))));
    await denied(getDoc(doc(db, p('classes', 'k1'))));
    await denied(updateDoc(doc(db, p('appointments', 'a1')), { status: 'completed' }));
    await denied(setDoc(doc(db, p('classes', 'k9')), cls()));
  });

  it('is denied until the email is verified', async () => {
    await setUser('sam', false);
    try {
      const db = await as('sam'); // a fresh login, so the token says "not verified"
      await denied(getDoc(doc(db, p('studentAppointments', 'a1'))));
      await denied(getDoc(doc(db, p('students', 's1'))));
    } finally {
      await setUser('sam');
    }
  });
});

describe('others', () => {
  it('signed-in user without the claim and not a student sees nothing', async () => {
    for (const path of READS) await denied(getDoc(doc(stranger, path)));
    await denied(setDoc(doc(stranger, p('appointments', 'x')), appt()));
  });

  it('signed-out user is denied everything', async () => {
    for (const path of READS) await denied(getDoc(doc(anon, path)));
  });
});
