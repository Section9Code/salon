# Salon Manager

Booking app for a college hair salon. Angular 22 + Firebase (Auth, Firestore, Hosting). See [SPEC.md](SPEC.md).

Local development runs against a real Firebase **dev** project (no emulators, no Java needed).

## One-time setup of the dev project

1. In the Firebase console create a project (e.g. `salon-mgr-dev`):
   - Authentication → Sign-in method → enable **Email/Password** and **Google**.
   - Firestore → create database, region `europe-west2` (London), production mode.
   - Project settings → Your apps → add a **Web app**; copy its config.
2. Paste the config into `src/environments/environment.development.ts`.
3. Put the project id in `.firebaserc` (`default` and `dev`).
4. `npm install`, then `npx firebase login` and `npm run deploy:rules` (security rules + indexes).
5. Create your admin:
   - Authentication → Users → Add user, **or** enable the Google provider and sign in once with Google so the user exists.
   - Project settings → Service accounts → **Generate new private key**. Save it outside the repo.
   - `GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json npm run set-admin -- you@college.ac.uk`

## Run

```bash
npm start             # http://localhost:4200, uses the dev project
npm test              # unit tests (Vitest)
```

Students: add them to a class with their email, then they use **Create your account** on the login page and click the verification email.

## Deploy to dev hosting

```bash
npm run deploy:dev
```

A production project comes later: add its config to `src/environments/environment.ts` and a `prod` alias to `.firebaserc`.

## Rules tests

`tests/rules.test.ts` runs against the Firestore emulator, which needs Java 21+. It is not run on this machine; run it in CI (`npm run test:rules`).
