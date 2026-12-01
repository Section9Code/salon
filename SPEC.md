# Salon Manager — Specification (v1)

A web app for a college hair salon. Staff take phone bookings, store customers, and book each customer with a student from a class. Students log in to see their own appointments.

## 1. Scope

**In v1**
- Admin and student login.
- Classes and the students in them.
- Customers (name, phone, optional email).
- Appointments: customer + student + date/start time + duration + description of the work.
- Day view of appointments for staff.
- "My appointments" view for students.

**Not in v1** (add later, most need Cloud Functions)
- SMS or email to customers (confirmations, reminders).
- Online booking by customers.
- Payments, prices, stock.
- Recurring bookings.
- Reports and exports.
- Drag-and-drop calendar.

## 2. Stack

| Part | Choice |
|---|---|
| Frontend | Angular (current version), standalone components, signals, Angular Router |
| UI | Angular Material (form fields, table, datepicker, dialog, snackbar) |
| Firebase SDK | `firebase` modular JS SDK, used directly (`@angular/fire` does not support Angular 22 yet) |
| Auth | Firebase Auth: Google sign-in (popup) and email + password |
| Database | Cloud Firestore |
| Hosting | Firebase Hosting |
| Environments | Angular `environment.development.ts` → Firebase dev project; `environment.ts` → prod project (later) |
| Plan | Spark (free) is enough. No Cloud Functions in v1. |

Time zone: all times shown in `Europe/London`. Stored as Firestore `Timestamp`.

## 3. Roles and auth

### Admin
- Full read and write on all data.
- A user is an admin when their Firebase Auth user has the custom claim `admin: true`.
- Custom claims can only be set with the Firebase Admin SDK, never from the app. Admins are added or removed with a small local script, `scripts/set-admin.mjs` (see §10 Setup).
- After a claim changes, the user must sign out and in again (or the app calls `getIdToken(true)`) before the new token carries it.

### Student
- Read-only. Sees only appointments booked with them.
- Flow:
  1. Admin adds the student to a class with their email address.
  2. Student opens the app, chooses **Register**, and signs up with that same email.
  3. App sends a Firebase verification email. Student clicks the link.
  4. After verification, app reloads the user and forces a token refresh (`user.reload()` then `getIdToken(true)`), so `email_verified` is `true` in the rules.
  5. App queries `students` where `email == user.email`. No match → show "Your tutor has not added you yet" and sign out.
- **Google sign-in:** a student (or admin) whose email is a Google account can use **Sign in with Google** instead. Google accounts arrive with `email_verified = true`, so steps 2–4 are skipped. Admin status still comes only from the `admin` claim, which `set-admin` can grant to a Google user like any other.
- Anyone can create a Firebase Auth account, but an account whose email is not on a student record can read nothing. Rules enforce this, not the UI.
- Why this design: the client SDK cannot create accounts for other people without signing out the admin. Self-registration with an email match avoids Cloud Functions.

### Routing
- After login: read `(await user.getIdTokenResult()).claims.admin`. If `true` → `/admin`, else → `/me`.
- `adminGuard` protects `/admin/**`. `studentGuard` protects `/me`.
- Password reset uses Firebase's built-in reset email.

## 4. Data model (Firestore)

All collections are top level. There is no admins collection: the admin role lives only in the Auth custom claim.

### `classes/{id}`
| Field | Type | Notes |
|---|---|---|
| `name` | string | e.g. "Level 2 Hairdressing — Tue AM" |
| `description` | string? | |
| `active` | bool | inactive classes are hidden from booking |
| `days` | int[] | weekdays the class runs, 0 = Sunday … 6 = Saturday; at least one |
| `startDate` | string | first day, `YYYY-MM-DD`, inclusive |
| `endDate` | string | last day, `YYYY-MM-DD`, inclusive, ≥ `startDate` |
| `excludedDates` | string[] | `YYYY-MM-DD` days with no class (holidays, half term) |
| `createdAt` | timestamp | |

### `students/{id}`
| Field | Type | Notes |
|---|---|---|
| `name` | string | |
| `email` | string | stored lowercase; used for login match |
| `classId` | string | id of a `classes` doc |
| `active` | bool | inactive students are hidden from booking, history is kept |

### `customers/{id}`
| Field | Type | Notes |
|---|---|---|
| `name` | string | 1–100 chars |
| `nameLower` | string | `name.toLowerCase()`, for prefix search |
| `phone` | string | digits only, UK format starting `0`, e.g. `07700900123`. `+44` is converted to `0` on input. |
| `email` | string? | optional |
| `notes` | string? | optional, e.g. allergies, hair type |
| `createdAt` | timestamp | |

### `appointments/{id}`
| Field | Type | Notes |
|---|---|---|
| `customerId` | string | |
| `customerName` | string | copied from customer at booking |
| `customerPhone` | string | copied from customer at booking |
| `studentId` | string | |
| `studentName` | string | copied |
| `studentEmail` | string | copied, lowercase; used by student read rule |
| `classId` | string | copied from student |
| `start` | timestamp | |
| `durationMins` | int | 15–480, default 60 |
| `end` | timestamp | `start + durationMins` |
| `description` | string | the work to do, 1–1000 chars, required |
| `status` | string | `booked` \| `completed` \| `cancelled` \| `no-show` |
| `createdBy` | string | admin uid |
| `createdAt` | timestamp | |

**Copied fields:** names and phone are copied onto each appointment so every list needs only one query. If a customer's name or phone changes later, past appointments keep the old values. If a student's email changes, the app must update `studentEmail` on that student's appointments in the same batch (otherwise the student loses access to them).

### Indexes (`firestore.indexes.json`)
| Collection | Fields | Used by |
|---|---|---|
| `appointments` | `classId` ASC, `start` ASC | day view filtered by class |
| `appointments` | `studentId` ASC, `start` ASC | clash check |
| `appointments` | `studentEmail` ASC, `start` ASC | student "my appointments" |
| `appointments` | `customerId` ASC, `start` DESC | customer history |

Day view without a class filter uses only `start` (single-field index, automatic).

## 5. Screens and flows

### 5.1 Login / Register / Reset password
- Login: email + password.
- Register (students only): email + password, then "check your email" screen with a "I have verified" button that reloads the user.
- Reset: email field, sends Firebase reset email.

### 5.2 Day view — `/admin` (admin home)
- **Day / Week / Month** toggle (default Day). Week runs Monday–Sunday.
- Prev/next buttons move by the selected unit; **Today**; a "Go to date" datepicker.
- Optional class filter.
- One query for the whole range (`start` in range, optionally `classId ==`).
- Appointments grouped by day, each group headed "Monday 7 December · <classes running that day>" (active classes where `runsOn` is true, or "no classes"). Today's heading is highlighted.
- Day and Week show every day (empty days say "No appointments."); Month shows only days that have appointments.
- Table sorted by start time: time, duration, customer name + phone, student, class, description, status.
- Row actions: **Edit**, **Completed**, **No-show**, **Cancel**.
- Cancelled appointments shown greyed out.
- Button: **New booking**.

### 5.3 New booking / take a call — `/admin/book` (main flow)
Designed to be done while on the phone. Two steps.

**Step 1: Customer.** Type phone number. App normalises it and does a prefix search on `customers.phone`.
- Match → click it → straight to step 2.
- No match → name (required), email and notes (optional) → **Next**. Name and a valid UK phone are checked here; the customer is saved in the same batch as the booking.

**Step 2: Slot.**
1. Customer summary, with **Change** to go back.
2. Date (Material datepicker) and class. The class list shows only active classes that run on the date (§5.4). Changing the date clears a class that does not run on it.
3. **Booking grid:** one column per active student in the class, time running down from 08:00 to 18:00 in 15-minute rows. Existing non-cancelled bookings show as neutral "taken" blocks with their times and customer. Click (or tap on a touch screen) in a column to book 1 hour from that row, or drag with a mouse to choose the length; on touch screens a swipe scrolls instead. The selection shows as a pink box; if it overlaps a booking it turns amber, says "Clash", and a line under the grid names the booking.
4. Under the grid, Student / Start time / Duration fields mirror the selection and can be edited by keyboard (accessible alternative to drawing).
5. Description (required).
6. **Clash check** on save: query the student's appointments that day (`studentId ==`, `start` in day range), drop `cancelled`, test overlap with `[start, end)`. If any overlap, show them and offer **Book anyway**.
7. Save → back to the day view on the booked date, with a confirmation ("Booked! Jo with Priya, Tue 2 Dec, 14:30") and the new row highlighted. A clash offers **Choose another time** (main) or **Book anyway**; changing the student, time or duration clears the warning so the new slot is checked again.

Edit opens straight at step 2 with the booking as the selection (its own block hidden). Its existing class and student stay selectable even if now inactive or off-schedule.

### 5.4 Classes — `/admin/classes`
- List of classes with their schedule ("Mon, Tue, Thu · 1 Sep 2026 – 28 Feb 2027 · 2 day(s) off"). Add / edit / deactivate.
- Class form: name, description, weekday checkboxes (Mon–Sun, at least one), From and Until dates, and a list of days off (add a date, click to remove).
- A class runs on a date when: date is within From–Until (inclusive), its weekday is ticked, and it is not a day off. One shared function `runsOn(class, date)` decides this everywhere.
- Class detail `/admin/classes/:id`: list of students in it. Add / edit / deactivate student (name, email). v1 does not show whether a student has registered.

### 5.5 Customers — `/admin/customers`
- Search box. Input with only digits/`+`/spaces → phone prefix search. Otherwise → `nameLower` prefix search. Max 20 results.
- Add / edit customer.
- Customer detail `/admin/customers/:id`: contact info, notes, appointment history (newest first), **New booking** button (prefills customer), **Delete customer** (confirm dialog; deletes the customer and all their appointments in one batch).

### 5.6 My appointments — `/me` (student)
- Two lists: **Upcoming** and **Past**. Each item: date, time, duration, customer first name, description, status.
- Query must filter `studentEmail == <own email, lowercase>`, otherwise the rules reject it.
- Read-only.

### Validation (client, matched by rules)
- Phone: strip spaces, dashes, brackets; `+44` → `0`; must match `^0[0-9]{9,10}$`.
- Email (optional on customer, required on student): standard email check; stored lowercase.
- Duration: 15–480 minutes.

## 6. Security rules (`firestore.rules`)

```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {

    function signedIn() {
      return request.auth != null;
    }

    function isAdmin() {
      return signedIn() && request.auth.token.admin == true;
    }

    // Verified user whose login email equals the given (lowercase) email.
    function isVerifiedEmail(e) {
      return signedIn()
        && request.auth.token.email_verified == true
        && request.auth.token.email.lower() == e;
    }

    function str(d, f, min, max) {
      return d[f] is string && d[f].size() >= min && d[f].size() <= max;
    }

    function optStr(d, f, max) {
      return !(f in d) || (d[f] is string && d[f].size() <= max);
    }

    function isDate(v) {
      return v is string && v.matches('^[0-9]{4}-[0-9]{2}-[0-9]{2}$');
    }

    function validClass(d) {
      return str(d, 'name', 1, 100)
        && optStr(d, 'description', 1000)
        && d.active is bool
        && d.days is list && d.days.size() >= 1 && d.days.hasOnly([0, 1, 2, 3, 4, 5, 6])
        && isDate(d.startDate) && isDate(d.endDate) && d.endDate >= d.startDate
        && d.excludedDates is list && d.excludedDates.size() <= 366;
    }

    function validStudent(d) {
      return str(d, 'name', 1, 100)
        && str(d, 'email', 3, 254)
        && d.email == d.email.lower()
        && str(d, 'classId', 1, 100)
        && d.active is bool;
    }

    function validCustomer(d) {
      return str(d, 'name', 1, 100)
        && d.nameLower == d.name.lower()
        && d.phone is string && d.phone.matches('^0[0-9]{9,10}$')
        && optStr(d, 'email', 254)
        && optStr(d, 'notes', 2000);
    }

    function validAppointment(d) {
      return d.keys().hasAll(['customerId', 'customerName', 'customerPhone',
                              'studentId', 'studentName', 'studentEmail', 'classId',
                              'start', 'durationMins', 'end', 'description',
                              'status', 'createdBy', 'createdAt'])
        && d.start is timestamp
        && d.durationMins is int
        && d.durationMins >= 15 && d.durationMins <= 480
        && d.end == d.start + duration.value(d.durationMins, 'm')
        && str(d, 'description', 1, 1000)
        && d.studentEmail == d.studentEmail.lower()
        && d.status in ['booked', 'completed', 'cancelled', 'no-show'];
    }

    match /classes/{id} {
      allow read, delete: if isAdmin();
      allow create, update: if isAdmin() && validClass(request.resource.data);
    }

    match /students/{id} {
      allow read: if isAdmin() || isVerifiedEmail(resource.data.email);
      allow delete: if isAdmin();
      allow create, update: if isAdmin() && validStudent(request.resource.data);
    }

    match /customers/{id} {
      allow read, delete: if isAdmin();
      allow create, update: if isAdmin() && validCustomer(request.resource.data);
    }

    match /appointments/{id} {
      allow read: if isAdmin() || isVerifiedEmail(resource.data.studentEmail);
      allow delete: if isAdmin();
      allow create, update: if isAdmin() && validAppointment(request.resource.data);
    }
  }
}
```

**Known limit:** the clash check runs in the client and is not a transaction. Two admins booking the same student in the same second could double-book. Fine for one front desk. Upgrade path: a per-student-per-day lock doc written in a transaction.

## 7. Data protection (UK GDPR)

- Customer name, phone, email and notes are personal data. Keep `notes` to what is needed for the service.
- Admin can delete a customer and all their appointments (§5.5).
- The student screen shows only the customer's first name. **Known limit:** the rules let a student read their whole appointment document, which includes `customerName` and `customerPhone`, so a technical student could get the phone number through the SDK. Fix if needed: move customer contact fields off `appointments` into an admin-only subcollection, or give students a separate stripped-down copy.
- The college should cover this app in its privacy notice and set a retention period (e.g. delete customers with no appointment in 2 years — manual in v1).

## 8. Project layout

```
salon-mgr/
  firebase.json
  firestore.rules
  firestore.indexes.json
  src/app/
    app.routes.ts            # lazy-loaded routes + guards
    firebase.ts              # app/auth/db instances from src/environments
    auth.ts                  # homeGuard, adminGuard, studentGuard, logout
    db.ts                    # types + all Firestore reads/writes
    util.ts                  # normalisePhone, overlaps, date helpers (+ util.spec.ts)
    pages/                   # login, register, me (student)
    admin/                   # shell, day, book, classes, class-detail, customers, customer-detail
  tests/
    rules.test.ts            # @firebase/rules-unit-testing
  scripts/
    set-admin.mjs            # grants/removes the admin claim (Admin SDK, run locally)
```

Data access is plain async functions in `db.ts`, no services or state library. Components use signals and `resource()`.

## 9. Acceptance criteria

1. Admin logs in and lands on today's day view.
2. Admin creates a class and adds students to it.
3. During a call, admin finds an existing customer by phone, or adds a new one (name + phone, optional email), and books them with a student: date, start time, duration, description. Whole flow takes under about one minute.
4. Booking a slot that overlaps another non-cancelled booking for the same student shows a warning; admin can still book.
5. Admin can mark an appointment completed, no-show, or cancelled, and can edit it.
6. A student who registers with an email that is on a student record, and verifies it, sees only their own appointments.
7. A user whose email is not on a student record sees the "not added yet" message and can read no data.
8. Students and signed-out users cannot read customers, classes, other students, or other students' appointments (proved by the rules tests).
9. Deleting a customer removes their appointments.

## 10. Setup and testing

### Setup
Development runs against a real Firebase **dev** project; no emulators (they need Java, which is not wanted on dev machines). A separate prod project comes later.

1. Create the dev project; enable Email/Password auth and Firestore (region `europe-west2`, London).
2. Put its web config in `src/environments/environment.development.ts` and its id in `.firebaserc`.
3. `npm run deploy:rules` (rules + indexes).
4. Create the first admin: add a user in the Auth console, then `npm run set-admin -- <email>` (add `remove` to take the claim away), with `GOOGLE_APPLICATION_CREDENTIALS` pointing at a service account key that is never committed.

### Tests
- `tests/rules.test.ts` with `@firebase/rules-unit-testing` against the Firestore emulator (needs Java, so it runs in CI, not on dev machines):
  - user with `{ admin: true }` claim (`authenticatedContext(uid, { admin: true })`) can read/write all collections;
  - signed-in user without the claim cannot write classes, students, customers or appointments;
  - verified student reads own appointments and own student record;
  - student cannot read another student's appointments, customers, or classes;
  - unverified user with a matching email is denied;
  - signed-out user is denied everything;
  - invalid appointment (bad status, `end` not equal to `start + duration`, empty description) is rejected.
- Unit test for `overlaps()` (touching edges are not a clash: 10:00–11:00 and 11:00–12:00 do not overlap).
- Unit test for `normalisePhone()` (`+44 7700 900123` → `07700900123`).
- Manual: run the booking flow end to end against the dev project.
