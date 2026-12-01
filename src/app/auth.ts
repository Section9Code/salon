import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { auth } from './firebase';

async function isAdmin() {
  await auth.authStateReady();
  const user = auth.currentUser;
  return !!user && (await user.getIdTokenResult()).claims['admin'] === true;
}

/** Sends "/" to the right home page for the signed-in user. */
export const homeGuard: CanActivateFn = async () => {
  const router = inject(Router);
  if (await isAdmin()) return router.parseUrl('/admin');
  return router.parseUrl(auth.currentUser ? '/me' : '/login');
};

export const adminGuard: CanActivateFn = async () => {
  const router = inject(Router);
  return (await isAdmin()) || router.parseUrl('/');
};

export const studentGuard: CanActivateFn = async () => {
  const router = inject(Router);
  await auth.authStateReady();
  return !!auth.currentUser || router.parseUrl('/login');
};

/** Google accounts arrive with email_verified = true, so students skip the verify step. */
export async function signInWithGoogle(router: Router): Promise<string> {
  try {
    await signInWithPopup(auth, new GoogleAuthProvider().setCustomParameters({ prompt: 'select_account' }));
    await router.navigateByUrl('/');
    return '';
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return '';
    if (code === 'auth/popup-blocked') return 'Your browser blocked the Google sign-in window. Allow pop-ups and try again.';
    return 'Google sign-in failed. Try again.';
  }
}

export async function logout(router: Router) {
  await signOut(auth);
  await router.navigateByUrl('/login');
}
