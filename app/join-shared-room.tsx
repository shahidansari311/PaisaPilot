import { View, Text, TouchableOpacity, TextInput, ScrollView, ActivityIndicator, Share, KeyboardAvoidingView, Platform } from 'react-native';
import { CustomAlert as Alert } from '../utils/alert';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useAppTheme } from '../store/useThemeStore';
import { useSharedRoomStore } from '../store/useSharedRoomStore';
import { useProfileStore } from '../store/useProfileStore';
import { useCallback, useEffect, useState } from 'react';
import { Shuffle, Cloud, Sparkles, ArrowLeft, Plus, LogIn, Share2 as ShareIcon, UserCheck } from 'lucide-react-native';
import { supabase } from '../config/supabaseConfig';
import { Gradients } from '../constants/Colors';
import { LinearGradient } from 'expo-linear-gradient';
import { formatPhoneDisplay } from '../utils/phone';

function generateCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export default function JoinSharedRoom() {
  const { theme } = useAppTheme();
  const db = useSQLiteContext();
  const { addRoom } = useSharedRoomStore();
  const { profile, loadProfile, hasRequiredProfile } = useProfileStore();
  const params = useLocalSearchParams<{ code?: string }>();

  const [mode, setMode] = useState<'choose' | 'create' | 'join'>(params.code ? 'join' : 'choose');
  const [displayName, setDisplayName] = useState('');
  const [roomName, setRoomName] = useState('');
  const [roomCode, setRoomCode] = useState((params.code || '').toUpperCase().slice(0, 8));
  const [loading, setLoading] = useState(false);
  const [createdCode, setCreatedCode] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      loadProfile(db, false).then((p) => {
        if (p?.name) setDisplayName(p.name);
      });
    }, [db, loadProfile])
  );

  useEffect(() => {
    if (params.code) {
      setMode('join');
      setRoomCode(params.code.toUpperCase().slice(0, 8));
    }
  }, [params.code]);

  const profileReady = hasRequiredProfile();

  const handleCreate = async () => {
    if (!profileReady || !profile) {
      Alert.alert(
        'Save Your Profile First',
        'Please save your name and mobile number on the cloud before creating a Shared Room.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Set Profile', onPress: () => router.replace({ pathname: '/profile', params: { next: 'create-shared-room' } } as any) },
        ]
      );
      return;
    }

    if (!roomName.trim()) {
      Alert.alert('Oops', 'Give your shared room a name');
      return;
    }

    const code = roomCode.trim().toUpperCase() || generateCode();

    setLoading(true);
    try {
      const { data: existingRoom } = await supabase
        .from('shared_rooms')
        .select('code')
        .eq('code', code)
        .maybeSingle();

      if (existingRoom) {
        Alert.alert('Code Taken', `The code "${code}" is already in use. Try a different one or generate a random code.`);
        setLoading(false);
        return;
      }

      const memberId = `member_${Date.now()}`;
      const now = new Date().toISOString();

      const { error: roomError } = await supabase
        .from('shared_rooms')
        .insert({
          code: code,
          room_name: roomName.trim(),
          created_by: profile.name,
          created_by_profile_id: profile.id,
          created_at: now,
        });

      if (roomError) throw roomError;

      // Creator is automatically added & linked via user_profile_id + phone
      const { error: memberError } = await supabase
        .from('room_members')
        .insert({
          id: memberId,
          room_code: code,
          name: profile.name,
          phone: profile.phone,
          user_profile_id: profile.id,
          added_by_profile_id: profile.id,
          joined_at: now,
        });

      if (memberError) throw memberError;

      await addRoom({
        roomCode: code,
        myMemberId: memberId,
        myName: profile.name,
        roomName: roomName.trim(),
        joinedAt: now,
        cloudLinked: true,
      });

      setCreatedCode(code);
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to create room. Check your internet connection.');
    }
    setLoading(false);
  };

  const handleJoin = async () => {
    const effectiveName = (profile?.name || displayName).trim();
    if (!effectiveName) { Alert.alert('Oops', 'Enter your display name'); return; }
    if (!roomCode.trim()) { Alert.alert('Oops', 'Enter the room code'); return; }

    const code = roomCode.trim().toUpperCase();

    setLoading(true);
    try {
      const { data: roomData, error: findError } = await supabase
        .from('shared_rooms')
        .select('*')
        .eq('code', code)
        .single();

      if (findError || !roomData) {
        Alert.alert('Not Found', `No room found with code "${code}". Double-check the code.`);
        setLoading(false);
        return;
      }

      const now = new Date().toISOString();
      let memberId = '';

      if (profile?.id) {
        const { data: existingMem } = await supabase
          .from('room_members')
          .select('id, left_at')
          .eq('room_code', code)
          .or(`user_profile_id.eq.${profile.id},phone.eq.${profile.phone}`)
          .maybeSingle();

        if (existingMem) {
          memberId = existingMem.id;
          if (existingMem.left_at) {
            await supabase
              .from('room_members')
              .update({ left_at: null, user_profile_id: profile.id, phone: profile.phone, name: effectiveName })
              .eq('id', existingMem.id);
          }
        }
      }

      if (!memberId) {
        memberId = `member_${Date.now()}`;
        const { error: joinError } = await supabase
          .from('room_members')
          .insert({
            id: memberId,
            room_code: code,
            name: effectiveName,
            phone: profile?.phone || null,
            user_profile_id: profile?.id || null,
            added_by_profile_id: profile?.id || null,
            joined_at: now,
          });
        if (joinError) throw joinError;
      }

      await addRoom({
        roomCode: code,
        myMemberId: memberId,
        myName: effectiveName,
        roomName: roomData.room_name || 'Shared Room',
        joinedAt: now,
        cloudLinked: Boolean(profile?.id),
      });

      router.replace({ pathname: '/shared-room', params: { code } } as any);
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to join room. Check your internet connection.');
    }
    setLoading(false);
  };

  const shareCode = async () => {
    if (!createdCode) return;
    try {
      await Share.share({
        message: `🏠 Join my shared expense room on PaisaPilot!\n\nRoom: ${roomName}\nCode: ${createdCode}\nDirect link: paisapilot://join-shared-room?code=${createdCode}\n\nDownload PaisaPilot and enter this code to start tracking our shared expenses!`,
      });
    } catch {}
  };

  const goToRoom = () => {
    if (createdCode) {
      router.replace({ pathname: '/shared-room', params: { code: createdCode } } as any);
    }
  };

  if (createdCode) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 56, paddingBottom: 16, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border }}>
          <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7} style={{ marginRight: 12, padding: 4 }}>
            <ArrowLeft size={22} color={theme.ink} />
          </TouchableOpacity>
          <Text style={{ fontSize: 20, fontWeight: '700', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>Room Created!</Text>
        </View>
        <ScrollView contentContainerStyle={{ padding: 24, alignItems: 'center', paddingTop: 48 }}>
          <View style={{ backgroundColor: theme.primary + '15', width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 24 }}>
            <Sparkles size={40} color={theme.primary} />
          </View>
          <Text style={{ fontSize: 22, fontWeight: '900', color: theme.ink, textAlign: 'center', marginBottom: 8, fontFamily: 'FjallaOne_400Regular' }}>
            Your room is ready!
          </Text>
          <Text style={{ fontSize: 14, fontWeight: '600', color: theme.muted, textAlign: 'center', marginBottom: 32, lineHeight: 22, fontFamily: 'FjallaOne_400Regular' }}>
            Open the room to add roommates directly by mobile number (auto-syncs to their app) — or share this code as a backup.
          </Text>

          <View style={{ backgroundColor: theme.card, borderRadius: 20, padding: 24, borderWidth: 2, borderColor: theme.primary + '40', marginBottom: 24, width: '100%', alignItems: 'center' }}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.muted, textTransform: 'uppercase', letterSpacing: 2, marginBottom: 12, fontFamily: 'FjallaOne_400Regular' }}>Room Code</Text>
            <Text style={{ fontSize: 36, fontWeight: '900', color: theme.primary, letterSpacing: 8, fontVariant: ['tabular-nums'], fontFamily: 'FjallaOne_400Regular' }}>
              {createdCode}
            </Text>
            <Text style={{ fontSize: 13, fontWeight: '600', color: theme.muted, marginTop: 8, fontFamily: 'FjallaOne_400Regular' }}>{roomName}</Text>
          </View>

          <View style={{ width: '100%', marginBottom: 16 }}>
            <TouchableOpacity
              onPress={shareCode}
              activeOpacity={0.8}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: 14,
                borderRadius: 20,
                backgroundColor: '#25D36615',
                borderWidth: 1,
                borderColor: '#25D36630',
              }}
            >
              <ShareIcon size={16} color="#25D366" />
              <Text style={{ fontWeight: '800', fontSize: 14, color: '#25D366', fontFamily: 'FjallaOne_400Regular' }}>
                Share Room Code
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity onPress={goToRoom} activeOpacity={0.85} style={{ width: '100%', borderRadius: 16, overflow: 'hidden' }}>
            <LinearGradient
              colors={theme.primaryGradient}
              start={Gradients.diagonal.start}
              end={Gradients.diagonal.end}
              style={{ padding: 16, alignItems: 'center' }}
            >
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '900', fontFamily: 'FjallaOne_400Regular' }}>Open Room & Add Members →</Text>
            </LinearGradient>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  if (mode === 'choose') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 56, paddingBottom: 16, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border }}>
          <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7} style={{ marginRight: 12, padding: 4 }}>
            <ArrowLeft size={22} color={theme.ink} />
          </TouchableOpacity>
          <View>
            <Text style={{ fontSize: 20, fontWeight: '700', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>Shared Expenses</Text>
            <Text style={{ fontSize: 12, fontWeight: '600', color: theme.muted, marginTop: 2, fontFamily: 'FjallaOne_400Regular' }}>Cloud-synced with your roommate</Text>
          </View>
        </View>
        <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 40 }}>
          <View style={{ alignItems: 'center', marginBottom: 40 }}>
            <View style={{ backgroundColor: theme.primary + '12', width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
              <Cloud size={36} color={theme.primary} />
            </View>
            <Text style={{ fontSize: 20, fontWeight: '900', color: theme.ink, textAlign: 'center', marginBottom: 8, fontFamily: 'FjallaOne_400Regular' }}>
              Real-time Expense Sharing
            </Text>
            <Text style={{ fontSize: 14, fontWeight: '600', color: theme.muted, textAlign: 'center', lineHeight: 22, fontFamily: 'FjallaOne_400Regular' }}>
              Create a room, add roommates directly by mobile number or name, and sync expenses instantly.
            </Text>
          </View>

          <TouchableOpacity
            onPress={() => {
              if (!profileReady) {
                Alert.alert(
                  'Save Your Profile First',
                  'Save your name and mobile number on the cloud before creating a Shared Room.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Set Profile', onPress: () => router.replace({ pathname: '/profile', params: { next: 'create-shared-room' } } as any) },
                  ]
                );
                return;
              }
              setMode('create');
            }}
            activeOpacity={0.8}
            style={{ backgroundColor: theme.card, borderRadius: 20, padding: 20, marginBottom: 14, borderWidth: 1.5, borderColor: theme.primary + '30', flexDirection: 'row', alignItems: 'center', gap: 16 }}
          >
            <View style={{ backgroundColor: theme.primary + '15', width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}>
              <Plus size={24} color={theme.primary} strokeWidth={2.5} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: '900', color: theme.ink, marginBottom: 4, fontFamily: 'FjallaOne_400Regular' }}>Create a Room</Text>
              <Text style={{ fontSize: 13, fontWeight: '600', color: theme.muted, lineHeight: 19, fontFamily: 'FjallaOne_400Regular' }}>
                Start a new shared room and add roommates by mobile number or name
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setMode('join')}
            activeOpacity={0.8}
            style={{ backgroundColor: theme.card, borderRadius: 20, padding: 20, borderWidth: 1.5, borderColor: theme.success + '30', flexDirection: 'row', alignItems: 'center', gap: 16 }}
          >
            <View style={{ backgroundColor: theme.success + '15', width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}>
              <LogIn size={24} color={theme.success} strokeWidth={2.5} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: '900', color: theme.ink, marginBottom: 4, fontFamily: 'FjallaOne_400Regular' }}>Join a Room</Text>
              <Text style={{ fontSize: 13, fontWeight: '600', color: theme.muted, lineHeight: 19, fontFamily: 'FjallaOne_400Regular' }}>
                Enter a code shared by your roommate to join their expense room
              </Text>
            </View>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  }

  const isCreate = mode === 'create';

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 56, paddingBottom: 16, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <TouchableOpacity onPress={() => setMode('choose')} activeOpacity={0.7} style={{ marginRight: 12, padding: 4 }}>
          <ArrowLeft size={22} color={theme.ink} />
        </TouchableOpacity>
        <Text style={{ fontSize: 20, fontWeight: '700', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>
          {isCreate ? 'Create Room' : 'Join Room'}
        </Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 24 }} keyboardShouldPersistTaps="handled">
        {isCreate && !profileReady ? (
          <View style={{ backgroundColor: theme.card, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.primary + '40', alignItems: 'center' }}>
            <UserCheck size={32} color={theme.primary} style={{ marginBottom: 12 }} />
            <Text style={{ fontSize: 18, fontWeight: '800', color: theme.ink, marginBottom: 8, textAlign: 'center', fontFamily: 'FjallaOne_400Regular' }}>
              Profile Required
            </Text>
            <Text style={{ fontSize: 13, color: theme.muted, textAlign: 'center', lineHeight: 20, marginBottom: 20, fontFamily: 'FjallaOne_400Regular' }}>
              Save your name and mobile number on the cloud first to create a Shared Room.
            </Text>
            <TouchableOpacity
              onPress={() => router.replace({ pathname: '/profile', params: { next: 'create-shared-room' } } as any)}
              activeOpacity={0.85}
              style={{ width: '100%', borderRadius: 16, overflow: 'hidden' }}
            >
              <LinearGradient colors={theme.primaryGradient} start={Gradients.diagonal.start} end={Gradients.diagonal.end} style={{ padding: 16, alignItems: 'center' }}>
                <Text style={{ color: '#fff', fontSize: 15, fontWeight: '800', fontFamily: 'FjallaOne_400Regular' }}>Set Up Profile</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {profileReady && profile ? (
              <View style={{ backgroundColor: theme.primary + '12', borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 20, borderWidth: 1, borderColor: theme.primary + '25' }}>
                <Cloud size={16} color={theme.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>
                    {isCreate ? 'Creating as' : 'Joining as'} {profile.name}
                  </Text>
                  <Text style={{ fontSize: 11, color: theme.muted, fontFamily: 'FjallaOne_400Regular' }}>{formatPhoneDisplay(profile.phone)}</Text>
                </View>
              </View>
            ) : (
              <>
                <Text style={{ color: theme.muted, fontWeight: '700', marginBottom: 8, fontSize: 13, fontFamily: 'FjallaOne_400Regular' }}>Your Display Name</Text>
                <TextInput
                  style={{ backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, color: theme.ink, fontSize: 16, marginBottom: 20, fontWeight: '600' }}
                  placeholder="e.g. Shahid, Arjun"
                  placeholderTextColor={theme.muted}
                  value={displayName}
                  onChangeText={setDisplayName}
                  autoCapitalize="words"
                />
              </>
            )}

            {isCreate && (
              <>
                <Text style={{ color: theme.muted, fontWeight: '700', marginBottom: 8, fontSize: 13, fontFamily: 'FjallaOne_400Regular' }}>Room Name</Text>
                <TextInput
                  style={{ backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, color: theme.ink, fontSize: 16, marginBottom: 20, fontWeight: '600' }}
                  placeholder="e.g. Flat 302, PG Room"
                  placeholderTextColor={theme.muted}
                  value={roomName}
                  onChangeText={setRoomName}
                />

                <Text style={{ color: theme.muted, fontWeight: '700', marginBottom: 8, fontSize: 13, fontFamily: 'FjallaOne_400Regular' }}>Room Code (optional — leave blank for random)</Text>
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 8 }}>
                  <TextInput
                    style={{ flex: 1, backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, color: theme.primary, fontSize: 18, fontWeight: '900', letterSpacing: 4, textTransform: 'uppercase' }}
                    placeholder="AUTO"
                    placeholderTextColor={theme.muted + '50'}
                    value={roomCode}
                    onChangeText={(t) => setRoomCode(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
                    autoCapitalize="characters"
                    maxLength={8}
                  />
                  <TouchableOpacity onPress={() => setRoomCode(generateCode())} activeOpacity={0.7}
                    style={{ width: 48, borderRadius: 12, backgroundColor: theme.primary + '15', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.primary + '30' }}>
                    <Shuffle size={20} color={theme.primary} />
                  </TouchableOpacity>
                </View>
                <Text style={{ fontSize: 11, color: theme.muted, fontWeight: '600', marginBottom: 24, fontFamily: 'FjallaOne_400Regular' }}>
                  Leave blank to auto-generate a 6-character code
                </Text>
              </>
            )}

            {!isCreate && (
              <>
                <Text style={{ color: theme.muted, fontWeight: '700', marginBottom: 8, fontSize: 13, fontFamily: 'FjallaOne_400Regular' }}>Room Code</Text>
                <TextInput
                  style={{ backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, color: theme.success, fontSize: 20, fontWeight: '900', letterSpacing: 6, marginBottom: 24, textAlign: 'center', textTransform: 'uppercase' }}
                  placeholder="ENTER CODE"
                  placeholderTextColor={theme.muted + '50'}
                  value={roomCode}
                  onChangeText={(t) => setRoomCode(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
                  autoCapitalize="characters"
                  maxLength={8}
                />
              </>
            )}

            <TouchableOpacity
              onPress={isCreate ? handleCreate : handleJoin}
              activeOpacity={0.85}
              disabled={loading}
              style={{ borderRadius: 16, overflow: 'hidden' }}
            >
              <LinearGradient
                colors={isCreate ? theme.primaryGradient : theme.successGradient || [theme.success, theme.success]}
                start={Gradients.diagonal.start}
                end={Gradients.diagonal.end}
                style={{
                  padding: 16, alignItems: 'center',
                  flexDirection: 'row', justifyContent: 'center', gap: 10,
                  opacity: loading ? 0.6 : 1,
                }}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    {isCreate ? <Plus size={22} color="#fff" strokeWidth={3} /> : <LogIn size={22} color="#fff" strokeWidth={2.5} />}
                    <Text style={{ color: '#fff', fontSize: 16, fontWeight: '900', fontFamily: 'FjallaOne_400Regular' }}>
                      {isCreate ? 'Create Room' : 'Join Room'}
                    </Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
