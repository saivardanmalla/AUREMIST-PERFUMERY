import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, googleAuthProvider, PRIMARY_OWNER_EMAIL } from '../lib/firebase.ts';

interface AuthContextValue {
  user: User | null;
  isAdmin: boolean;
  loading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<boolean>;
  logout: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const checkAdminRole = useCallback(async (u: User | null): Promise<boolean> => {
    if (!u || !u.emailVerified) return false;
    if (u.email?.toLowerCase() === PRIMARY_OWNER_EMAIL.toLowerCase()) {
      return true;
    }
    try {
      const snap = await getDoc(doc(db, 'admins', u.uid));
      return snap.exists() && snap.data().active === true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        const adminOk = await checkAdminRole(nextUser);
        setIsAdmin(adminOk);
      } else {
        setIsAdmin(false);
      }
      setLoading(false);
    });
    return () => unsub();
  }, [checkAdminRole]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const adminOk = await checkAdminRole(cred.user);
      setIsAdmin(adminOk);
      if (!adminOk) {
        setAuthError(
          `Signed in as ${cred.user.email}, which is not authorized as an AUREMIST store administrator.`,
        );
      }
      return adminOk;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign-in failed.';
      setAuthError(message);
      return false;
    }
  }, [checkAdminRole]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setIsAdmin(false);
    setAuthError(null);
  }, []);

  const getIdToken = useCallback(async () => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, isAdmin, loading, authError, signInWithGoogle, logout, getIdToken }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
