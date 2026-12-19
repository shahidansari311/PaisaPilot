import { View, Text, TouchableOpacity, ScrollView, TextInput, Modal, ActivityIndicator, KeyboardAvoidingView, Platform, RefreshControl } from 'react-native';
import { CustomAlert as Alert } from '../utils/alert';
import { useLocalSearchParams, router } from 'expo-router';
import { useAppTheme } from '../store/useThemeStore';
import { useSharedRoomStore } from '../store/useSharedRoomStore';
import { useProfileStore } from '../store/useProfileStore';
import { useOfflineQueueStore } from '../store/useOfflineQueueStore';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Plus, X, Check, Trash2, ArrowUpRight, ArrowDownLeft, CheckCircle, Circle, Copy, Users, Cloud, LogOut, Receipt, WifiOff, Wifi, RefreshCw, MessageCircle, UserPlus } from 'lucide-react-native';
import { SharedRoomEntry, SharedRoomMember } from '../types/database';
import { supabase } from '../config/supabaseConfig';
import { Colors, Gradients } from '../constants/Colors';
import { LinearGradient } from 'expo-linear-gradient';
import * as Linking from 'expo-linking';
import { isInternetReachable } from '../utils/network';
import { calculateSharedRoomBalances } from '../utils/splitCalculator';
import { AddCloudMemberModal, AddCloudMemberResult } from '../components/AddCloudMemberModal';

export default function SharedRoom() {
  const { code } = useLocalSearchParams();
  const roomCode = (code as string) || '';
  const { theme } = useAppTheme();
  const { getRoomByCode, removeRoom, getCachedRoom, setCachedRoom, loadCache, loadRooms, loaded: roomsLoaded } = useSharedRoomStore();
  const { profile } = useProfileStore();
  const { queue, loadQueue, enqueue, flushSharedRoom } = useOfflineQueueStore();
  const localRoom = getRoomByCode(roomCode);
  const pendingOfflineCount = queue.filter((m) => m.scope === 'shared_room' && m.roomCode === roomCode).length;

  const [roomName, setRoomName] = useState(localRoom?.roomName || 'Shared Room');
  const [members, setMembers] = useState<Record<string, SharedRoomMember>>({});
  const [entries, setEntries] = useState<SharedRoomEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [hasLoadedData, setHasLoadedData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [lastSynced, setLastSynced] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formAmount, setFormAmount] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formDate, setFormDate] = useState(new Date().toISOString().split('T')[0]);
  const [refreshing, setRefreshing] = useState(false);

  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [linkingMember, setLinkingMember] = useState<{ id: string; data: SharedRoomMember } | null>(null);

  const myMemberId = localRoom?.myMemberId || '';
  const myName = localRoom?.myName || 'Me';

  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const isMountedRef = useRef(true);
  const fetchSeqRef = useRef(0);
  const hasLoadedDataRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!roomsLoaded) {
      loadRooms();
    }
    loadQueue();
  }, [roomsLoaded, loadRooms, loadQueue]);

  const fetchRoomData = useCallback(async () => {
    if (!roomCode) return false;
    const seq = ++fetchSeqRef.current;
    if (isMountedRef.current) {
      setSyncing(true);
      setLoadError(null);
    }

    try {
      await flushSharedRoom(roomCode);
      const [roomRes, membersRes, entriesRes] = await Promise.all([
        supabase.from('shared_rooms').select('room_name').eq('code', roomCode).single(),
        supabase.from('room_members').select('*').eq('room_code', roomCode),
        supabase
          .from('room_entries')
          .select('*')
          .eq('room_code', roomCode)
          .order('date', { ascending: false })
          .order('created_at', { ascending: false }),
      ]);

      if (!isMountedRef.current || seq !== fetchSeqRef.current) return false;

      if (membersRes.error || entriesRes.error || !membersRes.data || !entriesRes.data) {
        throw membersRes.error || entriesRes.error || new Error('Incomplete room data received');
      }

      const fetchedRoomName = roomRes.data?.room_name || localRoom?.roomName || 'Shared Room';
      if (roomRes.data?.room_name) setRoomName(fetchedRoomName);

      const memObj: Record<string, SharedRoomMember> = {};
      membersRes.data.forEach((m) => {
        memObj[m.id] = {
          name: m.name,
          joinedAt: m.joined_at,
          userProfileId: m.user_profile_id || null,
          phone: m.phone || null,
          addedByProfileId: m.added_by_profile_id || null,
          leftAt: m.left_at || null,
        };
      });

      const mappedEntries: SharedRoomEntry[] = entriesRes.data.map((e) => ({
        id: e.id,
        paidByMemberId: e.paid_by_member_id,
        paidByName: e.paid_by_name,
        amount: Number(e.amount),
        description: e.description,
        date: e.date,
        isPaid: e.is_paid,
        createdAt: e.created_at,
      }));

      const now = new Date().toISOString();
      setMembers(memObj);
      setEntries(mappedEntries);
      setLastSynced(now);
      setIsOnline(true);
      hasLoadedDataRef.current = true;
      setHasLoadedData(true);
      setLoadError(null);

      await setCachedRoom(roomCode, {
        roomName: fetchedRoomName,
        members: memObj,
        entries: mappedEntries,
        lastSynced: now,
      });

      return true;
    } catch (err) {
      console.warn('Supabase Load Error:', err);
      if (isMountedRef.current && seq === fetchSeqRef.current) {
        const online = await isInternetReachable();
        if (isMountedRef.current) {
          setIsOnline(online);
          setLoadError(online ? 'Database is taking too long or failed to respond.' : 'You appear to be offline.');
        }
      }
      return false;
    } finally {
      if (isMountedRef.current && seq === fetchSeqRef.current) {
        setSyncing(false);
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [roomCode, localRoom?.roomName, setCachedRoom]);

  const subscribeRealtime = useCallback(() => {
    if (!roomCode || channelRef.current) return;
    const channel = supabase.channel(`room_${roomCode}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_members', filter: `room_code=eq.${roomCode}` }, () => {
        fetchRoomData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_entries', filter: `room_code=eq.${roomCode}` }, () => {
        fetchRoomData();
      })
      .subscribe();
    channelRef.current = channel;
  }, [roomCode, fetchRoomData]);

  useEffect(() => {
    if (!roomCode) return;
    let cancelled = false;

    const init = async () => {

      await loadCache();
      if (cancelled) return;

      const cached = getCachedRoom(roomCode);
      const hasValidCache = Boolean(
        cached &&
        cached.members &&
        cached.entries &&

        (cached.entries.length === 0 || Object.keys(cached.members).length > 0)
      );

      if (hasValidCache && cached) {
        setRoomName(cached.roomName || localRoom?.roomName || 'Shared Room');
        setMembers(cached.members);
        setEntries(cached.entries);
        setLastSynced(cached.lastSynced || null);
        hasLoadedDataRef.current = true;
        setHasLoadedData(true);
        setLoading(false);
      }

      const fetched = await fetchRoomData();
      if (cancelled) return;

      if (fetched) {
        subscribeRealtime();
      } else {
        const online = await isInternetReachable();
        if (!cancelled) {
          setIsOnline(online);
          if (online) {
            subscribeRealtime();
          }
          setLoading(false);
        }
      }
    };

    init();

    return () => {
      cancelled = true;
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [roomCode, loadCache, getCachedRoom, localRoom?.roomName, fetchRoomData, subscribeRealtime]);

  useEffect(() => {
    const interval = setInterval(async () => {
      const online = await isInternetReachable();
      if (!isMountedRef.current) return;
      if (online && (!isOnline || !hasLoadedDataRef.current)) {

        setIsOnline(true);
        const ok = await fetchRoomData();
        if (ok) subscribeRealtime();
      } else if (!online && isOnline) {
        setIsOnline(false);
        if (channelRef.current) {
          supabase.removeChannel(channelRef.current);
          channelRef.current = null;
        }
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [isOnline, fetchRoomData, subscribeRealtime]);

  const onRefresh = async () => {
    setRefreshing(true);
    const ok = await fetchRoomData();
    if (ok) {
      subscribeRealtime();
    } else {
      const online = await isInternetReachable();
      setIsOnline(online);
      if (!online) {
        Alert.alert('Offline', 'Cannot refresh — no internet connection. Showing cached data.');
      }
    }
    setRefreshing(false);
  };

  const activeMemberEntries = useMemo(
    () => Object.entries(members).filter(([, m]) => !m.leftAt),
    [members]
  );

  const netBalances = useMemo(
    () => calculateSharedRoomBalances(entries, activeMemberEntries.map(([id]) => id)),
    [entries, activeMemberEntries]
  );

  const myBalance = netBalances[myMemberId] || 0;

  const openAddModal = () => {
    setEditingId(null);
    setFormAmount('');
    setFormDesc('');
    setFormDate(new Date().toISOString().split('T')[0]);
    setShowModal(true);
  };

  const openEditModal = (entry: SharedRoomEntry) => {
    setEditingId(entry.id);
    setFormAmount(entry.amount.toString());
    setFormDesc(entry.description);
    setFormDate(entry.date);
    setShowModal(true);
  };

  const saveEntry = async () => {
    const amt = parseFloat(formAmount);
    if (!amt || amt <= 0) { Alert.alert('Error', 'Enter a valid amount'); return; }
    if (!formDesc.trim()) { Alert.alert('Error', 'Description is required'); return; }

    const online = await isInternetReachable();
    if (!online && !editingId) {
      const now = new Date().toISOString();
      const tempEntry: SharedRoomEntry = {
        id: `offline-${Date.now()}`,
        paidByMemberId: myMemberId,
        paidByName: myName,
        amount: amt,
        description: formDesc.trim(),
        date: formDate,
        isPaid: false,
        createdAt: now,
      };
      const nextEntries = [tempEntry, ...entries];
      setEntries(nextEntries);
      await setCachedRoom(roomCode, {
        roomName,
        members,
        entries: nextEntries,
        lastSynced: lastSynced || now,
      });
      await enqueue({
        id: `q-${Date.now()}`,
        scope: 'shared_room',
        roomCode,
        action: 'insert',
        payload: {
          paidByMemberId: myMemberId,
          paidByName: myName,
          amount: amt,
          description: formDesc.trim(),
          date: formDate,
          createdAt: now,
        },
      });
      setIsOnline(false);
      setShowModal(false);
      return;
    }

    if (!online) {
      Alert.alert('Offline', 'Editing existing entries requires an internet connection.');
      return;
    }

    try {
      if (editingId) {
        const { error } = await supabase
          .from('room_entries')
          .update({
            amount: amt,
            description: formDesc.trim(),
            date: formDate
          })
          .eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('room_entries')
          .insert({
            room_code: roomCode,
            paid_by_member_id: myMemberId,
            paid_by_name: myName,
            amount: amt,
            description: formDesc.trim(),
            date: formDate,
            is_paid: false,
            created_at: new Date().toISOString()
          });
        if (error) throw error;
      }
      setShowModal(false);
      fetchRoomData();
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to save. Check your connection.');
    }
  };

  const togglePaid = async (entry: SharedRoomEntry) => {
    const nextIsPaid = !entry.isPaid;
    const online = await isInternetReachable();
    if (!online) {
      const nextEntries = entries.map((e) => (e.id === entry.id ? { ...e, isPaid: nextIsPaid } : e));
      setEntries(nextEntries);
      await setCachedRoom(roomCode, {
        roomName,
        members,
        entries: nextEntries,
        lastSynced: lastSynced || new Date().toISOString(),
      });
      await enqueue({
        id: `q-${Date.now()}`,
        scope: 'shared_room',
        roomCode,
        action: 'toggle_paid',
        entryId: entry.id,
        nextIsPaid,
      });
      setIsOnline(false);
      return;
    }
    try {
      const { error } = await supabase.from('room_entries').update({ is_paid: nextIsPaid }).eq('id', entry.id);
      if (error) throw error;
      fetchRoomData();
    } catch { Alert.alert('Error', 'Failed to update'); }
  };

  const settleAllPending = () => {
    const pendingIds = entries.filter((e) => !e.isPaid).map((e) => e.id);
    if (pendingIds.length === 0) return;
    Alert.alert('Settle All Pending?', `Mark all ${pendingIds.length} pending entries as settled?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Settle All',
        onPress: async () => {
          const online = await isInternetReachable();
          if (!online) {
            Alert.alert('Offline', 'Connect to the internet to settle all entries.');
            return;
          }
          try {
            const { error } = await supabase
              .from('room_entries')
              .update({ is_paid: true })
              .in('id', pendingIds);
            if (error) throw error;
            fetchRoomData();
          } catch {
            Alert.alert('Error', 'Failed to settle all entries');
          }
        },
      },
    ]);
  };

  const shareViaWhatsApp = () => {
    const pending = entries.filter((e) => !e.isPaid);
    let msg = `🏠 *${roomName}* (${roomCode})\n━━━━━━━━━━━━━━━━━━━━\n`;
    if (pending.length > 0) {
      pending.slice(0, 12).forEach((e) => {
        msg += `• ${e.paidByName} paid ₹${e.amount.toLocaleString('en-IN')} — ${e.description}\n`;
      });
      msg += `━━━━━━━━━━━━━━━━━━━━\n`;
    }
    if (myBalance === 0) {
      msg += `✅ *All settled — no dues!*`;
    } else if (myBalance > 0) {
      msg += `💰 *I am owed ₹${Math.abs(myBalance).toLocaleString('en-IN')}*`;
    } else {
      msg += `💸 *I owe ₹${Math.abs(myBalance).toLocaleString('en-IN')}*`;
    }
    msg += `\n\nJoin link: paisapilot://join-shared-room?code=${roomCode}\n_Sent from PaisaPilot_`;
    const url = `whatsapp://send?text=${encodeURIComponent(msg)}`;
    Linking.canOpenURL(url).then((supported) => {
      if (supported) Linking.openURL(url);
      else Alert.alert('WhatsApp Missing', 'We could not find WhatsApp on your phone.');
    });
  };

  const deleteEntry = (entryId: string) => {
    Alert.alert('Delete Entry?', 'This will be removed for everyone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        const online = await isInternetReachable();
        if (!online) { Alert.alert('You\'re Offline', 'Connect to the internet to delete entries.'); return; }
        try {
          const { error } = await supabase.from('room_entries').delete().eq('id', entryId);
          if (error) throw error;
          fetchRoomData();
        } catch { Alert.alert('Error', 'Failed to delete'); }
      }},
    ]);
  };

  const handleEntryAction = (entry: SharedRoomEntry) => {
    Alert.alert('Entry Actions', entry.description, [
      { text: 'Cancel', style: 'cancel' },
      { text: entry.isPaid ? 'Mark Pending' : 'Mark Settled', onPress: () => togglePaid(entry) },
      { text: 'Edit', onPress: () => openEditModal(entry) },
      { text: 'Delete', style: 'destructive', onPress: () => deleteEntry(entry.id) },
    ]);
  };

  const copyCode = () => {
    Alert.alert('Room Code', roomCode);
  };

  const handleSaveMember = async ({ name, phone, matchedProfile }: AddCloudMemberResult) => {
    const online = await isInternetReachable();
    if (!online) {
      throw new Error('Connect to the internet to add or update members.');
    }

    if (phone) {
      const duplicate = Object.entries(members).find(
        ([id, m]) => m.phone === phone && !m.leftAt && id !== linkingMember?.id
      );
      if (duplicate) {
        throw new Error(`${duplicate[1].name} is already in this room with this mobile number.`);
      }
    }

    if (linkingMember) {
      const { error } = await supabase
        .from('room_members')
        .update({
          name,
          phone,
          user_profile_id: matchedProfile?.id || null,
        })
        .eq('id', linkingMember.id);
      if (error) throw error;
      setLinkingMember(null);
      await fetchRoomData();
      return;
    }

    // Reactivate a member who previously left with the same phone number
    if (phone) {
      const prevLeftEntry = Object.entries(members).find(([, m]) => m.phone === phone && m.leftAt);
      if (prevLeftEntry) {
        const [prevId, prevMem] = prevLeftEntry;
        const { error } = await supabase
          .from('room_members')
          .update({
            name,
            left_at: null,
            user_profile_id: matchedProfile?.id || prevMem.userProfileId || null,
            added_by_profile_id: profile?.id || null,
          })
          .eq('id', prevId);
        if (error) throw error;
        await fetchRoomData();
        Alert.alert('Re-added!', `${name} has been added back to the room.`);
        return;
      }
    }

    const memberId = `member_${Date.now()}`;
    const { error } = await supabase.from('room_members').insert({
      id: memberId,
      room_code: roomCode,
      name,
      phone,
      user_profile_id: matchedProfile?.id || null,
      added_by_profile_id: profile?.id || null,
      joined_at: new Date().toISOString(),
    });
    if (error) throw error;
    await fetchRoomData();

    if (matchedProfile) {
      Alert.alert(
        'Added Automatically!',
        `${matchedProfile.name} was found on PaisaPilot — this room will appear in their app automatically.`
      );
    } else if (phone) {
      Alert.alert(
        'Member Added',
        `${name} was added with their mobile number. They will be linked automatically once they save this number in PaisaPilot.`
      );
    }
  };

  const leaveRoom = () => {
    const warningText =
      Math.abs(myBalance) > 0.01
        ? `You currently ${myBalance > 0 ? `are owed ₹${Math.abs(myBalance).toLocaleString('en-IN')}` : `owe ₹${Math.abs(myBalance).toLocaleString('en-IN')}`} in this room. Leave anyway?`
        : 'You can leave this room. If you are the last active member and there are no entries, the room will be deleted.';

    Alert.alert('Leave Room', warningText, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Leave Room', style: 'destructive', onPress: async () => {
        const online = await isInternetReachable();
        if (!online) { Alert.alert('You\'re Offline', 'Connect to the internet to leave the room.'); return; }
        try {
          const hasEntryHistory = entries.some((e) => e.paidByMemberId === myMemberId);
          if (hasEntryHistory) {
            const { error } = await supabase
              .from('room_members')
              .update({ left_at: new Date().toISOString() })
              .eq('id', myMemberId);
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from('room_members')
              .delete()
              .eq('id', myMemberId);
            if (error) throw error;
          }

          const { count: activeCount } = await supabase
            .from('room_members')
            .select('*', { count: 'exact', head: true })
            .eq('room_code', roomCode)
            .is('left_at', null);

          if (activeCount === 0 && entries.length === 0) {
            await supabase.from('shared_rooms').delete().eq('code', roomCode);
          }

          await removeRoom(roomCode);
          router.back();
        } catch (e) {
          Alert.alert('Error', 'Failed to leave room');
        }
      }},
    ]);
  };

  const memberList = activeMemberEntries;
  const absBalance = Math.abs(myBalance);

  const formatSyncTime = (iso: string | null) => {
    if (!iso) return null;
    const d = new Date(iso);
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  };

  if (!roomsLoaded) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background, padding: 20, paddingTop: 100 }}>
        <View style={{ backgroundColor: theme.card, borderRadius: 20, height: 120, marginBottom: 20, opacity: 0.5 }} />
        <View style={{ backgroundColor: theme.card, borderRadius: 16, height: 80, marginBottom: 20, opacity: 0.5 }} />
        <View style={{ backgroundColor: theme.card, borderRadius: 22, height: 200, opacity: 0.5 }} />
      </View>
    );
  }

  if (!localRoom) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background, alignItems: 'center', justifyContent: 'center', padding: 40 }}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: theme.ink, marginBottom: 8 , fontFamily: 'FjallaOne_400Regular'}}>Room not found</Text>
        <Text style={{ fontSize: 14, color: theme.muted, textAlign: 'center' , fontFamily: 'FjallaOne_400Regular'}}>This room is no longer in your local storage.</Text>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 20, borderRadius: 14, overflow: 'hidden' }}>
          <LinearGradient
            colors={theme.primaryGradient}
            start={Gradients.diagonal.start}
            end={Gradients.diagonal.end}
            style={{ padding: 14, alignItems: 'center' }}
          >
            <Text style={{ color: '#fff', fontWeight: '800' , fontFamily: 'FjallaOne_400Regular'}}>Go Back</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 56, paddingBottom: 16, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
          <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7} style={{ marginRight: 12, padding: 4 }}>
            <ArrowLeft size={22} color={theme.ink} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 20, fontWeight: '700', color: theme.ink, letterSpacing: -0.5 , fontFamily: 'FjallaOne_400Regular'}} numberOfLines={1}>{roomName}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
              {syncing ? (
                <>
                  <ActivityIndicator size="small" color={theme.primary} style={{ transform: [{ scale: 0.65 }] }} />
                  <Text style={{ fontSize: 11, fontWeight: '700', color: theme.primary , fontFamily: 'FjallaOne_400Regular'}}>Syncing...</Text>
                </>
              ) : isOnline ? (
                <>
                  <Wifi size={11} color={theme.primary} />
                  <Text style={{ fontSize: 11, fontWeight: '700', color: theme.primary , fontFamily: 'FjallaOne_400Regular'}}>Live Synced</Text>
                </>
              ) : (
                <>
                  <WifiOff size={11} color={theme.danger} />
                  <Text style={{ fontSize: 11, fontWeight: '700', color: theme.danger , fontFamily: 'FjallaOne_400Regular'}}>Offline</Text>
                  {lastSynced && (
                    <Text style={{ fontSize: 11, color: theme.muted, fontFamily: 'FjallaOne_400Regular' }}>• cached {formatSyncTime(lastSynced)}</Text>
                  )}
                </>
              )}
              <Text style={{ fontSize: 11, color: theme.muted , fontFamily: 'FjallaOne_400Regular'}}>•</Text>
              <Text style={{ fontSize: 11, fontWeight: '600', color: theme.muted , fontFamily: 'FjallaOne_400Regular'}}>{roomCode}</Text>
            </View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity onPress={shareViaWhatsApp} activeOpacity={0.7}
            style={{ padding: 10, borderRadius: 14, backgroundColor: '#25D36615', borderWidth: 1, borderColor: '#25D36630' }}>
            <MessageCircle size={18} color="#25D366" />
          </TouchableOpacity>
          <TouchableOpacity onPress={leaveRoom} activeOpacity={0.7}
            style={{ padding: 10, borderRadius: 14, backgroundColor: theme.danger + '12', borderWidth: 1, borderColor: theme.danger + '25' }}>
            <LogOut size={18} color={theme.danger} />
          </TouchableOpacity>
        </View>
      </View>

      {(!isOnline || pendingOfflineCount > 0) && (
        <View style={{ backgroundColor: theme.warning + '18', borderBottomWidth: 1, borderBottomColor: theme.warning + '35', paddingHorizontal: 20, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <WifiOff size={14} color={theme.warning} />
          <Text style={{ fontSize: 12, fontWeight: '700', color: theme.warning, fontFamily: 'FjallaOne_400Regular', flex: 1 }}>
            {!isOnline
              ? `Offline mode — new entries will auto-sync${pendingOfflineCount > 0 ? ` (${pendingOfflineCount} pending)` : ''}.`
              : `${pendingOfflineCount} offline change${pendingOfflineCount > 1 ? 's' : ''} syncing...`}
          </Text>
        </View>
      )}

      {loading ? (
        <View style={{ flex: 1, padding: 20 }}>

          <View style={{ backgroundColor: theme.card, borderRadius: 20, height: 120, marginBottom: 20, opacity: 0.5 }} />
          <View style={{ backgroundColor: theme.card, borderRadius: 16, height: 80, marginBottom: 20, opacity: 0.5 }} />
          <View style={{ backgroundColor: theme.card, borderRadius: 22, height: 200, opacity: 0.5 }} />
        </View>
      ) : !hasLoadedData ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: theme.danger + '15', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
            <WifiOff size={28} color={theme.danger} />
          </View>
          <Text style={{ fontSize: 18, fontWeight: '800', color: theme.ink, marginBottom: 8, textAlign: 'center', fontFamily: 'FjallaOne_400Regular' }}>
            Couldn't load room data
          </Text>
          <Text style={{ fontSize: 13, color: theme.muted, textAlign: 'center', lineHeight: 20, marginBottom: 24, fontFamily: 'FjallaOne_400Regular' }}>
            {loadError || 'Unable to reach the database right now.'}
          </Text>
          <TouchableOpacity
            onPress={() => {
              setLoading(true);
              fetchRoomData().then((ok) => {
                if (ok) subscribeRealtime();
              });
            }}
            activeOpacity={0.85}
            style={{ borderRadius: 14, overflow: 'hidden' }}
          >
            <LinearGradient
              colors={theme.primaryGradient}
              start={Gradients.diagonal.start}
              end={Gradients.diagonal.end}
              style={{ paddingHorizontal: 22, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}
            >
              <RefreshCw size={16} color="#fff" />
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14, fontFamily: 'FjallaOne_400Regular' }}>Retry</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 20, paddingBottom: 120 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        >

          <View style={{
            backgroundColor: (syncing && entries.length === 0)
              ? theme.card
              : myBalance >= 0
                ? theme.success + '14'
                : theme.danger + '14',
            borderRadius: 20, padding: 20, marginBottom: 20,
            borderWidth: 1.5,
            borderColor: (syncing && entries.length === 0)
              ? theme.border
              : myBalance >= 0 ? theme.success + '35' : theme.danger + '35',
          }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: theme.muted, textTransform: 'uppercase', letterSpacing: 1.5, fontFamily: 'FjallaOne_400Regular'}}>
                Your Balance
              </Text>
              {entries.some(e => !e.isPaid) && (
                <TouchableOpacity onPress={settleAllPending} style={{ backgroundColor: theme.success + '20', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: theme.success, fontFamily: 'FjallaOne_400Regular' }}>Settle All</Text>
                </TouchableOpacity>
              )}
            </View>
            {syncing && entries.length === 0 ? (
              <View>
                <Text style={{ fontSize: 20, fontWeight: '900', color: theme.primary , fontFamily: 'FjallaOne_400Regular'}}>Checking latest balance...</Text>
                <Text style={{ fontSize: 13, color: theme.muted, fontWeight: '600', marginTop: 4 , fontFamily: 'FjallaOne_400Regular'}}>Syncing with database</Text>
              </View>
            ) : myBalance === 0 ? (
              <View>
                <Text style={{ fontSize: 24, fontWeight: '900', color: theme.success , fontFamily: 'FjallaOne_400Regular'}}>All Settled!</Text>
                <Text style={{ fontSize: 14, color: theme.muted, fontWeight: '600', marginTop: 4 , fontFamily: 'FjallaOne_400Regular'}}>No pending dues</Text>
              </View>
            ) : myBalance > 0 ? (
              <View>
                <Text style={{ fontSize: 24, fontWeight: '900', color: theme.success, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}>₹{absBalance.toLocaleString('en-IN')}</Text>
                <Text style={{ fontSize: 14, color: theme.success, fontWeight: '700', marginTop: 4 , fontFamily: 'FjallaOne_400Regular'}}>You will receive (Take)</Text>
              </View>
            ) : (
              <View>
                <Text style={{ fontSize: 24, fontWeight: '900', color: theme.danger, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}>₹{absBalance.toLocaleString('en-IN')}</Text>
                <Text style={{ fontSize: 14, color: theme.danger, fontWeight: '700', marginTop: 4 , fontFamily: 'FjallaOne_400Regular'}}>You have to give (Pay)</Text>
              </View>
            )}
          </View>

          <View style={{ backgroundColor: theme.card, borderRadius: 16, padding: 14, marginBottom: 20, borderWidth: 1, borderColor: theme.border }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Users size={16} color={theme.primary} />
              <Text style={{ fontSize: 14, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>Members ({memberList.length})</Text>
              <View style={{ flex: 1 }} />
              <TouchableOpacity
                onPress={() => {
                  setLinkingMember(null);
                  setShowAddMemberModal(true);
                }}
                activeOpacity={0.75}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: theme.primary + '18', borderWidth: 1, borderColor: theme.primary + '35' }}
              >
                <UserPlus size={12} color={theme.primary} />
                <Text style={{ fontSize: 11, fontWeight: '800', color: theme.primary, fontFamily: 'FjallaOne_400Regular' }}>Add</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={copyCode} activeOpacity={0.7} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: theme.primary + '12' }}>
                <Copy size={12} color={theme.primary} />
                <Text style={{ fontSize: 11, fontWeight: '800', color: theme.primary, fontFamily: 'FjallaOne_400Regular' }}>{roomCode}</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {memberList.map(([id, m]) => {
                const isMe = id === myMemberId;
                const statusBadge = m.userProfileId ? 'SYNCED' : m.phone ? 'PENDING' : 'GUEST';
                const statusColor = m.userProfileId ? theme.success : m.phone ? theme.warning : theme.muted;
                const canLinkPhone = !isMe && !m.phone;
                return (
                  <TouchableOpacity
                    key={id}
                    disabled={!canLinkPhone}
                    activeOpacity={canLinkPhone ? 0.7 : 1}
                    onPress={() => {
                      if (canLinkPhone) {
                        setLinkingMember({ id, data: m });
                        setShowAddMemberModal(true);
                      }
                    }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: isMe ? theme.primary + '15' : theme.surface, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, borderWidth: 1, borderColor: isMe ? theme.primary + '30' : theme.border }}
                  >
                    <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: isMe ? theme.primary : theme.success, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontSize: 10, fontWeight: '900', color: '#fff', fontFamily: 'FjallaOne_400Regular' }}>{(m.name || 'U').charAt(0).toUpperCase()}</Text>
                    </View>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: isMe ? theme.primary : theme.ink, fontFamily: 'FjallaOne_400Regular' }}>{m.name || 'Unknown'}{isMe ? ' (You)' : ''}</Text>
                    {!isMe && (
                      <View style={{ backgroundColor: statusColor + '18', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 6 }}>
                        <Text style={{ fontSize: 8, fontWeight: '800', color: statusColor }}>{statusBadge}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <Text style={{ fontSize: 16, fontWeight: '900', color: theme.ink , fontFamily: 'FjallaOne_400Regular'}}>Entries</Text>
            <Text style={{ fontSize: 12, fontWeight: '700', color: theme.muted , fontFamily: 'FjallaOne_400Regular'}}>Long press to manage</Text>
          </View>

          {entries.length === 0 ? (
            <View style={{ backgroundColor: theme.card, borderRadius: 22, padding: 40, alignItems: 'center', borderWidth: 1, borderColor: theme.border, borderStyle: 'dashed' }}>
              <Receipt size={36} color={theme.primary} style={{ marginBottom: 12 }} />
              <Text style={{ fontSize: 16, fontWeight: '800', color: theme.ink, marginBottom: 6 , fontFamily: 'FjallaOne_400Regular'}}>No entries yet</Text>
              <Text style={{ fontSize: 13, color: theme.muted, textAlign: 'center', lineHeight: 20 , fontFamily: 'FjallaOne_400Regular'}}>Tap + to add who paid for what</Text>
            </View>
          ) : (
            <View style={{ backgroundColor: theme.card, borderRadius: 22, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' }}>
              {entries.map((entry, i) => {
                const isMe = entry.paidByMemberId === myMemberId;
                const isPaid = !!entry.isPaid;
                const entryColor = isMe ? theme.success : theme.danger;
                return (
                  <TouchableOpacity
                    key={entry.id}
                    onPress={() => togglePaid(entry)}
                    onLongPress={() => handleEntryAction(entry)}
                    delayLongPress={350}
                    activeOpacity={0.7}
                    style={{
                      flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14,
                      borderBottomWidth: i < entries.length - 1 ? 1 : 0, borderBottomColor: theme.border,
                      opacity: isPaid ? 0.45 : 1,
                    }}>
                    <View style={{ marginRight: 12 }}>
                      {isPaid ? <CheckCircle size={22} color={theme.success} /> : <Circle size={22} color={theme.border} />}
                    </View>
                    <View style={{ width: 40, height: 40, borderRadius: 20, marginRight: 12, backgroundColor: entryColor + '15', alignItems: 'center', justifyContent: 'center' }}>
                      {isMe ? <ArrowUpRight size={18} color={entryColor} strokeWidth={2.5} /> : <ArrowDownLeft size={18} color={entryColor} strokeWidth={2.5} />}
                    </View>
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text style={{ fontSize: 15, fontWeight: '700', color: theme.ink, marginBottom: 3, textDecorationLine: isPaid ? 'line-through' : 'none' , fontFamily: 'FjallaOne_400Regular'}} numberOfLines={1}>{entry.description}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={{ backgroundColor: entryColor + '15', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 }}>
                          <Text style={{ fontSize: 10, fontWeight: '800', color: entryColor, textTransform: 'uppercase' , fontFamily: 'FjallaOne_400Regular'}}>
                            {entry.paidByName} paid
                          </Text>
                        </View>
                        <Text style={{ fontSize: 11, fontWeight: '600', color: theme.muted , fontFamily: 'FjallaOne_400Regular'}}>
                          {new Date(entry.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                        </Text>
                      </View>
                    </View>
                    <Text style={{ fontSize: 16, fontWeight: '900', color: entryColor, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}>₹{entry.amount.toLocaleString('en-IN')}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
          <View style={{ height: 24 }} />
        </ScrollView>
      )}

      <TouchableOpacity onPress={openAddModal} activeOpacity={0.85} style={{
        position: 'absolute', bottom: 32, right: 20,
        width: 56, height: 56, borderRadius: 28,
        alignItems: 'center', justifyContent: 'center',
        shadowColor: theme.primary, shadowOpacity: 0.5, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 12,
        overflow: 'hidden'
      }}>
        <LinearGradient
          colors={isOnline ? theme.primaryGradient : [theme.muted, theme.muted]}
          start={Gradients.diagonal.start}
          end={Gradients.diagonal.end}
          style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}
        >
          <Plus size={28} color="#fff" strokeWidth={3} />
        </LinearGradient>
      </TouchableOpacity>

      <Modal visible={showModal} animationType="slide" transparent>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: theme.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, minHeight: 380 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
              <Text style={{ fontSize: 20, fontWeight: '700', color: theme.ink , fontFamily: 'FjallaOne_400Regular'}}>{editingId ? 'Edit Entry' : 'Add Entry'}</Text>
              <TouchableOpacity onPress={() => setShowModal(false)}><X size={24} color={theme.muted} /></TouchableOpacity>
            </View>

            <Text style={{ color: theme.muted, fontWeight: '700', marginBottom: 8, fontSize: 13 , fontFamily: 'FjallaOne_400Regular'}}>What was it for?</Text>
            <TextInput
              style={{ backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, color: theme.ink, fontSize: 16, marginBottom: 16, fontWeight: '600' }}
              placeholder="e.g. Groceries, Electricity"
              placeholderTextColor={theme.muted}
              value={formDesc}
              onChangeText={setFormDesc}
            />

            <Text style={{ color: theme.muted, fontWeight: '700', marginBottom: 8, fontSize: 13 , fontFamily: 'FjallaOne_400Regular'}}>Amount (₹)</Text>
            <TextInput
              style={{ backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, color: theme.success, fontSize: 24, fontWeight: '900', marginBottom: 16, fontVariant: ['tabular-nums'] }}
              placeholder="0"
              placeholderTextColor={theme.muted + '50'}
              keyboardType="numeric"
              value={formAmount}
              onChangeText={setFormAmount}
            />

            <Text style={{ color: theme.muted, fontWeight: '700', marginBottom: 8, fontSize: 13 , fontFamily: 'FjallaOne_400Regular'}}>Date (YYYY-MM-DD)</Text>
            <TextInput
              style={{ backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, color: theme.ink, fontSize: 16, marginBottom: 10, fontWeight: '600' }}
              placeholder="2026-07-21"
              placeholderTextColor={theme.muted}
              value={formDate}
              onChangeText={setFormDate}
            />
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 24, flexWrap: 'wrap' }}>
              {[{ label: 'Today', offset: 0 }, { label: 'Yesterday', offset: -1 }, { label: '2 days ago', offset: -2 }].map(({ label, offset }) => {
                const d = new Date(); d.setDate(d.getDate() + offset);
                const val = d.toISOString().split('T')[0];
                return (
                  <TouchableOpacity key={label} onPress={() => setFormDate(val)} activeOpacity={0.7}
                    style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 18, borderWidth: 1.5, borderColor: formDate === val ? theme.primary : theme.border, backgroundColor: formDate === val ? theme.primary + '15' : theme.surface }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: formDate === val ? theme.primary : theme.muted , fontFamily: 'FjallaOne_400Regular'}}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity onPress={saveEntry} activeOpacity={0.85}
              style={{ borderRadius: 18, overflow: 'hidden' }}>
              <LinearGradient
                colors={theme.primaryGradient}
                start={Gradients.diagonal.start}
                end={Gradients.diagonal.end}
                style={{ padding: 18, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}
              >
                <Check size={22} color="#fff" strokeWidth={3} />
                <Text style={{ color: '#fff', fontSize: 16, fontWeight: '900' , fontFamily: 'FjallaOne_400Regular'}}>{editingId ? 'Save Changes' : 'Add Entry'}</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>
      <AddCloudMemberModal
        visible={showAddMemberModal}
        title={linkingMember ? `Link Number for ${linkingMember.data.name}` : 'Add Room Member'}
        submitLabel={linkingMember ? 'Save & Link' : 'Add Member'}
        initialName={linkingMember?.data.name || ''}
        initialPhone={linkingMember?.data.phone || ''}
        onClose={() => {
          setShowAddMemberModal(false);
          setLinkingMember(null);
        }}
        onSubmit={handleSaveMember}
      />
    </View>
  );
}
