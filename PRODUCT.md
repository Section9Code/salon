# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Admins: tutors and front-desk staff** at a college hair salon where students do the work on real customers. They take bookings over the phone and give each customer to a student in a class. They also look after the class lists and the customer records. Admin is a Firebase custom claim, set with `scripts/set-admin.mjs`.
- **Students** in hairdressing classes. They log in to see their own upcoming and past appointments and do nothing else (read-only).
- **Customers** never use the app. Staff enter their details.

## Product Purpose

The app replaces the salon's paper diary or spreadsheet. Success means:

- A phone booking takes less than a minute, with the customer still on the line.
- A student never gets two customers at the same time. The app always catches clashes. Staff can override a clash, but only on purpose.
- Students know who their customers are and what work is booked, without asking a tutor.
- The salon stops using the paper diary.

## Positioning

The app is built for a training salon. A customer is booked with a student in a class, not with a stylist, and class schedules decide which students can take bookings on a given day. That schedule includes term dates, the days a class runs and days off such as half term.

## Operating Context

- **Reception desktop:** staff are often on the phone while booking. The booking flow is two steps: customer by phone number, then a slot on a grid with one column per student.
- **Tablet on the salon floor:** tutors check the day and mark appointments completed or no-show, or cancel them.
- **Students' own phones:** students check "My appointments".
- All times are in Europe/London. Phone numbers are UK numbers.

## Capabilities and Constraints

- Angular 22 with standalone components and signals, plus Angular Material and Firebase (Auth, Firestore, Hosting). It runs on the Spark (free) plan, with no Cloud Functions in v1. SPEC.md is the functional source of truth.
- Screens: Login and Register, Day/Week/Month view, New/Edit booking (with the booking grid), Classes and class detail, Customers and customer detail, and My appointments.
- Terms to use: customer, booking or appointment, student, class, day off. Statuses are booked, completed, no-show and cancelled.
- Not in v1: SMS or email to customers, online booking, payments, reports.

## Brand Commitments

- Name: **Salon Manager**.
- The brand is defined in `docs/brand-guidelines.md` ("Fresh Blowout"): fun, light colours, easy to use. Voice is friendly, upbeat, clear and reassuring, with plain words and verbs on buttons. Tokens are in `assets/design-tokens.*`.
- There is no logo yet. A temporary ✂ wordmark is used until one exists.

## Evidence on Hand

- There are no testimonials, usage data or real customer content. Do not make any up.
- The salon's real name and the college's branding are not provided.

## Product Principles

1. **Booking speed comes first.** Every extra click or field slows down a call that is still in progress.
2. **The app must prevent clashes.** It shows a clash clearly and lets staff override it, but never silently.
3. **Use plain salon words.** Say customer, student and booking, never system terms.
4. **It must work on every device used.** That means a reception desktop, a tablet on the floor and a student's phone.

## Accessibility & Inclusion

The target is WCAG 2.1 AA (contrast already checked in the brand guidelines). The booking grid has a keyboard alternative: the Student, Start time and Duration fields. Status must never be shown by colour alone.
