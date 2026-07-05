// app/(auth)/device-setup.jsx
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text, TextInput, TouchableOpacity,
    View
} from 'react-native';
import { ScreenEnter } from '../../components/screen-enter';
import { Radii, Spacing } from '../../constants/theme';
import { useColors } from '../../hooks/useColors';
import { useAuth } from '../../services/AuthContext';
import { linkDevice } from '../../services/db';

const STEPS = {
  INSTRUCTIONS: 1,
  SCAN: 2,
  WIFI: 3,
  CONNECTING: 4,
  SUCCESS: 5,
};

export default function DeviceSetupScreen() {
  const { user } = useAuth();
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const [currentStep, setCurrentStep] = useState(STEPS.INSTRUCTIONS);
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [wifiName, setWifiName] = useState('');
  const [wifiPassword, setWifiPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const mockDevices = [
    { id: 'device_4821', name: 'EasyPills-4821', signal: -45 },
  ];

  function validateWifiForm() {
    const newErrors = {};
    if (!wifiName.trim()) newErrors.wifiName = 'Network name is required';
    if (!wifiPassword.trim()) newErrors.wifiPassword = 'Password is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleConnect() {
    if (!validateWifiForm()) return;
    setCurrentStep(STEPS.CONNECTING);
    setLoading(true);
    setTimeout(async () => {
      try {
        await linkDevice(user.id, selectedDevice.id);
        setCurrentStep(STEPS.SUCCESS);
      } catch (error) {
        setErrors({ connection: 'Failed to connect device. Please try again.' });
        setCurrentStep(STEPS.WIFI);
      } finally {
        setLoading(false);
      }
    }, 2000);
  }

  function handleContinueToApp() {
    router.replace('/(patient-tabs)');
  }

  function renderStep() {
    switch (currentStep) {
      case STEPS.INSTRUCTIONS:
        return (
          <View style={styles.stepContainer}>
            <View style={styles.stepIndicator}>
              <View style={[styles.stepDot, styles.stepDotActive]} />
              <View style={styles.stepLine} />
              <View style={styles.stepDot} />
              <View style={styles.stepLine} />
              <View style={styles.stepDot} />
            </View>

            <Text style={styles.stepTitle}>Step 1: Prepare Your Device</Text>
            <Text style={styles.stepSub}>Get your EasyPills device ready</Text>

            <View style={styles.instructionBox}>
              <View style={styles.instructionItem}>
                <Text style={styles.instructionNumber}>1</Text>
                <Text style={styles.instructionText}>Turn on your EasyPills device</Text>
              </View>
              <View style={styles.instructionItem}>
                <Text style={styles.instructionNumber}>2</Text>
                <Text style={styles.instructionText}>Wait for "BT" to appear on the display</Text>
              </View>
              <View style={styles.instructionItem}>
                <Text style={styles.instructionNumber}>3</Text>
                <Text style={styles.instructionText}>Make sure you're within 10 feet of the device</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.continueBtn}
              onPress={() => setCurrentStep(STEPS.SCAN)}
              activeOpacity={0.85}
            >
              <Text style={styles.continueBtnText}>I'm Ready - Scan for Device</Text>
            </TouchableOpacity>
          </View>
        );

      case STEPS.SCAN:
        return (
          <View style={styles.stepContainer}>
            <View style={styles.stepIndicator}>
              <View style={[styles.stepDot, styles.stepDotActive]} />
              <View style={styles.stepLine} />
              <View style={[styles.stepDot, styles.stepDotActive]} />
              <View style={styles.stepLine} />
              <View style={styles.stepDot} />
            </View>

            <Text style={styles.stepTitle}>Step 2: Select Your Device</Text>
            <Text style={styles.stepSub}>Choose your EasyPills device from the list</Text>

            <View style={styles.deviceList}>
              {mockDevices.map((device) => (
                <TouchableOpacity
                  key={device.id}
                  style={[styles.deviceItem, selectedDevice?.id === device.id && styles.deviceItemSelected]}
                  onPress={() => setSelectedDevice(device)}
                  activeOpacity={0.85}
                >
                  <View style={styles.deviceInfo}>
                    <Text style={styles.deviceName}>{device.name}</Text>
                    <Text style={styles.deviceSignal}>Signal: {device.signal} dBm</Text>
                  </View>
                  <View style={styles.deviceRadio}>
                    <View style={[styles.radioInner, selectedDevice?.id === device.id && styles.radioInnerSelected]} />
                  </View>
                </TouchableOpacity>
              ))}
            </View>

            {errors.device && <Text style={styles.errorText}>{errors.device}</Text>}

            <TouchableOpacity
              style={[styles.continueBtn, !selectedDevice && { opacity: 0.5 }]}
              onPress={() => setCurrentStep(STEPS.WIFI)}
              disabled={!selectedDevice}
              activeOpacity={0.85}
            >
              <Text style={styles.continueBtnText}>Continue</Text>
            </TouchableOpacity>
          </View>
        );

      case STEPS.WIFI:
        return (
          <View style={styles.stepContainer}>
            <View style={styles.stepIndicator}>
              <View style={[styles.stepDot, styles.stepDotActive]} />
              <View style={styles.stepLine} />
              <View style={[styles.stepDot, styles.stepDotActive]} />
              <View style={styles.stepLine} />
              <View style={[styles.stepDot, styles.stepDotActive]} />
            </View>

            <Text style={styles.stepTitle}>Step 3: Connect to Wi-Fi</Text>
            <Text style={styles.stepSub}>Configure your device's internet connection</Text>

            <View style={styles.wifiNote}>
              <Text style={styles.wifiNoteText}>⚠️ Must be a 2.4GHz network</Text>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>NETWORK NAME (SSID)</Text>
              <TextInput
                style={[styles.input, errors.wifiName && styles.inputError]}
                value={wifiName} onChangeText={setWifiName}
                placeholder="Your WiFi network name" placeholderTextColor={Colors.textSubtle}
                autoCapitalize="none"
              />
              {errors.wifiName && <Text style={styles.errorText}>{errors.wifiName}</Text>}
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>WIFI PASSWORD</Text>
              <TextInput
                style={[styles.input, errors.wifiPassword && styles.inputError]}
                value={wifiPassword} onChangeText={setWifiPassword}
                placeholder="Your WiFi password" placeholderTextColor={Colors.textSubtle}
                secureTextEntry
              />
              {errors.wifiPassword && <Text style={styles.errorText}>{errors.wifiPassword}</Text>}
            </View>

            {errors.connection && <Text style={styles.errorText}>{errors.connection}</Text>}

            <TouchableOpacity
              style={[styles.continueBtn, loading && { opacity: 0.6 }]}
              onPress={handleConnect} disabled={loading} activeOpacity={0.85}
            >
              <Text style={styles.continueBtnText}>{loading ? 'Connecting...' : 'Connect Device'}</Text>
            </TouchableOpacity>
          </View>
        );

      case STEPS.CONNECTING:
        return (
          <View style={styles.stepContainer}>
            <View style={styles.stepIndicator}>
              <View style={[styles.stepDot, styles.stepDotActive]} />
              <View style={styles.stepLine} />
              <View style={[styles.stepDot, styles.stepDotActive]} />
              <View style={styles.stepLine} />
              <View style={[styles.stepDot, styles.stepDotActive]} />
            </View>

            <Text style={styles.stepTitle}>Connecting...</Text>
            <Text style={styles.stepSub}>Setting up your device</Text>

            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={Colors.accent} />
              <Text style={styles.loadingText}>Connecting to WiFi and configuring device...</Text>
            </View>
          </View>
        );

      case STEPS.SUCCESS:
        return (
          <View style={styles.stepContainer}>
            <View style={styles.successIcon}>
              <Text style={{ fontSize: 48 }}>✅</Text>
            </View>

            <Text style={styles.stepTitle}>Device Connected!</Text>
            <Text style={styles.stepSub}>Your EasyPills device is ready</Text>

            <View style={styles.successMessage}>
              <Text style={styles.successText}>
                Your device is now connected and will display the current time.
                You can now manage medications and schedules from your app.
              </Text>
            </View>

            <TouchableOpacity
              style={styles.continueBtn}
              onPress={handleContinueToApp}
              activeOpacity={0.85}
            >
              <Text style={styles.continueBtnText}>Start Using EasyPills</Text>
            </TouchableOpacity>
          </View>
        );

      default:
        return null;
    }
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <ScreenEnter>
      <View style={styles.brand}>
        <View style={styles.pillIcon}><MaterialCommunityIcons name="pill" size={32} color={Colors.accent} /></View>
        <Text style={styles.brandName}>Easy<Text style={styles.brandItalic}>Pills</Text></Text>
        <Text style={styles.brandSub}>Device Setup</Text>
      </View>

      <View style={styles.card}>
        {renderStep()}
      </View>
      </ScreenEnter>
    </ScrollView>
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

    stepContainer: { alignItems: 'center' },
    stepIndicator: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.xxl },
    stepDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: C.border },
    stepDotActive: { backgroundColor: C.accent },
    stepLine: { width: 24, height: 2, backgroundColor: C.border, marginHorizontal: 4 },

    stepTitle: { fontSize: 24, fontWeight: '300', color: C.text, marginBottom: 4, textAlign: 'center' },
    stepSub: { fontSize: 13, color: C.textMuted, marginBottom: Spacing.xl, textAlign: 'center' },

    instructionBox: { backgroundColor: C.bgAlt, borderRadius: Radii.md, padding: Spacing.lg, width: '100%', marginBottom: Spacing.xl },
    instructionItem: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.md },
    instructionNumber: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.accent, color: '#fff', textAlign: 'center', lineHeight: 24, fontSize: 12, fontWeight: '600', marginRight: Spacing.md },
    instructionText: { flex: 1, fontSize: 14, color: C.text },

    deviceList: { width: '100%', marginBottom: Spacing.lg },
    deviceItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.bgAlt, borderRadius: Radii.md, padding: Spacing.lg, marginBottom: Spacing.sm, borderWidth: 1, borderColor: C.border },
    deviceItemSelected: { borderColor: C.accent, backgroundColor: C.accentLight },
    deviceInfo: { flex: 1 },
    deviceName: { fontSize: 16, fontWeight: '500', color: C.text, marginBottom: 2 },
    deviceSignal: { fontSize: 12, color: C.textMuted },
    deviceRadio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: C.border, alignItems: 'center', justifyContent: 'center' },
    radioInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.border },
    radioInnerSelected: { backgroundColor: C.accent },

    wifiNote: { backgroundColor: C.amberBg, borderRadius: Radii.sm, padding: Spacing.md, marginBottom: Spacing.lg, width: '100%' },
    wifiNoteText: { fontSize: 12, fontWeight: '500', color: C.amber, textAlign: 'center' },
    field: { marginBottom: Spacing.lg, width: '100%' },
    label: { fontSize: 11, fontWeight: '500', color: C.textMuted, marginBottom: 6, letterSpacing: 0.4 },
    input: { backgroundColor: C.bgAlt, borderRadius: Radii.sm, borderWidth: 1, borderColor: C.border, paddingHorizontal: Spacing.md, paddingVertical: 13, fontSize: 15, color: C.text },
    inputError: { borderColor: C.red },
    errorText: { fontSize: 12, color: C.red, marginTop: 4, textAlign: 'center' },

    loadingContainer: { alignItems: 'center', paddingVertical: Spacing.xxl },
    loadingText: { fontSize: 14, color: C.textMuted, marginTop: Spacing.md, textAlign: 'center' },

    successIcon: { marginBottom: Spacing.lg },
    successMessage: { backgroundColor: C.greenBg, borderRadius: Radii.md, padding: Spacing.lg, width: '100%', marginBottom: Spacing.xl },
    successText: { fontSize: 14, color: C.green, textAlign: 'center', lineHeight: 20 },

    continueBtn: { backgroundColor: C.accent, borderRadius: Radii.sm, paddingVertical: 14, alignItems: 'center', width: '100%' },
    continueBtnText: { fontSize: 16, fontWeight: '600', color: '#fff' },
  });
}
