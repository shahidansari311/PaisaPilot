import { View, Text, TouchableOpacity, TextInput, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator } from 'react-native';
import { CustomAlert as Alert } from '../utils/alert';
import { useState, useEffect, useCallback } from 'react';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useAppTheme } from '../store/useThemeStore';
import { ArrowLeft, Users, Check, Hash, UserCheck, Cloud } from 'lucide-react-native';
import { supabase } from '../config/supabaseConfig';
import { useLiveSplitStore } from '../store/useLiveSplitStore';
import { useProfileStore } from '../store/useProfileStore';
import { Gradients } from '../constants/Colors';
import { LinearGradient } from 'expo-linear-gradient';
import { formatPhoneDisplay } from '../utils/phone';

export default function JoinLiveGroup() {
  const { theme } = useAppTheme();
  const db = useSQLiteContext();
  const { addGroup } = useLiveSplitStore();
  const { profile, loadProfile, hasRequiredProfile } = useProfileStore();
  const params = useLocalSearchParams<{ code?: string }>();

  const [mode, setMode] = useState<'create' | 'join'>(params.code ? 'join' : 'create');
  const [groupName, setGroupName] = useState('');
  const [myName, setMyName] = useState('');
  const [joinCode, setJoinCode] = useState((params.code || '').toUpperCase().slice(0, 6));
  const [loading, setLoading] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadProfile(db, false).then((p) => {
        if (p?.name) setMyName(p.name);
      });
    }, [db, loadProfile])
  );

  useEffect(() => {
    if (params.code) {
      setMode('join');
      setJoinCode(params.code.toUpperCase().slice(0, 6));
    }
  }, [params.code]);

  const generateCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  };

  const profileReady = hasRequiredProfile();

  const handleCreate = async () => {
    if (!profileReady || !profile) {
      Alert.alert(
        'Save Your Profile First',
        'Please save your name and mobile number before creating a Live Group.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Set Profile', onPress: () => router.replace({ pathname: '/profile', params: { next: 'create-live-group' } } as any) },
        ]
      );
      return;
    }

    if (!groupName.trim()) {
      Alert.alert('Error', 'Please enter a group name');
      return;
    }
    setLoading(true);
    try {
      let code = generateCode();
      for (let attempt = 0; attempt < 5; attempt++) {
        const { data: existing } = await supabase.from('live_split_groups').select('id').eq('id', code).maybeSingle();
        if (!existing) break;
        code = generateCode();
      }

      const now = new Date().toISOString();
      const { error: groupErr } = await supabase.from('live_split_groups').insert({
        id: code,
        name: groupName.trim(),
        created_by: profile.name,
        created_by_profile_id: profile.id,
      });
      if (groupErr) throw groupErr;

      // Creator is automatically added & linked via user_profile_id + phone
      const { data: memberData, error: memberErr } = await supabase
        .from('live_split_members')
        .insert({
          group_id: code,
          name: profile.name,
          phone: profile.phone,
          user_profile_id: profile.id,
          added_by_profile_id: profile.id,
        })
        .select('id')
        .single();

      if (memberErr || !memberData) throw memberErr || new Error('Failed to create member');

      await addGroup({
        groupId: code,
        myMemberId: memberData.id,
        myName: profile.name,
        groupName: groupName.trim(),
        joinedAt: now,
        cloudLinked: true,
      });

      router.replace({ pathname: '/live-group/[id]', params: { id: code } } as any);
    } catch (e: any) {
      console.error(e);
      Alert.alert('Error', 'Failed to create live group. ' + (e.message || ''));
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async () => {
    const code = joinCode.trim().toUpperCase();
    const effectiveName = (profile?.name || myName).trim();
    if (!code || !effectiveName) {
      Alert.alert('Error', 'Please enter a valid code and your name');
      return;
    }
    setLoading(true);
    try {
      const { data: groupData, error: groupErr } = await supabase.from('live_split_groups').select('*').eq('id', code).single();
      if (groupErr || !groupData) throw new Error('Group not found');

      // Check if user is already a member (active or previously left)
      let memberId = '';
      if (profile?.id) {
        const { data: existingMem } = await supabase
          .from('live_split_members')
          .select('id, left_at')
          .eq('group_id', code)
          .or(`user_profile_id.eq.${profile.id},phone.eq.${profile.phone}`)
          .maybeSingle();

        if (existingMem) {
          memberId = existingMem.id;
          if (existingMem.left_at) {
            await supabase
              .from('live_split_members')
              .update({ left_at: null, user_profile_id: profile.id, phone: profile.phone, name: effectiveName })
              .eq('id', existingMem.id);
          }
        }
      }

      if (!memberId) {
        const { data: memberData, error: memberErr } = await supabase
          .from('live_split_members')
          .insert({
            group_id: code,
            name: effectiveName,
            phone: profile?.phone || null,
            user_profile_id: profile?.id || null,
            added_by_profile_id: profile?.id || null,
          })
          .select('id')
          .single();

        if (memberErr || !memberData) throw memberErr || new Error('Failed to join');
        memberId = memberData.id;
      }

      await addGroup({
        groupId: code,
        myMemberId: memberId,
        myName: effectiveName,
        groupName: groupData.name,
        joinedAt: new Date().toISOString(),
        cloudLinked: Boolean(profile?.id),
      });

      router.replace({ pathname: '/live-group/[id]', params: { id: code } } as any);
    } catch (e: any) {
      console.error(e);
      Alert.alert('Error', e.message || 'Failed to join group');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 56, paddingBottom: 16, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7} style={{ marginRight: 16 }}>
          <ArrowLeft size={24} color={theme.ink} />
        </TouchableOpacity>
        <Text style={{ fontSize: 20, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>Live Split Group</Text>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 24 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', backgroundColor: theme.surface, borderRadius: 16, padding: 4, marginBottom: 24, borderWidth: 1, borderColor: theme.border }}>
          <TouchableOpacity onPress={() => setMode('create')} activeOpacity={0.8} style={{ flex: 1, paddingVertical: 12, alignItems: 'center', backgroundColor: mode === 'create' ? theme.card : 'transparent', borderRadius: 12, shadowColor: theme.ink, shadowOpacity: mode === 'create' ? 0.05 : 0, shadowRadius: 4, elevation: mode === 'create' ? 2 : 0 }}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: mode === 'create' ? theme.primary : theme.muted, fontFamily: 'FjallaOne_400Regular' }}>Create New</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setMode('join')} activeOpacity={0.8} style={{ flex: 1, paddingVertical: 12, alignItems: 'center', backgroundColor: mode === 'join' ? theme.card : 'transparent', borderRadius: 12, shadowColor: theme.ink, shadowOpacity: mode === 'join' ? 0.05 : 0, shadowRadius: 4, elevation: mode === 'join' ? 2 : 0 }}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: mode === 'join' ? theme.primary : theme.muted, fontFamily: 'FjallaOne_400Regular' }}>Join Existing</Text>
          </TouchableOpacity>
        </View>

        {mode === 'create' ? (
          !profileReady ? (
            <View style={{ backgroundColor: theme.card, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: theme.primary + '40', alignItems: 'center' }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: theme.primary + '15', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
                <UserCheck size={28} color={theme.primary} />
              </View>
              <Text style={{ fontSize: 18, fontWeight: '800', color: theme.ink, marginBottom: 8, textAlign: 'center', fontFamily: 'FjallaOne_400Regular' }}>
                Profile Required
              </Text>
              <Text style={{ fontSize: 13, color: theme.muted, textAlign: 'center', lineHeight: 20, marginBottom: 20, fontFamily: 'FjallaOne_400Regular' }}>
                Save your name and mobile number on the cloud first to create a Live Split Group. You'll be added automatically and friends can join via your number.
              </Text>
              <TouchableOpacity
                onPress={() => router.replace({ pathname: '/profile', params: { next: 'create-live-group' } } as any)}
                activeOpacity={0.85}
                style={{ width: '100%', borderRadius: 16, overflow: 'hidden' }}
              >
                <LinearGradient colors={theme.primaryGradient} start={Gradients.diagonal.start} end={Gradients.diagonal.end} style={{ padding: 16, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
                  <UserCheck size={18} color="#fff" />
                  <Text style={{ color: '#fff', fontSize: 15, fontWeight: '800', fontFamily: 'FjallaOne_400Regular' }}>Set Up Profile</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ backgroundColor: theme.card, borderRadius: 24, padding: 20, borderWidth: 1, borderColor: theme.border }}>
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: theme.primary + '15', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
                <Users size={24} color={theme.primary} />
              </View>
              <Text style={{ fontSize: 18, fontWeight: '800', color: theme.ink, marginBottom: 6, fontFamily: 'FjallaOne_400Regular' }}>Create a Live Group</Text>
              <Text style={{ fontSize: 13, color: theme.muted, marginBottom: 20, lineHeight: 18, fontFamily: 'FjallaOne_400Regular' }}>
                You will be added automatically. Inside the group, add friends by mobile number (auto-syncs to their app) or by name only.
              </Text>

              <View style={{ backgroundColor: theme.primary + '12', borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18, borderWidth: 1, borderColor: theme.primary + '25' }}>
                <Cloud size={16} color={theme.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>Creating as {profile?.name}</Text>
                  <Text style={{ fontSize: 11, color: theme.muted, fontFamily: 'FjallaOne_400Regular' }}>{formatPhoneDisplay(profile?.phone)}</Text>
                </View>
              </View>

              <Text style={{ fontSize: 12, fontWeight: '800', color: theme.ink, marginBottom: 8, letterSpacing: 0.5, fontFamily: 'FjallaOne_400Regular' }}>GROUP NAME</Text>
              <TextInput
                style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 16, padding: 14, color: theme.ink, fontSize: 16, marginBottom: 24, fontFamily: 'FjallaOne_400Regular' }}
                placeholder="e.g. Goa Trip"
                placeholderTextColor={theme.muted + '80'}
                value={groupName}
                onChangeText={setGroupName}
              />

              <TouchableOpacity onPress={handleCreate} disabled={loading} activeOpacity={0.8} style={{ borderRadius: 16, overflow: 'hidden' }}>
                <LinearGradient colors={theme.primaryGradient} start={Gradients.diagonal.start} end={Gradients.diagonal.end} style={{ padding: 16, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
                  {loading ? <ActivityIndicator color="#fff" /> : <><Check size={20} color="#fff" strokeWidth={3} /><Text style={{ color: '#fff', fontSize: 16, fontWeight: '800', fontFamily: 'FjallaOne_400Regular' }}>Create Group</Text></>}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          )
        ) : (
          <View style={{ backgroundColor: theme.card, borderRadius: 24, padding: 20, borderWidth: 1, borderColor: theme.border }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: theme.primary + '15', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
              <Hash size={24} color={theme.primary} />
            </View>
            <Text style={{ fontSize: 18, fontWeight: '800', color: theme.ink, marginBottom: 6, fontFamily: 'FjallaOne_400Regular' }}>Join with Code</Text>
            <Text style={{ fontSize: 13, color: theme.muted, marginBottom: 20, lineHeight: 18, fontFamily: 'FjallaOne_400Regular' }}>
              Optional fallback — enter the 6-character room code shared by a friend.
            </Text>

            <Text style={{ fontSize: 12, fontWeight: '800', color: theme.ink, marginBottom: 8, letterSpacing: 0.5, fontFamily: 'FjallaOne_400Regular' }}>ROOM CODE</Text>
            <TextInput
              style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 16, padding: 14, color: theme.ink, fontSize: 20, fontWeight: '900', letterSpacing: 2, marginBottom: 16, textTransform: 'uppercase', fontFamily: 'FjallaOne_400Regular' }}
              placeholder="XYZ123"
              placeholderTextColor={theme.muted + '50'}
              autoCapitalize="characters"
              maxLength={6}
              value={joinCode}
              onChangeText={setJoinCode}
            />

            {profileReady && profile ? (
              <View style={{ backgroundColor: theme.primary + '12', borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 24, borderWidth: 1, borderColor: theme.primary + '25' }}>
                <Cloud size={16} color={theme.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>Joining as {profile.name}</Text>
                  <Text style={{ fontSize: 11, color: theme.muted, fontFamily: 'FjallaOne_400Regular' }}>{formatPhoneDisplay(profile.phone)}</Text>
                </View>
              </View>
            ) : (
              <>
                <Text style={{ fontSize: 12, fontWeight: '800', color: theme.ink, marginBottom: 8, letterSpacing: 0.5, fontFamily: 'FjallaOne_400Regular' }}>YOUR NAME</Text>
                <TextInput
                  style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 16, padding: 14, color: theme.ink, fontSize: 16, marginBottom: 24, fontFamily: 'FjallaOne_400Regular' }}
                  placeholder="e.g. Rahul"
                  placeholderTextColor={theme.muted + '80'}
                  value={myName}
                  onChangeText={setMyName}
                />
              </>
            )}

            <TouchableOpacity onPress={handleJoin} disabled={loading} activeOpacity={0.8} style={{ borderRadius: 16, overflow: 'hidden' }}>
              <LinearGradient colors={theme.primaryGradient} start={Gradients.diagonal.start} end={Gradients.diagonal.end} style={{ padding: 16, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
                {loading ? <ActivityIndicator color="#fff" /> : <><Check size={20} color="#fff" strokeWidth={3} /><Text style={{ color: '#fff', fontSize: 16, fontWeight: '800', fontFamily: 'FjallaOne_400Regular' }}>Join Group</Text></>}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
