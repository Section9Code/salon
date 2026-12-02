# Salon Manager

A booking app for a training hair salon, such as the salon at a college where students do the work under a tutor.

Staff take bookings by phone, keep a list of customers, and book each customer with a student. Students log in to see their own appointments. The app replaces the paper diary at the front desk.

It is built with Angular and Firebase. There is no server code to run: the app talks to Firebase directly, and Firestore security rules control who can see what.

## What it does

**For staff (tutors and front desk)**

- **Book an appointment in under a minute.** Type the caller's phone number to find them, or add them as a new customer. Then choose a date and a class, and tap a free slot on the grid. Each student has a column, and bookings they already have show as shaded blocks.
- **No double-booking by mistake.** If the time overlaps one of the student's other bookings, the app shows which booking it clashes with. Staff can choose another time or book anyway.
- **See the day.** View appointments by day, week or month, and filter by class. Mark each one completed, no-show or cancelled, with an undo.
- **Manage classes.** Set the weekdays each class runs, its start and end dates, and days off such as holidays and half term. When booking, the app lists only the classes that run on the chosen date, and points to the next date with a class if none runs that day.
- **Manage students and customers.** Add students to a class by email. Keep customer notes such as allergies or hair type, and see each customer's booking history.

**For students**

- Log in to see upcoming and past appointments: the date, time, the customer's first name and the work to be done.

The app works on a desktop at reception, a tablet on the salon floor, and a student's phone.

## How access works

| Role | Can do | How someone gets it |
|---|---|---|
| Admin | Read and change everything | A Firebase Auth custom claim `admin: true`, set with `scripts/set-admin.mjs`. The app cannot set this claim. |
| Student | Read only their own appointments | Staff add the student's email to a class. The student registers with that email and verifies it, or uses Google sign-in. |
| Anyone else | Nothing | Anyone can create an account, but the rules give an account no access unless its verified email is on a student record. |

The UI checks these roles too, but only the rules in [`firestore.rules`](firestore.rules) enforce them. The rules also validate each document's shape: field types, lengths, UK phone format, and that an appointment's end time matches its duration.

## Tech stack

- Angular 22: standalone components, signals, `resource()`, and Angular Material (M3 theme)
- Firebase Auth (email and password, Google), Cloud Firestore, and Firebase Hosting
- The Firebase modular JS SDK, used directly
- Vitest for unit tests and for the rules tests, which run against the dev project

It runs on the Firebase Spark (free) plan. There are no Cloud Functions.

## Project layout

```
src/app/
  admin/        Staff pages: day view, booking (book.ts, slot-grid.ts), customers, classes
  pages/        Login, student registration, the student's "my appointments" page
  auth.ts       Sign-in helpers and route guards
  db.ts         All Firestore reads and writes
  util.ts       Dates, schedules, phone numbers, overlap checks
firestore.rules Security rules
tests/          Rules tests (run against the Firestore emulator)
scripts/        set-admin.mjs: grant or remove the admin claim
docs/           Brand guidelines
SPEC.md         Full specification
PRODUCT.md      Who uses it and what good looks like
```

## Run it yourself

You need Node.js and your own Firebase project. The config in `src/environments/environment.development.ts` points at the author's dev project. Replace it with yours, or you will not be able to sign in.

1. In the [Firebase console](https://console.firebase.google.com/), create a project.
   - Authentication → Sign-in method: enable **Email/Password** and **Google**.
   - Firestore: create a database in production mode. The original uses region `europe-west2` (London).
   - Project settings → Your apps: add a **Web app** and copy its config.
2. Paste the config into `src/environments/environment.development.ts`. Put your project id in `.firebaserc` as both `default` and `dev`.
3. Install, then deploy the security rules and indexes:
   ```bash
   npm install
   npx firebase login
   npm run deploy:rules
   ```
4. Create your first admin:
   - Create the user: Authentication → Users → Add user, or sign in to the app once with Google.
   - Project settings → Service accounts → **Generate new private key**. Save the key **outside the repository** and never commit it.
   - Run:
     ```bash
     GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json npm run set-admin -- you@example.com
     ```
   - Sign out of the app and sign in again so the new claim takes effect.
5. Start the app:
   ```bash
   npm start   # http://localhost:4200
   ```

Then add a class, add students to it, and make a booking. Students register on the login page with the email you added and click the link in the verification email.

### Other commands

```bash
npm test             # unit tests (Vitest)
npm run test:rules   # security rules tests, run against the dev project; deploy the rules first.
                     # Needs GOOGLE_APPLICATION_CREDENTIALS, as for set-admin. See tests/rules.test.ts
npm run deploy:dev   # build and deploy hosting and rules to the dev project
```

For production, put a second project's config in `src/environments/environment.ts` and add a `prod` alias to `.firebaserc`.

## Notes and limits

- Times use the time zone of the device showing them, so every device should be set to UK time. Phone numbers must be UK format.
- The booking grid covers 08:00 to 18:00.
- The clash check runs in the browser before saving, not in a transaction. Two people booking the same student at the same moment could both succeed. See SPEC.md §6.
- The app sends no texts or emails to customers, and it has no online booking, payments or reports. SPEC.md lists these as later work.

## Licence

No licence has been chosen yet. Until one is added, the usual copyright rules apply.
