import { View, Text, TouchableOpacity, ScrollView, TextInput, KeyboardAvoidingView, Platform, RefreshControl } from 'react-native';
import { CustomAlert as Alert } from '../../utils/alert';
import { useAppTheme } from '../../store/useThemeStore';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState, useEffect, useRef } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Users, Plus, ChevronRight, X, Cloud, UserCheck } from 'lucide-react-native';
import { SplitGroup } from '../../types/database';
import { useSharedRoomStore } from '../../store/useSharedRoomStore';
import { useLiveSplitStore } from '../../store/useLiveSplitStore';
import { useProfileStore } from '../../store/useProfileStore';
import { supabase } from '../../config/supabaseConfig';
import { Gradients } from '../../constants/Colors';
import { LinearGradient } from 'expo-linear-gradient';

export default function SplitGroups() {
  const { theme } = useAppTheme();
  const db = useSQLiteContext();
  const [groups, setGroups] = useState<SplitGroup[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const { rooms, loadRooms, loaded: sharedLoaded, syncCloudRooms } = useSharedRoomStore();
  const { groups: liveGroups, loadGroups: loadLiveGroups, loaded: liveLoaded, syncCloudGroups } = useLiveSplitStore();
  const { profile, loaded: profileLoaded, loadProfile, hasRequiredProfile } = useProfileStore();

  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    if (!sharedLoaded) loadRooms();
    if (!liveLoaded) loadLiveGroups();
  }, [sharedLoaded, liveLoaded, loadRooms, loadLiveGroups]);

  const [isAddingGroup, setIsAddingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);

  const loadAllLocal = useCallback(async () => {
    try {
      setGroups(await db.getAllAsync<SplitGroup>('SELECT * FROM split_groups ORDER BY createdAt DESC'));
    } catch (e) {
      console.error(e);
    }
  }, [db]);

  const syncAllCloud = useCallback(async () => {
    const activeProfile = await loadProfile(db, false);
    if (activeProfile?.id) {
      await Promise.all([
        syncCloudGroups(activeProfile),
        syncCloudRooms(activeProfile),
      ]);
    }
  }, [db, loadProfile, syncCloudGroups, syncCloudRooms]);

  useFocusEffect(
    useCallback(() => {
      loadAllLocal();
      syncAllCloud();
    }, [loadAllLocal, syncAllCloud])
  );

  // Realtime auto-discovery when a friend adds this user's phone number to a Live Group or Shared Room
  useEffect(() => {
    if (!profile?.id) return;

    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }

    const channel = supabase
      .channel(`auto_sync_${profile.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'live_split_members', filter: `user_profile_id=eq.${profile.id}` },
        () => { syncCloudGroups(profile); }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'live_split_members', filter: `phone=eq.${profile.phone}` },
        () => { syncCloudGroups(profile); }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_members', filter: `user_profile_id=eq.${profile.id}` },
        () => { syncCloudRooms(profile); }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_members', filter: `phone=eq.${profile.phone}` },
        () => { syncCloudRooms(profile); }
      )
      .subscribe();

    channelRef.current = channel;
    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [profile?.id, profile?.phone, syncCloudGroups, syncCloudRooms]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadAllLocal(), syncAllCloud()]);
    setRefreshing(false);
  };

  const requireProfileThen = (next: 'create-shared-room' | 'create-live-group', targetRoute: string) => {
    if (hasRequiredProfile()) {
      router.push(targetRoute as any);
      return;
    }
    Alert.alert(
      'Save Your Profile First',
      'Save your name and mobile number on the cloud before creating a Shared Room or Live Group. Friends will also be able to add you automatically by number!',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Set Profile', onPress: () => router.push({ pathname: '/profile', params: { next } } as any) },
      ]
    );
  };

  const createGroup = async () => {
    if (!newGroupName.trim()) { Alert.alert('Error', 'Group name is required'); return; }
    try {
      if (editingGroupId) {
        await db.runAsync('UPDATE split_groups SET name = ? WHERE id = ?', [newGroupName.trim(), editingGroupId]);
      } else {
        await db.runAsync('INSERT INTO split_groups (id, name, createdAt) VALUES (?, ?, ?)', [`grp-${Date.now()}`, newGroupName.trim(), new Date().toISOString()]);
      }
      setNewGroupName(''); setIsAddingGroup(false); setEditingGroupId(null); loadAllLocal();
    } catch (e) { console.error(e); Alert.alert('Error', 'Failed to save group'); }
  };

  const deleteGroup = async (id: string) => {
    try {
      await db.runAsync('DELETE FROM split_groups WHERE id = ?', [id]);
      loadAllLocal();
    } catch (e) { console.error(e); Alert.alert('Error', 'Failed to delete group'); }
  };

  const handleGroupAction = (group: SplitGroup) => {
    Alert.alert('Group Actions', 'What would you like to do?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Edit Name', onPress: () => { setEditingGroupId(group.id); setNewGroupName(group.name); setIsAddingGroup(true); } },
      {
        text: 'Delete Group',
        style: 'destructive',
        onPress: () => {
          Alert.alert('Delete Group', 'This will remove all participants and expenses in this group.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => deleteGroup(group.id) },
          ]);
        },
      },
    ]);
  };

  const profileReady = hasRequiredProfile();

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <LinearGradient
        colors={theme.headerGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          paddingTop: 56,
          paddingBottom: 20,
          paddingHorizontal: 24,
          borderBottomLeftRadius: 28,
          borderBottomRightRadius: 28,
          marginBottom: 0,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <View>
            <Text style={{ fontSize: 32, fontWeight: '900', color: '#FFFFFF', letterSpacing: -1, fontFamily: 'FjallaOne_400Regular' }}>Split</Text>
            <Text style={{ fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.8)', marginTop: 4, fontFamily: 'FjallaOne_400Regular' }}>Share expenses with friends</Text>
          </View>
        </View>
      </LinearGradient>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 20, paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      >
        {profileLoaded && !profileReady && (
          <TouchableOpacity
            onPress={() => router.push('/profile' as any)}
            activeOpacity={0.85}
            style={{
              backgroundColor: theme.primary + '14',
              borderRadius: 18,
              padding: 14,
              marginBottom: 20,
              borderWidth: 1,
              borderColor: theme.primary + '35',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: theme.primary + '25', alignItems: 'center', justifyContent: 'center' }}>
              <UserCheck size={20} color={theme.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>
                Save Cloud Profile to Unlock Live Sync
              </Text>
              <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2, fontFamily: 'FjallaOne_400Regular' }}>
                Add your name & mobile number to create Shared Rooms & Live Groups.
              </Text>
            </View>
            <ChevronRight size={18} color={theme.primary} />
          </TouchableOpacity>
        )}

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Cloud size={18} color={theme.primary} />
            <Text style={{ fontSize: 16, fontWeight: '900', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>Shared Rooms</Text>
            <View style={{ backgroundColor: theme.primary + '20', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 }}>
              <Text style={{ fontSize: 10, fontWeight: '800', color: theme.primary, fontFamily: 'FjallaOne_400Regular' }}>LIVE</Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => requireProfileThen('create-shared-room', '/join-shared-room')}
            activeOpacity={0.7}
            style={{ shadowColor: theme.primary, shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 4 }}
          >
            <LinearGradient
              colors={theme.primaryGradient}
              start={Gradients.diagonal.start}
              end={Gradients.diagonal.end}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}
            >
              <Plus size={20} color="#fff" strokeWidth={2.5} />
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {rooms.length === 0 ? (
          <TouchableOpacity
            onPress={() => requireProfileThen('create-shared-room', '/join-shared-room')}
            activeOpacity={0.8}
            style={{ backgroundColor: theme.card, borderRadius: 20, padding: 20, alignItems: 'center', borderWidth: 1, borderColor: theme.border, borderStyle: 'dashed', marginBottom: 28 }}
          >
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
              <Cloud size={24} color={theme.muted} />
            </View>
            <Text style={{ fontSize: 15, fontWeight: '700', color: theme.ink, marginBottom: 4, fontFamily: 'FjallaOne_400Regular' }}>No shared rooms</Text>
            <Text style={{ fontSize: 12, color: theme.muted, textAlign: 'center', lineHeight: 18, fontFamily: 'FjallaOne_400Regular' }}>
              Create or join a room to sync expenses with your roommate in real-time.
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={{ marginBottom: 28 }}>
            {rooms.map((room) => (
              <TouchableOpacity
                key={room.roomCode}
                onPress={() => router.push({ pathname: '/shared-room', params: { code: room.roomCode } } as any)}
                activeOpacity={0.75}
                style={{ backgroundColor: theme.card, borderRadius: 20, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center', gap: 14 }}
              >
                <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.primary + '15', alignItems: 'center', justifyContent: 'center' }}>
                  <Cloud size={20} color={theme.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>{room.roomName}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: theme.primary, backgroundColor: theme.primary + '12', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, fontFamily: 'FjallaOne_400Regular' }}>{room.roomCode}</Text>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: theme.muted, fontFamily: 'FjallaOne_400Regular' }}>as {room.myName}</Text>
                  </View>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </TouchableOpacity>
            ))}
          </View>
        )}

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Users size={18} color={theme.primary} />
            <Text style={{ fontSize: 16, fontWeight: '900', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>Split Groups</Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              Alert.alert('New Split Group', 'Choose how you want to split expenses:', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Local Group (Only on this phone)', onPress: () => { setIsAddingGroup(true); setEditingGroupId(null); setNewGroupName(''); } },
                { text: 'Live Group (Sync with friends)', onPress: () => requireProfileThen('create-live-group', '/join-live-group') },
              ]);
            }}
            activeOpacity={0.7}
            style={{ shadowColor: theme.primary, shadowOpacity: isAddingGroup ? 0 : 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: isAddingGroup ? 0 : 4 }}
          >
            {isAddingGroup ? (
              <TouchableOpacity onPress={() => { setIsAddingGroup(false); }} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface }}>
                <X size={20} color={theme.muted} />
              </TouchableOpacity>
            ) : (
              <LinearGradient
                colors={theme.primaryGradient}
                start={Gradients.diagonal.start}
                end={Gradients.diagonal.end}
                style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}
              >
                <Plus size={20} color="#fff" strokeWidth={2.5} />
              </LinearGradient>
            )}
          </TouchableOpacity>
        </View>

        {isAddingGroup && (
          <View style={{ backgroundColor: theme.card, borderRadius: 20, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: theme.primary + '40' }}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: theme.ink, marginBottom: 10, fontFamily: 'FjallaOne_400Regular' }}>{editingGroupId ? 'Edit Group Name' : 'New Group'}</Text>
            <TextInput
              style={{ backgroundColor: theme.surface, borderRadius: 20, paddingHorizontal: 16, height: 50, color: theme.ink, fontSize: 15, borderWidth: 1, borderColor: theme.border, marginBottom: 16, fontFamily: 'FjallaOne_400Regular' }}
              placeholder="e.g. Goa Trip, Roommates"
              placeholderTextColor={theme.muted}
              value={newGroupName}
              onChangeText={setNewGroupName}
            />
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <TouchableOpacity onPress={() => { setIsAddingGroup(false); setEditingGroupId(null); setNewGroupName(''); }} activeOpacity={0.7}
                style={{ flex: 1, height: 48, borderRadius: 24, borderWidth: 1, borderColor: theme.border, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.surface }}>
                <Text style={{ color: theme.ink, fontWeight: '700', fontFamily: 'FjallaOne_400Regular', fontSize: 15 }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={createGroup} activeOpacity={0.8}
                style={{ flex: 1, height: 48, borderRadius: 24, shadowColor: theme.primary, shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 6 }}>
                <LinearGradient
                  colors={theme.primaryGradient}
                  start={Gradients.diagonal.start}
                  end={Gradients.diagonal.end}
                  style={{ flex: 1, borderRadius: 26, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={{ color: '#fff', fontWeight: '800', fontFamily: 'FjallaOne_400Regular', fontSize: 15 }}>{editingGroupId ? 'Save' : 'Create'}</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {groups.length === 0 && liveGroups.length === 0 && !isAddingGroup ? (
          <View style={{ backgroundColor: theme.card, borderRadius: 20, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: theme.border, borderStyle: 'dashed', marginTop: 8 }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
              <Users size={24} color={theme.muted} />
            </View>
            <Text style={{ fontSize: 15, fontWeight: '700', color: theme.ink, marginBottom: 4, fontFamily: 'FjallaOne_400Regular' }}>No groups yet</Text>
            <Text style={{ fontSize: 12, color: theme.muted, textAlign: 'center', lineHeight: 18, fontFamily: 'FjallaOne_400Regular' }}>
              Create a group to split expenses with friends or roommates.
            </Text>
          </View>
        ) : (
          <View>
            {liveGroups.map((group) => (
              <TouchableOpacity
                key={group.groupId}
                onPress={() => router.push(`/live-group/${group.groupId}` as any)}
                activeOpacity={0.75}
                style={{ backgroundColor: theme.card, borderRadius: 20, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center', gap: 14 }}
              >
                <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.primary + '18', alignItems: 'center', justifyContent: 'center' }}>
                  <Cloud size={22} color={theme.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>{group.groupName}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: theme.primary, backgroundColor: theme.primary + '12', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, fontFamily: 'FjallaOne_400Regular' }}>{group.groupId}</Text>
                    <Text style={{ fontSize: 11, color: theme.muted, fontFamily: 'FjallaOne_400Regular' }}>LIVE</Text>
                  </View>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </TouchableOpacity>
            ))}

            {groups.map((group) => (
              <TouchableOpacity
                key={group.id}
                onPress={() => router.push(`/group/${group.id}`)}
                onLongPress={() => handleGroupAction(group)}
                delayLongPress={350}
                activeOpacity={0.75}
                style={{ backgroundColor: theme.card, borderRadius: 20, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center', gap: 14 }}
              >
                <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center' }}>
                  <Users size={22} color={theme.muted} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: '700', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>{group.name}</Text>
                  <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2, fontFamily: 'FjallaOne_400Regular' }}>Local Group</Text>
                </View>
                <ChevronRight size={18} color={theme.muted} />
              </TouchableOpacity>
            ))}
          </View>
        )}
        <View style={{ height: 24 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
