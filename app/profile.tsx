import { View, Text, TextInput, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { CustomAlert as Alert } from '../utils/alert';
import { useAppTheme } from '../store/useThemeStore';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, router } from 'expo-router';
import { ArrowLeft, User, Check, Save, Cloud } from 'lucide-react-native';
import { Gradients } from '../constants/Colors';
import { LinearGradient } from 'expo-linear-gradient';
import { useProfileStore } from '../store/useProfileStore';
import { useLiveSplitStore } from '../store/useLiveSplitStore';
import { useSharedRoomStore } from '../store/useSharedRoomStore';
import { isInternetReachable } from '../utils/network';
import { isValidPhone, normalizePhone } from '../utils/phone';

export default function ProfileScreen() {
  const { theme } = useAppTheme();
  const db = useSQLiteContext();
  const params = useLocalSearchParams<{ next?: string }>();
  const { profile, loadProfile, saveCloudProfile, syncing } = useProfileStore();
  const { syncCloudGroups } = useLiveSplitStore();
  const { syncCloudRooms } = useSharedRoomStore();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saved, setSaved] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadProfile(db, true).then((p) => {
        if (p) {
          setName(p.name);
          setPhone(p.phone);
        } else {
          db.getFirstAsync<{ value: string }>(`SELECT value FROM app_settings WHERE key = 'user_name'`).then((r) => {
            if (r?.value) setName(r.value);
          });
          db.getFirstAsync<{ value: string }>(`SELECT value FROM app_settings WHERE key = 'user_phone'`).then((r) => {
            if (r?.value) setPhone(normalizePhone(r.value));
          });
        }
      });
    }, [db, loadProfile])
  );

  const handleSave = async () => {
    const cleanName = name.trim();
    const cleanPhone = normalizePhone(phone);

    if (!cleanName) {
      Alert.alert('Oops!', 'Please enter your name.');
      return;
    }
    if (!isValidPhone(cleanPhone)) {
      Alert.alert('Oops!', 'Please enter a valid 10-digit mobile number.');
      return;
    }

    const online = await isInternetReachable();
    if (!online) {
      Alert.alert(
        "You're Offline",
        'Connect to the internet to save your cloud profile and unlock Shared Rooms & Live Groups.'
      );
      return;
    }

    try {
      const savedProfile = await saveCloudProfile(db, { name: cleanName, phone: cleanPhone });
      // Sync any groups & rooms that were auto-added using this mobile number
      await Promise.all([
        syncCloudGroups(savedProfile),
        syncCloudRooms(savedProfile),
      ]);

      setSaved(true);
      setTimeout(() => {
        setSaved(false);
        if (params.next === 'create-live-group') {
          router.replace('/join-live-group' as any);
        } else if (params.next === 'create-shared-room') {
          router.replace('/join-shared-room' as any);
        }
      }, 650);
    } catch (e: any) {
      console.error(e);
      Alert.alert('Oops!', e?.message || 'Something went wrong while saving your profile.');
    }
  };

  const initials = name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?';
  const isCloudSynced = Boolean(profile?.id && isValidPhone(profile.phone));

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 48, paddingBottom: 12, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <TouchableOpacity
          onPress={() => router.back()}
          activeOpacity={0.7}
          style={{ backgroundColor: theme.surface, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}
        >
          <ArrowLeft size={18} color={theme.ink} />
        </TouchableOpacity>
        <Text style={{ fontSize: 18, fontWeight: '900', color: theme.ink, letterSpacing: -0.5, fontFamily: 'FjallaOne_400Regular', flex: 1 }}>
          My Profile
        </Text>
        {isCloudSynced && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.success + '18', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 }}>
            <Cloud size={12} color={theme.success} />
            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.success, fontFamily: 'FjallaOne_400Regular' }}>Cloud Linked</Text>
          </View>
        )}
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginBottom: 20 }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: theme.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 12, shadowColor: theme.primary, shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } }}>
            <Text style={{ fontSize: 24, fontWeight: '900', color: '#fff', fontFamily: 'FjallaOne_400Regular' }}>{initials}</Text>
          </View>
          <Text style={{ fontSize: 18, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>{name || 'Your Name'}</Text>
          {phone ? <Text style={{ fontSize: 13, fontWeight: '600', color: theme.muted, marginTop: 4, fontFamily: 'FjallaOne_400Regular' }}>+91 {phone}</Text> : null}
        </View>

        <View style={{ backgroundColor: theme.primary + '15', borderRadius: 16, padding: 12, marginBottom: 20, borderWidth: 1, borderColor: theme.primary + '30' }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: theme.primary, lineHeight: 20, fontFamily: 'FjallaOne_400Regular' }}>
            {params.next
              ? 'Save your name & mobile number to create cloud Shared Rooms and Live Split Groups. Friends who add your number will sync groups to your app automatically.'
              : 'Your profile is stored on the cloud so you can create Shared Rooms & Live Split Groups, and friends can add you directly using your mobile number — no room code needed.'}
          </Text>
        </View>

        <View style={{ marginBottom: 16 }}>
          <Text style={{ fontSize: 10, fontWeight: '800', color: theme.muted, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 8, fontFamily: 'FjallaOne_400Regular' }}>Your Name *</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.card, borderRadius: 16, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 12 }}>
            <User size={16} color={theme.muted} style={{ marginRight: 10 }} />
            <TextInput
              style={{ flex: 1, paddingVertical: 12, color: theme.ink, fontSize: 14, fontWeight: '600' }}
              placeholder="e.g. Rahul Verma"
              placeholderTextColor={theme.muted}
              value={name}
              onChangeText={setName}
            />
          </View>
        </View>

        <View style={{ marginBottom: 24 }}>
          <Text style={{ fontSize: 10, fontWeight: '800', color: theme.muted, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 8, fontFamily: 'FjallaOne_400Regular' }}>Mobile Number *</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.card, borderRadius: 16, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 12 }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: theme.muted, marginRight: 8, fontFamily: 'FjallaOne_400Regular' }}>+91</Text>
            <TextInput
              style={{ flex: 1, paddingVertical: 12, color: theme.ink, fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] }}
              placeholder="9876543210"
              placeholderTextColor={theme.muted}
              keyboardType="phone-pad"
              maxLength={10}
              value={phone}
              onChangeText={(t) => setPhone(normalizePhone(t))}
            />
          </View>
          <Text style={{ fontSize: 11, color: theme.muted, marginTop: 8, fontWeight: '500', fontFamily: 'FjallaOne_400Regular' }}>
            Used to identify you in Shared Rooms, Live Split Groups & WhatsApp reminders. No OTP required.
          </Text>
        </View>

        <TouchableOpacity onPress={handleSave} disabled={syncing} activeOpacity={0.85} style={{ borderRadius: 16, overflow: 'hidden' }}>
          <LinearGradient
            colors={saved ? [theme.success, theme.success] : theme.primaryGradient}
            start={Gradients.diagonal.start}
            end={Gradients.diagonal.end}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14, opacity: syncing ? 0.7 : 1 }}
          >
            {syncing ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : saved ? (
              <Check size={18} color="#fff" strokeWidth={3} />
            ) : (
              <Save size={18} color="#fff" />
            )}
            <Text style={{ color: '#fff', fontWeight: '900', fontSize: 15, fontFamily: 'FjallaOne_400Regular' }}>
              {syncing ? 'Saving to Cloud...' : saved ? 'Saved to Cloud!' : 'Save Cloud Profile'}
            </Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
