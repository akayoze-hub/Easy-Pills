// app/(auth)/login.jsx
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
    KeyboardAvoidingView, Platform,
    ScrollView,
    StyleSheet,
    Text, TextInput, TouchableOpacity,
    View,
} from 'react-native';
import { ScreenEnter } from '../../components/screen-enter';
import { getTabsHref } from '../../constants/tabsHref';
import { Radii, Spacing } from '../../constants/theme';
import { useColors } from '../../hooks/useColors';
import { useAuth } from '../../services/AuthContext';

export default function LoginScreen() {
  const { login, loading, error } = useAuth();
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const [email, setEmail]         = useState('');
  const [password, setPassword]   = useState('');
  const [showPass, setShowPass]   = useState(false);

  async function handleLogin() {
    if (!email || !password) return;
    const user = await login(email.trim().toLowerCase(), password);
    if (user) {
      // Device setup is skipped for testing — go straight to the app.
      // To re-enable later, restore:
      //   if (user.role === 'patient' && !user.deviceId) {
      //     router.replace('/(auth)/device-setup');
      //   } else { router.replace(getTabsHref(user)); }
      router.replace(getTabsHref(user));
    }
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <ScreenEnter>
        <View style={styles.brand}>
          <View style={styles.pillIcon}><MaterialCommunityIcons name="pill" size={32} color={Colors.accent} /></View>
          <Text style={styles.brandName}>Easy<Text style={styles.brandItalic}>Pills</Text></Text>
          <Text style={styles.brandSub}>Smart Medication Management</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Welcome back</Text>
          <Text style={styles.cardSub}>Sign in to your account</Text>

          <View style={styles.field}>
            <Text style={styles.label}>EMAIL ADDRESS</Text>
            <TextInput style={styles.input} value={email} onChangeText={setEmail}
              placeholder="yousef@example.com" placeholderTextColor={Colors.textSubtle}
              autoCapitalize="none" keyboardType="email-address" autoCorrect={false} />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>PASSWORD</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput style={[styles.input, { flex: 1 }]} value={password} onChangeText={setPassword}
                placeholder="Enter password" placeholderTextColor={Colors.textSubtle} secureTextEntry={!showPass} />
              <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPass(v => !v)}>
                <Ionicons name={showPass ? 'eye-off-outline' : 'eye-outline'} size={20} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <TouchableOpacity style={[styles.loginBtn, loading && { opacity: 0.6 }]}
            onPress={handleLogin} disabled={loading} activeOpacity={0.85}>
            <Text style={styles.loginBtnText}>{loading ? 'Signing in…' : 'Sign In'}</Text>
          </TouchableOpacity>

          <View style={styles.linksContainer}>
            <TouchableOpacity onPress={() => router.push('/(auth)/forgot-password')}>
              <Text style={styles.linkText}>Forgot password?</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push('/(auth)/register')}>
              <Text style={styles.linkText}>Create account</Text>
            </TouchableOpacity>
          </View>
        </View>

        </ScreenEnter>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function makeStyles(C) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: C.bg },
    container: { flexGrow: 1, padding: Spacing.xl, paddingTop: 140, justifyContent: 'flex-start' },
    brand: { alignItems: 'center', marginBottom: Spacing.md },
    pillIcon: { width: 68, height: 68, borderRadius: Radii.lg, backgroundColor: C.accentLight, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.md },
    brandName: { fontSize: 34, fontWeight: '300', color: C.text, letterSpacing: -0.5 },
    brandItalic: { fontStyle: 'italic', color: C.accent, fontWeight: '400' },
    brandSub: { fontSize: 13, color: C.textMuted, marginTop: 4 },
    card: { backgroundColor: C.bgCard, borderRadius: Radii.xl, borderWidth: 1, borderColor: C.border, padding: Spacing.xl, marginBottom: Spacing.xl },
    cardTitle: { fontSize: 24, fontWeight: '300', color: C.text, marginBottom: 4 },
    cardSub: { fontSize: 13, color: C.textMuted, marginBottom: Spacing.xl },
    field: { marginBottom: Spacing.lg },
    label: { fontSize: 11, fontWeight: '500', color: C.textMuted, marginBottom: 6, letterSpacing: 0.4 },
    input: { backgroundColor: C.bg, borderRadius: Radii.sm, borderWidth: 1, borderColor: C.border, paddingHorizontal: Spacing.md, paddingVertical: 13, fontSize: 15, color: C.text },
    eyeBtn: { padding: 10, backgroundColor: C.bg, borderRadius: Radii.sm, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
    errorText: { fontSize: 13, color: C.red, marginBottom: Spacing.md, textAlign: 'center' },
    loginBtn: { backgroundColor: C.accent, borderRadius: Radii.sm, paddingVertical: 14, alignItems: 'center', marginTop: Spacing.sm },
    loginBtnText: { fontSize: 16, fontWeight: '600', color: '#fff' },
    linksContainer: { flexDirection: 'row', justifyContent: 'space-between', marginTop: Spacing.lg },
    linkText: { fontSize: 14, fontWeight: '500', color: C.accent },
  });
}
