// Grants or removes the `admin` custom claim.
//   npm run set-admin -- someone@college.ac.uk          -> admin
//   npm run set-admin -- someone@college.ac.uk remove   -> not admin
// Needs GOOGLE_APPLICATION_CREDENTIALS pointing at a service account key for the target project
// (Console > Project settings > Service accounts > Generate new private key). Never commit the key.
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const [email, action] = process.argv.slice(2);
if (!email || (action && action !== 'remove')) {
  console.error('Usage: npm run set-admin -- <email> [remove]');
  process.exit(1);
}

initializeApp();
const user = await getAuth().getUserByEmail(email);
const claims = { ...user.customClaims, admin: action !== 'remove' };
await getAuth().setCustomUserClaims(user.uid, claims);
console.log(`${email}: admin=${claims.admin}. They must sign out and in again.`);
