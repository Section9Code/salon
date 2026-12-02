// One-off: creates the student's view (studentAppointments) of every existing appointment.
// Safe to run again. Run it once after deploying the rules that hide `appointments` from students:
//   GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json node scripts/backfill-student-view.mjs
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

initializeApp();
const db = getFirestore();
const notes = new Map((await db.collection('customers').get()).docs.map((d) => [d.id, d.data().notes ?? '']));
const appts = (await db.collection('appointments').get()).docs;
const writer = db.bulkWriter();
for (const d of appts) {
  const a = d.data();
  writer.set(db.doc(`studentAppointments/${d.id}`), {
    studentEmail: a.studentEmail, start: a.start, end: a.end, description: a.description, status: a.status,
    customerFirstName: a.customerName.split(' ')[0],
    customerNotes: a.customerNotes ?? notes.get(a.customerId) ?? '',
  });
}
await writer.close();
console.log(`Copied ${appts.length} appointments to studentAppointments.`);
