import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect, useRef } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { getTabsHref } from '../constants/tabsHref';
import { AuthProvider, useAuth } from '../services/AuthContext';

// Match the tab-screen body bg (Colors.bg) so there's no color seam
// peeking through during the tab transition / first paint.
const STACK_BG = '#FAF7F2';

function AuthGate() {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  // Track whether we've done the initial redirect for the current session.
  // This prevents refreshUser() calls from bouncing the user back to the home tab.
  const didRedirect = useRef(false);

  useEffect(() => {
    if (loading) return;

    if (!user) {
      // Logged out — reset so the next login triggers a fresh redirect
      didRedirect.current = false;
      if (segments[0] !== '(auth)') router.replace('/(auth)/login');
      return;
    }

    // Logged in — redirect to the correct tab group exactly once per session.
    // This bypasses any stale navigation state that Expo Router may have persisted.
    if (!didRedirect.current) {
      didRedirect.current = true;
      router.replace(getTabsHref(user));
    }
  }, [user, loading]);

  return null;
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'fade',
            animationDuration: 320,
            gestureEnabled: true,
            fullScreenGestureEnabled: true,
            contentStyle: { backgroundColor: STACK_BG },
          }}
        />
        <AuthGate />
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
