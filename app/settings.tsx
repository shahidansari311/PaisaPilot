import { View, Text, ScrollView, TouchableOpacity, Switch, AppState, Platform } from 'react-native';
import { CustomAlert as Alert } from '../utils/alert';
import { ThemeMode, useAppTheme, useThemeStore } from '../store/useThemeStore';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { useFocusEffect, router } from 'expo-router';
import { Moon, Trash2, FileText, FileSpreadsheet, UploadCloud, ChevronRight, AlertTriangle, Lock, Download, ShieldCheck, Zap, Bell, Layers, BatteryCharging, Play, RefreshCw } from 'lucide-react-native';
import * as Updates from 'expo-updates';
import { exportTransactionsCSV, exportTransactionsPDF } from '../utils/export';
import { exportFullBackupJSON, importFullBackupJSON } from '../utils/backup';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import { useSharedRoomStore } from '../store/useSharedRoomStore';
import { useLiveSplitStore } from '../store/useLiveSplitStore';
import { useProfileStore } from '../store/useProfileStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { useOfflineQueueStore } from '../store/useOfflineQueueStore';
import {
  hasUpiNotificationAccess,
  hasUpiOverlayPermission,
  isUpiAutoDetectAvailable,
  isUpiBatteryOptimizationIgnored,
  openUpiBatteryOptimizationSettings,
  openUpiNotificationAccessSettings,
  openUpiOverlaySettings,
  setUpiAutoDetectConfig,
  simulateUpiPayment,
  type UpiPromptMode,
} from '../services/upiAutoDetect';

export default function Settings() {
  const { setThemeMode } = useThemeStore();
  const { theme, themeMode } = useAppTheme();
  const db = useSQLiteContext();

  const [includeDebt, setIncludeDebt] = useState(false);
  const [appLock, setAppLock] = useState(false);
  const [upiEnabled, setUpiEnabled] = useState(true);
  const [upiPromptMode, setUpiPromptMode] = useState<UpiPromptMode>('popup');
  const [upiNativeAvailable] = useState(() => isUpiAutoDetectAvailable());
  const [upiNotifGranted, setUpiNotifGranted] = useState(false);
  const [upiOverlayGranted, setUpiOverlayGranted] = useState(false);
  const [upiBatteryGranted, setUpiBatteryGranted] = useState(false);

  const refreshUpiPermissions = useCallback(() => {
    if (Platform.OS !== 'android') return;
    setUpiNotifGranted(hasUpiNotificationAccess());
    setUpiOverlayGranted(hasUpiOverlayPermission());
    setUpiBatteryGranted(isUpiBatteryOptimizationIgnored());
  }, []);

  const loadSettings = async () => {
    try {
      const debtRow = await db.getFirstAsync<{ value: string }>(`SELECT value FROM app_settings WHERE key = 'include_debt_in_stats'`);
      setIncludeDebt(debtRow?.value === 'true');
      const lockRow = await db.getFirstAsync<{ value: string }>(`SELECT value FROM app_settings WHERE key = 'app_lock_enabled'`);
      setAppLock(lockRow?.value === 'true');
      if (Platform.OS === 'android') {
        const upiRow = await db.getFirstAsync<{ value: string }>(`SELECT value FROM app_settings WHERE key = 'upi_auto_detect_enabled'`);
        const enabled = upiRow?.value !== 'false';
        setUpiEnabled(enabled);
        const modeRow = await db.getFirstAsync<{ value: string }>(`SELECT value FROM app_settings WHERE key = 'upi_prompt_mode'`);
        const mode: UpiPromptMode = modeRow?.value === 'notification' ? 'notification' : 'popup';
        setUpiPromptMode(mode);
        setUpiAutoDetectConfig(enabled, mode);
      }
    } catch {}
    refreshUpiPermissions();
  };

  useFocusEffect(
    useCallback(() => {
      loadSettings();
      if (Platform.OS !== 'android') return undefined;
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') {
          refreshUpiPermissions();
        }
      });
      return () => sub.remove();
    }, [refreshUpiPermissions])
  );

  const toggleIncludeDebt = async (val: boolean) => {
    try {
      await db.runAsync(`INSERT OR REPLACE INTO app_settings (key, value) VALUES ('include_debt_in_stats', ?)`, [val ? 'true' : 'false']);
      setIncludeDebt(val);
    } catch {}
  };

  const toggleAppLock = async (val: boolean) => {
    try {
      if (val) {
        const hasHw = await LocalAuthentication.hasHardwareAsync();
        const enrolled = await LocalAuthentication.isEnrolledAsync();
        if (!hasHw || !enrolled) {
          Alert.alert('Biometrics Unavailable', 'Set up a device PIN, pattern, or fingerprint first in system settings.');
          return;
        }
        const auth = await LocalAuthentication.authenticateAsync({
          promptMessage: 'Confirm to enable PaisaPilot App Lock',
        });
        if (!auth.success) return;
      }
      await db.runAsync(`INSERT OR REPLACE INTO app_settings (key, value) VALUES ('app_lock_enabled', ?)`, [val ? 'true' : 'false']);
      setAppLock(val);
    } catch {
      Alert.alert('Error', 'Could not update App Lock setting.');
    }
  };

  const toggleUpiAutoDetect = async (val: boolean) => {
    try {
      await db.runAsync(`INSERT OR REPLACE INTO app_settings (key, value) VALUES ('upi_auto_detect_enabled', ?)`, [val ? 'true' : 'false']);
      setUpiEnabled(val);
      setUpiAutoDetectConfig(val, upiPromptMode);
      if (val && upiNativeAvailable && !hasUpiNotificationAccess()) {
        Alert.alert(
          'Notification Access Required',
          'Grant Notification Access so PaisaPilot can detect UPI payment alerts automatically.',
          [
            { text: 'Later', style: 'cancel' },
            { text: 'Open Settings', onPress: () => openUpiNotificationAccessSettings() },
          ]
        );
      }
    } catch {
      Alert.alert('Error', 'Could not update UPI Auto-Detect setting.');
    }
  };

  const changeUpiPromptMode = async (mode: UpiPromptMode) => {
    try {
      await db.runAsync(`INSERT OR REPLACE INTO app_settings (key, value) VALUES ('upi_prompt_mode', ?)`, [mode]);
      setUpiPromptMode(mode);
      setUpiAutoDetectConfig(upiEnabled, mode);
    } catch {}
  };

  const handleOpenUpiPermission = (opener: () => void) => {
    if (!upiNativeAvailable) {
      Alert.alert('Not Supported Here', 'UPI Auto-Detect permissions are only available in the installed Android app.');
      return;
    }
    opener();
  };

  const handleTestUpiPopup = () => {
    if (!upiNativeAvailable) {
      Alert.alert('Not Supported Here', 'UPI payment popups can only be tested in the installed Android app.');
      return;
    }
    simulateUpiPayment(250, 'Zomato');
  };

  const handleExport = async (format: 'csv' | 'json' | 'pdf') => {
    try {
      if (format === 'csv') await exportTransactionsCSV(db);
      if (format === 'pdf') await exportTransactionsPDF(db);
      if (format === 'json') await exportFullBackupJSON(db);
    } catch (error: any) {
      Alert.alert('Export Failed', error?.message || 'Something went wrong while exporting your data.');
    }
  };

  const handleRestoreJSON = async () => {
    try {
      const res = await importFullBackupJSON(db);
      if (!res) return;
      await Promise.all([
        useSharedRoomStore.getState().loadRooms(),
        useLiveSplitStore.getState().loadGroups(),
        useSettingsStore.getState().loadSettings(db),
      ]);
      loadSettings();
      Alert.alert('Backup Restored ✅', `Restored ${res.restoredRows} records successfully.`);
    } catch (error: any) {
      Alert.alert('Restore Failed', error?.message || 'Could not restore backup file.');
    }
  };

  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const handleCheckOtaUpdate = async () => {
    if (__DEV__ || !Updates.isEnabled) {
      Alert.alert(
        'App Updates',
        'You are running the latest version available for this build.'
      );
      return;
    }
    setCheckingUpdate(true);
    try {
      const check = await Updates.checkForUpdateAsync();
      if (!check.isAvailable) {
        Alert.alert('Up to Date ✅', `PaisaPilot v1.1.0 (${Updates.channel || 'production'}) is already on the latest release.`);
        return;
      }
      await Updates.fetchUpdateAsync();
      Alert.alert(
        'Update Ready',
        'A new update has been downloaded. Restart PaisaPilot to apply it now?',
        [
          { text: 'Later', style: 'cancel' },
          { text: 'Restart Now', onPress: () => Updates.reloadAsync().catch(() => {}) },
        ]
      );
    } catch (error: any) {
      Alert.alert('Update Check Failed', error?.message || 'Could not reach Expo Updates server.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleDeleteAll = () => {
    Alert.alert(
      'Delete Everything?',
      'This will erase all your transactions, budgets, and debts forever. Are you absolutely sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Everything',
          style: 'destructive',
          onPress: async () => {
            try {
              const tables = [
                'transactions', 'budgets', 'borrow_records', 'lend_records', 'goals',
                'subscriptions', 'reminders',
                'split_groups', 'split_participants', 'split_expenses', 'split_shares',
                'roommate_ledgers', 'roommate_entries', 'app_settings'
              ];
              await db.withTransactionAsync(async () => {
                for (const table of tables) {
                  await db.runAsync(`DELETE FROM ${table}`);
                }
                await db.runAsync(`DELETE FROM accounts WHERE id != 'default-wallet'`);
                await db.runAsync(`UPDATE accounts SET balance = 0 WHERE id = 'default-wallet'`);
                await db.runAsync(`INSERT OR IGNORE INTO app_settings (key, value) VALUES ('include_debt_in_stats', 'false')`);
                await db.runAsync(`INSERT OR IGNORE INTO app_settings (key, value) VALUES ('month_start_day', '1')`);
                await db.runAsync(`INSERT OR IGNORE INTO app_settings (key, value) VALUES ('currency_code', 'INR')`);
                await db.runAsync(`INSERT OR IGNORE INTO app_settings (key, value) VALUES ('app_lock_enabled', 'false')`);
                await db.runAsync(`INSERT OR IGNORE INTO app_settings (key, value) VALUES ('upi_auto_detect_enabled', 'true')`);
                await db.runAsync(`INSERT OR IGNORE INTO app_settings (key, value) VALUES ('upi_prompt_mode', 'popup')`);
              });
              await AsyncStorage.multiRemove([
                'shared_rooms',
                'shared_room_cache',
                'live_split_groups',
                'live_split_cache',
                'offline_mutation_queue',
              ]);
              useSharedRoomStore.getState().reset();
              useLiveSplitStore.getState().reset();
              useProfileStore.getState().reset();
              useSettingsStore.getState().reset();
              await useOfflineQueueStore.getState().clear();
              setIncludeDebt(false);
              setAppLock(false);
              setUpiEnabled(true);
              setUpiPromptMode('popup');
              setUpiAutoDetectConfig(true, 'popup');
              Alert.alert('Done', 'All data has been deleted. Fresh start!');
            } catch (e) {
              console.error(e);
              Alert.alert('Oops!', 'We could not delete your data. Please try again.');
            }
          }
        }
      ]
    );
  };

  const SectionLabel = ({ title }: { title: string }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12, marginTop: 8 }}>
      <Text style={{ fontSize: 11, fontWeight: '800', color: theme.muted, textTransform: 'uppercase', letterSpacing: 1 , fontFamily: 'FjallaOne_400Regular'}}>{title}</Text>
    </View>
  );

  const SettingRow = ({ icon, label, onPress, right, isDanger = false, noBorder = false }: { icon: React.ReactNode; label: string; onPress?: () => void; right?: React.ReactNode; isDanger?: boolean; noBorder?: boolean }) => (
    <TouchableOpacity onPress={onPress} activeOpacity={onPress ? 0.7 : 1}
      style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, gap: 12, borderBottomWidth: noBorder ? 0 : 1, borderBottomColor: theme.border }}>
      <View style={{ width: 32, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: isDanger ? theme.danger + '15' : theme.surface }}>
        {icon}
      </View>
      <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: isDanger ? theme.danger : theme.ink , fontFamily: 'Inter_600SemiBold'}}>{label}</Text>
      {right !== undefined ? right : <ChevronRight size={16} color={theme.muted} />}
    </TouchableOpacity>
  );

  const themeOptions: { key: ThemeMode; label: string }[] = [
    { key: 'system', label: 'System' },
    { key: 'light', label: 'Light' },
    { key: 'dark', label: 'Dark' },
    { key: 'amoled', label: 'AMOLED' },
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.background }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 60 }}>

      <View style={{ paddingHorizontal: 16, paddingTop: 48, paddingBottom: 12 }}>
        <Text style={{ fontSize: 20, fontWeight: '700', color: theme.ink, letterSpacing: -0.5 , fontFamily: 'FjallaOne_400Regular'}}>Settings</Text>
        <Text style={{ fontSize: 11, fontWeight: '600', color: theme.muted, marginTop: 4 , fontFamily: 'Inter_400Regular'}}>Customize your experience</Text>
      </View>

      <View style={{ paddingHorizontal: 16 }}>

        <SectionLabel title="Appearance" />
        <View style={{ backgroundColor: theme.card, borderRadius: 16, borderWidth: 1, borderColor: theme.border, padding: 14, marginBottom: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <Moon size={16} color={theme.primary} />
            <Text style={{ fontSize: 14, fontWeight: '700', color: theme.ink, fontFamily: 'Inter_600SemiBold' }}>Theme Mode</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {themeOptions.map((opt) => {
              const active = themeMode === opt.key;
              return (
                <TouchableOpacity key={opt.key} onPress={() => setThemeMode(opt.key)}
                  style={{ flex: 1, paddingVertical: 8, borderRadius: 12, alignItems: 'center', borderWidth: 1, backgroundColor: active ? theme.primary : theme.surface, borderColor: active ? theme.primary : theme.border }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#fff' : theme.ink, fontFamily: 'Inter_600SemiBold' }}>{opt.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <SectionLabel title="Preferences & Security" />
        <View style={{ backgroundColor: theme.card, borderRadius: 16, borderWidth: 1, borderColor: theme.border, overflow: 'hidden', marginBottom: 20 }}>
          <SettingRow
            icon={<FileSpreadsheet size={16} color={theme.primary} />}
            label="Include Debt in Monthly Stats"
            right={<Switch value={includeDebt} onValueChange={toggleIncludeDebt} trackColor={{ false: theme.border, true: theme.primary }} thumbColor="#fff" style={{ transform: [{ scale: 0.8 }] }} />}
          />
          <SettingRow
            icon={<Lock size={16} color={theme.primary} />}
            label="Biometric / PIN App Lock"
            right={<Switch value={appLock} onValueChange={toggleAppLock} trackColor={{ false: theme.border, true: theme.primary }} thumbColor="#fff" style={{ transform: [{ scale: 0.8 }] }} />}
            noBorder
          />
        </View>

        {Platform.OS === 'android' && (
          <>
            <SectionLabel title="UPI Auto-Detect" />
            <View style={{ backgroundColor: theme.card, borderRadius: 16, borderWidth: 1, borderColor: theme.border, overflow: 'hidden', marginBottom: 20 }}>
              <SettingRow
                icon={<Zap size={16} color={theme.primary} />}
                label="Enable UPI Payment Popup"
                right={<Switch value={upiEnabled} onValueChange={toggleUpiAutoDetect} trackColor={{ false: theme.border, true: theme.primary }} thumbColor="#fff" style={{ transform: [{ scale: 0.8 }] }} />}
              />
              <View style={{ paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: theme.border }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.muted, marginBottom: 8, fontFamily: 'Inter_600SemiBold' }}>Prompt Mode</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {([
                    { key: 'popup', label: 'Screen Popup' },
                    { key: 'notification', label: 'Notification Only' },
                  ] as { key: UpiPromptMode; label: string }[]).map((opt) => {
                    const active = upiPromptMode === opt.key;
                    return (
                      <TouchableOpacity
                        key={opt.key}
                        onPress={() => changeUpiPromptMode(opt.key)}
                        style={{
                          flex: 1,
                          paddingVertical: 8,
                          borderRadius: 12,
                          alignItems: 'center',
                          borderWidth: 1,
                          backgroundColor: active ? theme.primary : theme.surface,
                          borderColor: active ? theme.primary : theme.border,
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#fff' : theme.ink, fontFamily: 'Inter_600SemiBold' }}>{opt.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
              <SettingRow
                icon={<Bell size={16} color={upiNotifGranted ? theme.success : theme.primary} />}
                label="Notification Access"
                onPress={() => handleOpenUpiPermission(openUpiNotificationAccessSettings)}
                right={
                  <Text style={{ fontSize: 12, fontWeight: '700', color: upiNotifGranted ? theme.success : theme.primary, fontFamily: 'Inter_600SemiBold' }}>
                    {upiNotifGranted ? 'Granted' : upiNativeAvailable ? 'Grant' : 'Unavailable'}
                  </Text>
                }
              />
              <SettingRow
                icon={<Layers size={16} color={upiOverlayGranted ? theme.success : theme.primary} />}
                label="Display Over Other Apps"
                onPress={() => handleOpenUpiPermission(openUpiOverlaySettings)}
                right={
                  <Text style={{ fontSize: 12, fontWeight: '700', color: upiOverlayGranted ? theme.success : theme.muted, fontFamily: 'Inter_600SemiBold' }}>
                    {upiOverlayGranted ? 'Granted' : 'Optional'}
                  </Text>
                }
              />
              <SettingRow
                icon={<BatteryCharging size={16} color={upiBatteryGranted ? theme.success : theme.primary} />}
                label="Unrestricted Battery"
                onPress={() => handleOpenUpiPermission(openUpiBatteryOptimizationSettings)}
                right={
                  <Text style={{ fontSize: 12, fontWeight: '700', color: upiBatteryGranted ? theme.success : theme.muted, fontFamily: 'Inter_600SemiBold' }}>
                    {upiBatteryGranted ? 'Granted' : 'Recommended'}
                  </Text>
                }
              />
              <SettingRow
                icon={<Play size={16} color={theme.primary} />}
                label="Test Quick Popup (₹250 Zomato)"
                onPress={handleTestUpiPopup}
                noBorder
              />
            </View>
          </>
        )}

        <SectionLabel title="Data, Backup & Export" />
        <View style={{ backgroundColor: theme.card, borderRadius: 16, borderWidth: 1, borderColor: theme.border, overflow: 'hidden', marginBottom: 20 }}>
          <SettingRow icon={<UploadCloud size={16} color={theme.primary} />} label="Import CSV Statement" onPress={() => router.push('/csv-import')} />
          <SettingRow icon={<FileSpreadsheet size={16} color={theme.success} />} label="Export as Excel / CSV" onPress={() => handleExport('csv')} />
          <SettingRow icon={<FileText size={16} color={theme.primary} />} label="Export PDF Statement" onPress={() => handleExport('pdf')} />
          <SettingRow icon={<Download size={16} color={theme.primary} />} label="Export Full JSON Backup" onPress={() => handleExport('json')} />
          <SettingRow icon={<ShieldCheck size={16} color={theme.success} />} label="Restore from JSON Backup" onPress={handleRestoreJSON} noBorder />
        </View>

        <SectionLabel title="App Updates" />
        <View style={{ backgroundColor: theme.card, borderRadius: 16, borderWidth: 1, borderColor: theme.border, overflow: 'hidden', marginBottom: 20 }}>
          <SettingRow
            icon={<RefreshCw size={16} color={theme.primary} />}
            label={checkingUpdate ? 'Checking for Updates...' : 'Check for App Updates'}
            onPress={checkingUpdate ? undefined : handleCheckOtaUpdate}
            right={
              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.muted, fontFamily: 'Inter_600SemiBold' }}>
                {Updates.isEnabled ? Updates.channel || 'production' : 'Latest'}
              </Text>
            }
            noBorder
          />
        </View>

        <SectionLabel title="Danger Zone" />
        <View style={{ backgroundColor: theme.card, borderRadius: 16, borderWidth: 1.5, borderColor: theme.danger + '40', overflow: 'hidden', marginBottom: 24 }}>
          <SettingRow
            icon={<Trash2 size={16} color={theme.danger} />}
            label="Delete All Data"
            onPress={handleDeleteAll}
            isDanger
            noBorder
            right={<AlertTriangle size={16} color={theme.danger} />}
          />
        </View>

        <Text style={{ fontSize: 13, fontWeight: '600', color: theme.muted, textAlign: 'center', marginBottom: 8 , fontFamily: 'FjallaOne_400Regular'}}>
          PaisaPilot v1.1.0
        </Text>
        <Text style={{ fontSize: 12, color: theme.muted, textAlign: 'center' , fontFamily: 'Inter_400Regular'}}>Built for students 💜</Text>
      </View>
    </ScrollView>
  );
}
