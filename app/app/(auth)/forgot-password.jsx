// app/(auth)/forgot-password.jsx
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
    Alert,
    KeyboardAvoidingView, Platform,
    ScrollView,
    StyleSheet,
    Text, TextInput, TouchableOpacity,
    View,
} from 'react-native';
import { ScreenEnter } from '../../components/screen-enter';
import { Radii, Spacing } from '../../constants/theme';
import { useColors } from '../../hooks/useColors';
import { sendPasswordReset } from '../../services/db';

export default function ForgotPasswordScreen() {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [success, setSuccess] = useState(false);

  function validateForm() {
    const newErrors = {};
    if (!email.trim()) newErrors.email = 'Email is required';
    else if (!/\S+@\S+\.\S+/.test(email)) newErrors.email = 'Invalid email format';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleReset() {
    if (!validateForm()) return;
    setLoading(true);
    try {
      await sendPasswordReset(email.trim().toLowerCase());
      setSuccess(true);
    } catch (error) {
      Alert.alert('Reset Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <ScreenEnter>
          <View style={styles.brand}>
            <View style={styles.pillIcon}><Text style={{ fontSize: 30 }}>✉️</Text></View>
            <Text style={styles.brandName}>Check Your Email</Text>
            <Text style={styles.brandSub}>Password reset link sent</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Reset Link Sent</Text>
            <Text style={styles.cardSub}>
              We've sent a password reset link to{'\n'}
              <Text style={styles.emailText}>{email}</Text>
            </Text>

            <Text style={styles.instructions}>
              Check your inbox and follow the link to reset your password. If you don't see the email, check your spam folder.
            </Text>

            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => router.replace('/(auth)/login')}
              activeOpacity={0.85}
            >
              <Text style={styles.backBtnText}>Back to Sign In</Text>
            </TouchableOpacity>
          </View>
          </ScreenEnter>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <ScreenEnter>
        <View style={styles.brand}>
          <View style={styles.pillIcon}><Text style={{ fontSize: 30 }}>🔐</Text></View>
          <Text style={styles.brandName}>Easy<Text style={styles.brandItalic}>Pills</Text></Text>
          <Text style={styles.brandSub}>Reset your password</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Forgot Password</Text>
          <Text style={styles.cardSub}>Enter your email to receive a reset link</Text>

          <View style={styles.field}>
            <Text style={styles.label}>EMAIL ADDRESS</Text>
            <TextInput
              style={[styles.input, errors.email && styles.inputError]}
              value={email} onChangeText={setEmail}
              placeholder="your@email.com" placeholderTextColor={Colors.textSubtle}
              autoCapitalize="none" keyboardType="email-address" autoCorrect={false}
            />
            {errors.email && <Text style={styles.errorText}>{errors.email}</Text>}
          </View>

          <TouchableOpacity
            style={[styles.resetBtn, loading && { opacity: 0.6 }]}
            onPress={handleReset} disabled={loading} activeOpacity={0.85}
          >
            <Text style={styles.resetBtnText}>{loading ? 'Sending…' : 'Send Reset Link'}</Text>
          </TouchableOpacity>

          <View style={styles.signInPrompt}>
            <Text style={styles.signInText}>Remember your password? </Text>
            <TouchableOpacity onPress={() => router.replace('/(auth)/login')}>
              <Text style={styles.signInLink}>Sign in</Text>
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
    container: { flexGrow: 1, padding: Spacing.xl, paddingTop: Spacing.xxl, justifyContent: 'center' },
    brand: { alignItems: 'center', marginBottom: Spacing.xxl },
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
    inputError: { borderColor: C.red },
    errorText: { fontSize: 12, color: C.red, marginTop: 4 },
    resetBtn: { backgroundColor: C.accent, borderRadius: Radii.sm, paddingVertical: 14, alignItems: 'center', marginTop: Spacing.sm },
    resetBtnText: { fontSize: 16, fontWeight: '600', color: '#fff' },
    signInPrompt: { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.lg },
    signInText: { fontSize: 14, color: C.textMuted },
    signInLink: { fontSize: 14, fontWeight: '600', color: C.accent },
    emailText: { fontSize: 15, fontWeight: '600', color: C.accent, textAlign: 'center' },
    instructions: { fontSize: 14, color: C.textMuted, lineHeight: 20, textAlign: 'center', marginVertical: Spacing.lg },
    backBtn: { backgroundColor: C.bg, borderRadius: Radii.sm, borderWidth: 1, borderColor: C.border, paddingVertical: 14, alignItems: 'center', marginTop: Spacing.lg },
    backBtnText: { fontSize: 16, fontWeight: '600', color: C.accent },
  });
}
