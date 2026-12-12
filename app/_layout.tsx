import { useCallback, useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { initializeDatabase } from '../database/schema';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useAppTheme } from '../store/useThemeStore';
import CustomAlert from '../components/CustomAlert';
import { useFonts as useFjallaFonts, FjallaOne_400Regular } from '@expo-google-fonts/fjalla-one';
import { useFonts as useInterFonts, Inter_400Regular, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import * as SplashScreen from 'expo-splash-screen';
import * as LocalAuthentication from 'expo-local-authentication';
import { View, Text, TouchableOpacity, AppState } from 'react-native';
import { Lock } from 'lucide-react-native';
import { setupDailyReminder } from '../utils/notifications';
import { drainPendingUpiTransactions } from '../utils/upiSync';
import { setUpiAutoDetectConfig, type UpiPromptMode } from '../services/upiAutoDetect';

// Keep native splash screen visible while fonts load
SplashScreen.preventAutoHideAsync().catch(() => {});

function AppLockGate({ children }: { children: React.ReactNode }) {
  const db = useSQLiteContext();
  const { theme } = useAppTheme();
  const [checked, setChecked] = useState(false);
  const [locked, setLocked] = useState(false);

  const promptUnlock = useCallback(async () => {
    try {
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock PaisaPilot',
      });
      if (res.success) setLocked(false);
    } catch {}
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const row = await db.getFirstAsync<{ value: string }>(
          "SELECT value FROM app_settings WHERE key = 'app_lock_enabled'"
        );
        if (row?.value === 'true') {
          setLocked(true);
          setChecked(true);
          promptUnlock();
          return;
        }
      } catch {}
      setChecked(true);
    })();
  }, [db, promptUnlock]);

  if (!checked) return <View style={{ flex: 1, backgroundColor: theme.background }} />;

  if (locked) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: theme.primary + '20', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
          <Lock size={32} color={theme.primary} />
        </View>
        <Text style={{ fontSize: 22, fontWeight: '900', color: theme.ink, marginBottom: 8, fontFamily: 'FjallaOne_400Regular' }}>PaisaPilot Locked</Text>
        <Text style={{ fontSize: 13, color: theme.muted, textAlign: 'center', marginBottom: 24, fontFamily: 'Inter_400Regular' }}>
          Authenticate with fingerprint, face, or device PIN to continue.
        </Text>
        <TouchableOpacity onPress={promptUnlock} style={{ backgroundColor: theme.primary, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 14 }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14, fontFamily: 'Inter_700Bold' }}>Unlock</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return <>{children}</>;
}

function UpiSyncEffect() {
  const db = useSQLiteContext();

  useEffect(() => {
    let active = true;

    const syncConfigAndDrain = async () => {
      try {
        const enabledRow = await db.getFirstAsync<{ value: string }>(
          "SELECT value FROM app_settings WHERE key = 'upi_auto_detect_enabled'"
        );
        const modeRow = await db.getFirstAsync<{ value: string }>(
          "SELECT value FROM app_settings WHERE key = 'upi_prompt_mode'"
        );
        const enabled = enabledRow?.value === 'true';
        const mode: UpiPromptMode = modeRow?.value === 'notification' ? 'notification' : 'popup';
        setUpiAutoDetectConfig(enabled, mode);
        await drainPendingUpiTransactions(db);
      } catch {}
    };

    syncConfigAndDrain();

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (active && nextState === 'active') {
        drainPendingUpiTransactions(db).catch(() => {});
      }
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, [db]);

  return null;
}

export default function RootLayout() {
  const { isDark } = useAppTheme();

  const [fjallaLoaded] = useFjallaFonts({
    FjallaOne_400Regular,
  });

  const [interLoaded] = useInterFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  const isReady = fjallaLoaded && interLoaded;

  useEffect(() => {
    if (isReady) {
      SplashScreen.hideAsync().catch(() => {});
      setupDailyReminder();
    }
  }, [isReady]);

  if (!isReady) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SQLiteProvider databaseName="paisapilot.db" onInit={initializeDatabase}>
        <UpiSyncEffect />
        <AppLockGate>
          <View style={{ flex: 1 }}>
            <Stack screenOptions={{ headerShown: false, animation: 'ios_from_right' }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'fade' }} />
            </Stack>
            <CustomAlert />
            <StatusBar style={isDark ? 'light' : 'dark'} />
          </View>
        </AppLockGate>
      </SQLiteProvider>
    </GestureHandlerRootView>
  );
}
