// app/(auth)/register.jsx
import { MaterialCommunityIcons } from '@expo/vector-icons';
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
import { createUser } from '../../services/db';

export default function RegisterScreen() {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState('patient');
  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  function validateForm() {
    const newErrors = {};
    if (!name.trim()) newErrors.name = 'Full name is required';
    if (!email.trim()) newErrors.email = 'Email is required';
    else if (!/\S+@\S+\.\S+/.test(email)) newErrors.email = 'Invalid email format';
    if (!password) newErrors.password = 'Password is required';
    else if (password.length < 6) newErrors.password = 'Password must be at least 6 characters';
    if (!confirmPassword) newErrors.confirmPassword = 'Please confirm your password';
    else if (password !== confirmPassword) newErrors.confirmPassword = 'Passwords do not match';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleRegister() {
    if (!validateForm()) return;
    setLoading(true);
    try {
      await createUser(email.trim().toLowerCase(), password, name.trim(), role);
      Alert.alert(
        'Registration Successful',
        'Please check your email to verify your account before signing in.',
        [{ text: 'OK', onPress: () => router.replace('/(auth)/login') }]
      );
    } catch (error) {
      Alert.alert('Registration Error', error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <ScreenEnter>
        <View style={styles.brand}>
          <View style={styles.pillIcon}><MaterialCommunityIcons name="pill" size={32} color={Colors.accent} /></View>
          <Text style={styles.brandName}>Easy<Text style={styles.brandItalic}>Pills</Text></Text>
          <Text style={styles.brandSub}>Create your account</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Sign up</Text>
          <Text style={styles.cardSub}>Join EasyPills today</Text>

          <View style={styles.field}>
            <Text style={styles.label}>FULL NAME</Text>
            <TextInput
              style={[styles.input, errors.name && styles.inputError]}
              value={name} onChangeText={setName}
              placeholder="Enter your full name" placeholderTextColor={Colors.textSubtle}
              autoCapitalize="words"
            />
            {errors.name && <Text style={styles.errorText}>{errors.name}</Text>}
          </View>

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

          <View style={styles.field}>
            <Text style={styles.label}>PASSWORD</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1 }, errors.password && styles.inputError]}
                value={password} onChangeText={setPassword}
                placeholder="Create password" placeholderTextColor={Colors.textSubtle}
                secureTextEntry={!showPass}
              />
              <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPass(v => !v)}>
                <Text style={{ fontSize: 18 }}>{showPass ? '🙈' : '👁'}</Text>
              </TouchableOpacity>
            </View>
            {errors.password && <Text style={styles.errorText}>{errors.password}</Text>}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>CONFIRM PASSWORD</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1 }, errors.confirmPassword && styles.inputError]}
                value={confirmPassword} onChangeText={setConfirmPassword}
                placeholder="Confirm password" placeholderTextColor={Colors.textSubtle}
                secureTextEntry={!showConfirmPass}
              />
              <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowConfirmPass(v => !v)}>
                <Text style={{ fontSize: 18 }}>{showConfirmPass ? '🙈' : '👁'}</Text>
              </TouchableOpacity>
            </View>
            {errors.confirmPassword && <Text style={styles.errorText}>{errors.confirmPassword}</Text>}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>ACCOUNT TYPE</Text>
            <View style={styles.roleContainer}>
              <TouchableOpacity
                style={[styles.roleOption, role === 'patient' && styles.roleOptionSelected]}
                onPress={() => setRole('patient')}
              >
                <Text style={[styles.roleText, role === 'patient' && styles.roleTextSelected]}>👤 Patient</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.roleOption, role === 'doctor' && styles.roleOptionSelected]}
                onPress={() => setRole('doctor')}
              >
                <Text style={[styles.roleText, role === 'doctor' && styles.roleTextSelected]}>🩺 Doctor</Text>
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.registerBtn, loading && { opacity: 0.6 }]}
            onPress={handleRegister} disabled={loading} activeOpacity={0.85}
          >
            <Text style={styles.registerBtnText}>{loading ? 'Creating account…' : 'Create Account'}</Text>
          </TouchableOpacity>

          <View style={styles.signInPrompt}>
            <Text style={styles.signInText}>Already have an account? </Text>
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
    eyeBtn: { padding: 10, backgroundColor: C.bg, borderRadius: Radii.sm, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
    errorText: { fontSize: 12, color: C.red, marginTop: 4 },
    roleContainer: { flexDirection: 'row', gap: Spacing.sm },
    roleOption: { flex: 1, paddingVertical: Spacing.md, paddingHorizontal: Spacing.lg, borderRadius: Radii.sm, borderWidth: 1, borderColor: C.border, backgroundColor: C.bg, alignItems: 'center' },
    roleOptionSelected: { backgroundColor: C.accentLight, borderColor: C.accent },
    roleText: { fontSize: 14, fontWeight: '500', color: C.textMuted },
    roleTextSelected: { color: C.accent },
    registerBtn: { backgroundColor: C.accent, borderRadius: Radii.sm, paddingVertical: 14, alignItems: 'center', marginTop: Spacing.sm },
    registerBtnText: { fontSize: 16, fontWeight: '600', color: '#fff' },
    signInPrompt: { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.lg },
    signInText: { fontSize: 14, color: C.textMuted },
    signInLink: { fontSize: 14, fontWeight: '600', color: C.accent },
  });
}
