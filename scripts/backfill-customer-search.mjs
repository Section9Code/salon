// One-off: gives every existing customer the searchKeys that surname search needs. Safe to run again.
//   GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json node scripts/backfill-customer-search.mjs
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

// Same as nameKeys in src/app/util.ts.
const nameKeys = (name) => [
  ...new Set(name.toLowerCase().split(/[\s-]+/).filter(Boolean).flatMap((w) => Array.from(w, (_, i) => w.slice(0, i + 1)))),
];

initializeApp();
const db = getFirestore();
const customers = (await db.collection('customers').get()).docs;
const writer = db.bulkWriter();
for (const d of customers) writer.update(d.ref, { searchKeys: nameKeys(d.data().name) });
await writer.close();
console.log(`Updated ${customers.length} customers.`);
