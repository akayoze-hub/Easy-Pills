// services/AuthContext.js
import React, { createContext, useContext, useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db as firestore } from './firebase';
import { signIn as dbSignIn, signOut as dbSignOut } from './db';

const AuthContext = createContext(null);

function friendlyAuthError(e) {
  const code = e.code || '';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found'))
    return 'Incorrect email or password. Please try again.';
  if (code.includes('invalid-email'))
    return 'Please enter a valid email address.';
  if (code.includes('too-many-requests'))
    return 'Too many failed attempts. Please try again later.';
  if (code.includes('user-disabled'))
    return 'This account has been disabled.';
  if (code.includes('network-request-failed'))
    return 'Network error. Please check your connection.';
  return 'Something went wrong. Please try again.';
}

export function AuthProvider({ children }) {
  const [user, setUser]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  // Restore session on app launch
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const snap = await getDoc(doc(firestore, 'users', firebaseUser.uid));
        if (snap.exists()) {
          setUser({ id: firebaseUser.uid, ...snap.data() });
        }
      } else {
        setUser(null);
      }
      setLoading(false);
    });
    return unsub;
  }, []);

  async function login(email, password) {
    setLoading(true); setError('');
    try {
      const u = await dbSignIn(email, password);
      setUser(u); return u;
    } catch (e) {
      setError(friendlyAuthError(e)); return null;
    } finally { setLoading(false); }
  }

  async function refreshUser() {
    if (!user) return;
    const snap = await getDoc(doc(firestore, 'users', user.id));
    if (snap.exists()) setUser({ id: user.id, ...snap.data() });
  }

  // Optimistic in-memory patch for user prefs. Use this when you also write
  // to Firestore so the UI updates on the next frame instead of after the
  // network round-trip (e.g. dark mode, 24h time).
  function patchUser(updates) {
    setUser(prev => prev ? { ...prev, ...updates } : prev);
  }

  async function logout() { await dbSignOut(); setUser(null); }

  return (
    <AuthContext.Provider value={{ user, loading, error, login, logout, refreshUser, patchUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() { return useContext(AuthContext); }
