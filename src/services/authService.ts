import { FirebaseError } from 'firebase/app';
import { browserLocalPersistence, browserSessionPersistence, onIdTokenChanged,
  setPersistence, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDocFromServer, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../config/firebaseConfig';
import type { Administrator } from '../models/user';

export function authenticationMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    if (['auth/network-request-failed', 'unavailable', 'deadline-exceeded'].includes(error.code)) {
      return 'Unable to connect. Please try again.';
    }
    if (['auth/user-token-expired', 'auth/invalid-user-token'].includes(error.code)) {
      return 'Your session has expired. Please log in again.';
    }
    if (error.code === 'permission-denied') return 'Access denied.';
    if (error.code === 'auth/too-many-requests') return 'Too many attempts. Please try again later.';
  }
  return 'Invalid email or password.';
}

function administrator(uid: string, data: Record<string, unknown> | undefined): Administrator | null {
  if (data?.['uid'] !== uid || data['role'] !== 'admin' || data['isActive'] !== true
    || typeof data['email'] !== 'string' || typeof data['displayName'] !== 'string') return null;
  return { uid, email: data['email'], displayName: data['displayName'], role: 'admin', isActive: true };
}

let loginPending = false;
export async function login(email: string, password: string, rememberMe: boolean): Promise<void> {
  if (loginPending) return;
  loginPending = true;
  try {
    await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
    const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
    const profile = await getDocFromServer(doc(db, 'users', credential.user.uid));
    if (!administrator(credential.user.uid, profile.data())) throw new FirebaseError('permission-denied', 'Access denied.');
  } catch (error) {
    if (auth.currentUser) await signOut(auth);
    throw new Error(authenticationMessage(error));
  } finally { loginPending = false; }
}

export async function logout(): Promise<void> { await signOut(auth); }

export function observeSession(onChange: (user: Administrator | null, message?: string, status?: 'checking') => void): () => void {
  let stopProfile: (() => void) | undefined;
  let generation = 0;
  let pendingMessage: string | undefined;
  let confirmedUid: string | null = null;
  const rejectSession = (message: string) => {
    confirmedUid = null;
    pendingMessage = message;
    onChange(null, message);
    void signOut(auth).catch(() => onChange(null, message));
  };
  const stopAuth = onIdTokenChanged(auth, (user) => {
    stopProfile?.();
    const current = ++generation;
    const message = pendingMessage;
    pendingMessage = undefined;
    if (!user) { confirmedUid = null; onChange(null, message); return; }
    if (confirmedUid !== user.uid) onChange(null, undefined, 'checking');
    stopProfile = onSnapshot(doc(db, 'users', user.uid), { includeMetadataChanges: true }, (snapshot) => {
      if (generation !== current) return;
      if (snapshot.metadata.fromCache) {
        // Never authorize a restored/new session from cache. A temporary network
        // loss in an already confirmed session must not discard an entered draft.
        if (confirmedUid !== user.uid) onChange(null, undefined, 'checking');
        return;
      }
      const profile = administrator(user.uid, snapshot.data());
      if (!profile) rejectSession('Access denied.');
      else { confirmedUid = user.uid; onChange(profile); }
    }, (error) => { if (generation === current) rejectSession(authenticationMessage(error)); });
  }, (error) => rejectSession(authenticationMessage(error)));
  return () => { generation++; stopProfile?.(); stopAuth(); };
}
