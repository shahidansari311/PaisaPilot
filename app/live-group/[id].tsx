import { View, Text, TouchableOpacity, ScrollView, TextInput, Modal, KeyboardAvoidingView, Platform, RefreshControl, ActivityIndicator } from 'react-native';
import { CustomAlert as Alert } from '../../utils/alert';
import { useLocalSearchParams, router } from 'expo-router';
import { useAppTheme } from '../../store/useThemeStore';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, UserPlus, Receipt, Trash2, Edit2, Check, X, Users, ChevronDown, Share, Cloud, LogOut, WifiOff, Wifi, RefreshCw, FileText } from 'lucide-react-native';
import { supabase } from '../../config/supabaseConfig';
import { LiveSplitGroup, LiveSplitMember, LiveSplitExpense } from '../../types/database';
import { useLiveSplitStore } from '../../store/useLiveSplitStore';
import { useProfileStore } from '../../store/useProfileStore';
import * as Linking from 'expo-linking';
import { isInternetReachable } from '../../utils/network';
import { calculateGroupMemberBalances, calculateGroupSettlements } from '../../utils/splitCalculator';
import { exportLiveGroupPDF } from '../../utils/export';
import { PendingSettlement, SettleUpModal } from '../../components/SettleUpModal';
import { AddCloudMemberModal, AddCloudMemberResult } from '../../components/AddCloudMemberModal';
import { animateLayout } from '../../utils/animations';

export default function LiveGroupDetails() {
  const { id } = useLocalSearchParams();
  const roomCode = id as string;
  const { theme } = useAppTheme();
  const accentColor = theme.primary;

  const { getGroupById, removeGroup, getCachedGroup, setCachedGroup, loadCache, loadGroups, loaded: groupsLoaded } = useLiveSplitStore();
  const { profile } = useProfileStore();
  const localInfo = getGroupById(roomCode);

  const [group, setGroup] = useState<LiveSplitGroup | null>(null);
  const [participants, setParticipants] = useState<LiveSplitMember[]>([]);
  const [expenses, setExpenses] = useState<LiveSplitExpense[]>([]);
  const [expandedExpenseId, setExpandedExpenseId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [hasLoadedData, setHasLoadedData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [lastSynced, setLastSynced] = useState<string | null>(null);
  const [simplifyDebts, setSimplifyDebts] = useState(true);
  const [settleModal, setSettleModal] = useState<{ visible: boolean; fromId?: string; toId?: string; amount?: number }>({ visible: false });

  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expAmount, setExpAmount] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [expPayerId, setExpPayerId] = useState('');
  const [includedMembers, setIncludedMembers] = useState<string[]>([]);
  const [savingExpense, setSavingExpense] = useState(false);

  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [linkingMember, setLinkingMember] = useState<LiveSplitMember | null>(null);

  const myMemberId = localInfo?.myMemberId || '';
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const isMountedRef = useRef(true);
  const fetchSeqRef = useRef(0);
  const hasLoadedDataRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  useEffect(() => {
    if (!groupsLoaded) loadGroups();
  }, [groupsLoaded, loadGroups]);

  const fetchData = useCallback(async () => {
    if (!roomCode) return false;
    const seq = ++fetchSeqRef.current;
    if (isMountedRef.current) {
      setSyncing(true);
      setLoadError(null);
    }
    try {
      const [groupRes, partsRes, expsRes] = await Promise.all([
        supabase.from('live_split_groups').select('*').eq('id', roomCode).single(),
        supabase.from('live_split_members').select('*').eq('group_id', roomCode),
        supabase.from('live_split_expenses').select('*').eq('group_id', roomCode).order('created_at', { ascending: false }),
      ]);

      if (!isMountedRef.current || seq !== fetchSeqRef.current) return false;

      if (partsRes.error || expsRes.error || !partsRes.data || !expsRes.data) {
        throw partsRes.error || expsRes.error || new Error('Incomplete live group data received');
      }

      if (groupRes.data) setGroup(groupRes.data);
      const partList = partsRes.data;
      const expList = expsRes.data;
      setParticipants(partList);
      setExpenses(expList);

      const now = new Date().toISOString();
      setLastSynced(now);
      setIsOnline(true);
      hasLoadedDataRef.current = true;
      setHasLoadedData(true);
      setLoadError(null);

      await setCachedGroup(roomCode, {
        groupName: groupRes.data?.name || localInfo?.groupName || '',
        participants: partList,
        expenses: expList,
        lastSynced: now,
      });
      return true;
    } catch (e) {
      console.error(e);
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
  }, [roomCode, localInfo?.groupName, setCachedGroup]);

  const subscribeRealtime = useCallback(() => {
    if (!roomCode || channelRef.current) return;
    const channel = supabase.channel(`live_room_${roomCode}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_split_members', filter: `group_id=eq.${roomCode}` }, () => fetchData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_split_expenses', filter: `group_id=eq.${roomCode}` }, () => fetchData())
      .subscribe();
    channelRef.current = channel;
  }, [roomCode, fetchData]);

  useEffect(() => {
    if (!roomCode) return;
    let cancelled = false;

    const init = async () => {
      await loadCache();
      if (cancelled) return;
      const cached = getCachedGroup(roomCode);
      const validCache = Boolean(cached && cached.participants && cached.expenses && (cached.expenses.length === 0 || cached.participants.length > 0));
      if (validCache && cached) {
        setParticipants(cached.participants);
        setExpenses(cached.expenses);
        setLastSynced(cached.lastSynced || null);
        hasLoadedDataRef.current = true;
        setHasLoadedData(true);
        setLoading(false);
      }

      const ok = await fetchData();
      if (cancelled) return;
      if (ok) {
        subscribeRealtime();
      } else {
        const online = await isInternetReachable();
        if (!cancelled) {
          setIsOnline(online);
          if (online) subscribeRealtime();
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
  }, [roomCode, loadCache, getCachedGroup, fetchData, subscribeRealtime]);

  useEffect(() => {
    const interval = setInterval(async () => {
      const online = await isInternetReachable();
      if (!isMountedRef.current) return;
      if (online && (!isOnline || !hasLoadedDataRef.current)) {
        setIsOnline(true);
        const ok = await fetchData();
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
  }, [isOnline, fetchData, subscribeRealtime]);

  const onRefresh = async () => {
    setRefreshing(true);
    const ok = await fetchData();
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

  const activeParticipants = useMemo(
    () => participants.filter((p) => !p.left_at),
    [participants]
  );

  const { sharesByExpenseId, memberBalances, settlements } = useMemo(() => {
    const sharesMap: Record<string, { participantId: string; owedAmount: number }[]> = {};
    for (const exp of expenses) {
      const included = exp.split_between_ids || [];
      if (included.length === 0) continue;
      const perHead = Number(exp.total_amount) / included.length;
      sharesMap[exp.id] = included.map((pid) => ({ participantId: pid, owedAmount: perHead }));
    }
    const cleanParts = participants.map((p) => ({
      id: p.id,
      name: p.left_at ? `${p.name} (Left)` : p.name,
    }));
    const cleanExps = expenses.map((e) => ({
      id: e.id,
      paidBy: e.paid_by_member_id,
      totalAmount: Number(e.total_amount),
    }));
    return {
      sharesByExpenseId: sharesMap,
      memberBalances: calculateGroupMemberBalances(cleanParts, cleanExps, sharesMap),
      settlements: calculateGroupSettlements(cleanParts, cleanExps, sharesMap, simplifyDebts),
    };
  }, [participants, expenses, simplifyDebts]);

  const handleShareWhatsApp = () => {
    const gName = group?.name || localInfo?.groupName || 'Live Group';
    let msg = `Join my Live Split Group "${gName}" on PaisaPilot!\n\nCode: *${roomCode}*\nLink: paisapilot://join-live-group?code=${roomCode}`;
    if (settlements.length > 0) {
      msg += `\n\n*Current Settlements:*\n`;
      settlements.forEach((s) => {
        msg += `• ${s.from} owes ${s.to} ₹${s.amount.toFixed(2)}\n`;
      });
    }
    const url = `whatsapp://send?text=${encodeURIComponent(msg)}`;
    Linking.canOpenURL(url).then(supported => {
      if (supported) Linking.openURL(url);
      else Alert.alert('Error', 'WhatsApp is not installed on this device');
    });
  };

  const handleExportPDF = async () => {
    try {
      await exportLiveGroupPDF(group?.name || localInfo?.groupName || 'Live Group', participants, expenses);
    } catch (e: any) {
      Alert.alert('Export Failed', e?.message || 'Failed to generate PDF report');
    }
  };

  const saveSettlement = async (transfers: PendingSettlement[]) => {
    if (transfers.length === 0) return;
    const online = await isInternetReachable();
    if (!online) { Alert.alert("You're Offline", 'Connect to the internet to record settlements.'); return; }
    try {
      const rows = transfers.map((t) => {
        const fromName = participants.find(p => p.id === t.fromId)?.name || 'Someone';
        const toName = participants.find(p => p.id === t.toId)?.name || 'Someone';
        return {
          group_id: roomCode,
          paid_by_member_id: t.fromId,
          total_amount: t.amount,
          description: `Settlement: ${fromName} → ${toName}`,
          split_between_ids: [t.toId],
        };
      });
      const { error } = await supabase.from('live_split_expenses').insert(rows);
      if (error) throw error;
      fetchData();
    } catch {
      Alert.alert('Error', 'Failed to record settlement.');
    }
  };

  const settleAllDebts = () => {
    if (settlements.length === 0) return;
    Alert.alert('Settle All Debts?', `Record ${settlements.length} settlement payment${settlements.length > 1 ? 's' : ''} to clear the group?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Settle All',
        onPress: async () => {
          const online = await isInternetReachable();
          if (!online) { Alert.alert("You're Offline", 'Connect to the internet to settle all.'); return; }
          try {
            const rows = settlements.map((s) => ({
              group_id: roomCode,
              paid_by_member_id: s.fromId,
              total_amount: s.amount,
              description: `Settlement: ${s.from} → ${s.to}`,
              split_between_ids: [s.toId],
            }));
            const { error } = await supabase.from('live_split_expenses').insert(rows);
            if (error) throw error;
            fetchData();
          } catch {
            Alert.alert('Error', 'Failed to settle all debts.');
          }
        },
      },
    ]);
  };

  const handleSaveMember = async ({ name, phone, matchedProfile }: AddCloudMemberResult) => {
    const online = await isInternetReachable();
    if (!online) {
      throw new Error('Connect to the internet to add or update members.');
    }

    if (phone) {
      const duplicate = participants.find(
        (p) => p.phone === phone && !p.left_at && p.id !== linkingMember?.id
      );
      if (duplicate) {
        throw new Error(`${duplicate.name} is already in this group with this mobile number.`);
      }
    }

    if (linkingMember) {
      const { error } = await supabase
        .from('live_split_members')
        .update({
          name,
          phone,
          user_profile_id: matchedProfile?.id || null,
        })
        .eq('id', linkingMember.id);
      if (error) throw error;
      setLinkingMember(null);
      await fetchData();
      return;
    }

    // Reactivate a member who previously left with the same phone number
    if (phone) {
      const prevLeft = participants.find((p) => p.phone === phone && p.left_at);
      if (prevLeft) {
        const { error } = await supabase
          .from('live_split_members')
          .update({
            name,
            left_at: null,
            user_profile_id: matchedProfile?.id || prevLeft.user_profile_id || null,
            added_by_profile_id: profile?.id || null,
          })
          .eq('id', prevLeft.id);
        if (error) throw error;
        await fetchData();
        Alert.alert('Re-added!', `${name} has been added back to the group.`);
        return;
      }
    }

    const { error } = await supabase.from('live_split_members').insert({
      group_id: roomCode,
      name,
      phone,
      user_profile_id: matchedProfile?.id || null,
      added_by_profile_id: profile?.id || null,
    });
    if (error) throw error;
    await fetchData();

    if (matchedProfile) {
      Alert.alert(
        'Added Automatically!',
        `${matchedProfile.name} was found on PaisaPilot — this group will appear in their app automatically.`
      );
    } else if (phone) {
      Alert.alert(
        'Member Added',
        `${name} was added with their mobile number. They will be linked automatically once they save this number in PaisaPilot.`
      );
    }
  };

  const leaveGroup = () => {
    const myBal = memberBalances[myMemberId] || 0;
    const warningText =
      Math.abs(myBal) > 0.01
        ? `You currently ${myBal > 0 ? `are owed ₹${myBal.toFixed(2)}` : `owe ₹${Math.abs(myBal).toFixed(2)}`} in this group. Leave anyway?`
        : 'Are you sure you want to leave this group?';

    Alert.alert('Leave Group', warningText, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: async () => {
        const online = await isInternetReachable();
        if (!online) { Alert.alert('You\'re Offline', 'Connect to the internet to leave the group.'); return; }
        try {
          const hasExpenseHistory = expenses.some(
            (e) => e.paid_by_member_id === myMemberId || (e.split_between_ids || []).includes(myMemberId)
          );
          if (hasExpenseHistory) {
            const { error } = await supabase
              .from('live_split_members')
              .update({ left_at: new Date().toISOString() })
              .eq('id', myMemberId);
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from('live_split_members')
              .delete()
              .eq('id', myMemberId);
            if (error) throw error;
          }
          await removeGroup(roomCode);
          router.back();
        } catch (e) {
          Alert.alert('Error', 'Failed to leave group');
        }
      }}
    ]);
  };

  const openAddExpense = async () => {
    const online = await isInternetReachable();
    if (!online) {
      Alert.alert('You\'re Offline', 'Connect to the internet to add expenses.');
      return;
    }
    setEditingExpenseId(null);
    setExpAmount('');
    setExpDesc('');
    setExpPayerId(myMemberId);
    setIncludedMembers(activeParticipants.map(p => p.id));
    setShowExpenseModal(true);
  };

  const addExpense = async () => {
    const online = await isInternetReachable();
    if (!online) {
      Alert.alert('You\'re Offline', 'Connect to the internet to save expenses.');
      return;
    }

    const amt = parseFloat(expAmount);
    if (!amt || amt <= 0 || !expDesc.trim() || !expPayerId) { Alert.alert('Error', 'Please fill all fields'); return; }
    if (includedMembers.length === 0) { Alert.alert('Wait!', 'At least one member must be included in the split.'); return; }

    setSavingExpense(true);
    try {
      if (editingExpenseId) {
        const { error } = await supabase.from('live_split_expenses').update({
          paid_by_member_id: expPayerId,
          total_amount: amt,
          description: expDesc.trim(),
          split_between_ids: includedMembers
        }).eq('id', editingExpenseId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('live_split_expenses').insert({
          group_id: roomCode,
          paid_by_member_id: expPayerId,
          total_amount: amt,
          description: expDesc.trim(),
          split_between_ids: includedMembers
        });
        if (error) throw error;
      }

      setShowExpenseModal(false); setExpAmount(''); setExpDesc(''); setExpPayerId(''); setEditingExpenseId(null); setIncludedMembers([]);
      fetchData();
    } catch (e) {
      Alert.alert('Error', 'Failed to save expense');
    } finally {
      setSavingExpense(false);
    }
  };

  const handleExpenseAction = (exp: LiveSplitExpense) => {
    Alert.alert('Expense Actions', exp.description, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Edit', onPress: () => {
          setEditingExpenseId(exp.id);
          setExpAmount(exp.total_amount.toString());
          setExpDesc(exp.description);
          setExpPayerId(exp.paid_by_member_id);
          setIncludedMembers(exp.split_between_ids || []);
          setShowExpenseModal(true);
      }},
      { text: 'Delete', style: 'destructive', onPress: () => deleteExpense(exp.id) }
    ]);
  };

  const deleteExpense = (expId: string) => {
    Alert.alert('Delete Expense', 'This will remove the expense for everyone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
          const online = await isInternetReachable();
          if (!online) { Alert.alert('You\'re Offline', 'Connect to the internet to delete expenses.'); return; }
          try {
            const { error } = await supabase.from('live_split_expenses').delete().eq('id', expId);
            if (error) throw error;
            fetchData();
          } catch { Alert.alert('Error', 'Failed to delete expense'); }
      }}
    ]);
  };

  const formatSyncTime = (iso: string | null) => {
    if (!iso) return null;
    const d = new Date(iso);
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  };

  if (!groupsLoaded) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={accentColor} />
      </View>
    );
  }

  if (!localInfo) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>Group not found locally.</Text>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 20, padding: 10, backgroundColor: accentColor, borderRadius: 10 }}>
          <Text style={{ color: '#fff', fontFamily: 'FjallaOne_400Regular' }}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 56, paddingBottom: 16, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
          <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ marginRight: 12, padding: 4 }}>
            <ArrowLeft size={22} color={theme.ink} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }} numberOfLines={1}>{group?.name || localInfo?.groupName || 'Loading...'}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
              {syncing ? (
                <>
                  <ActivityIndicator size="small" color={theme.primary} style={{ transform: [{ scale: 0.65 }] }} />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: theme.primary, fontFamily: 'FjallaOne_400Regular' }}>Syncing...</Text>
                </>
              ) : isOnline ? (
                <>
                  <Wifi size={12} color={theme.primary} />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: theme.primary, fontFamily: 'FjallaOne_400Regular' }}>{roomCode}</Text>
                </>
              ) : (
                <>
                  <WifiOff size={12} color={theme.danger} />
                  <Text style={{ fontSize: 12, fontWeight: '700', color: theme.danger, fontFamily: 'FjallaOne_400Regular' }}>Offline</Text>
                  {lastSynced && (
                    <Text style={{ fontSize: 11, color: theme.muted, fontFamily: 'FjallaOne_400Regular' }}>• cached {formatSyncTime(lastSynced)}</Text>
                  )}
                </>
              )}
            </View>
          </View>
        </View>
        <TouchableOpacity onPress={handleExportPDF} activeOpacity={0.7} style={{ padding: 8, backgroundColor: accentColor + '18', borderRadius: 20, marginRight: 8 }}>
          <FileText size={18} color={accentColor} />
        </TouchableOpacity>
        <TouchableOpacity onPress={handleShareWhatsApp} activeOpacity={0.7} style={{ padding: 8, backgroundColor: '#25D366' + '20', borderRadius: 20, marginRight: 8 }}>
          <Share size={18} color="#25D366" />
        </TouchableOpacity>
        <TouchableOpacity onPress={leaveGroup} activeOpacity={0.7} style={{ padding: 8, backgroundColor: theme.danger + '15', borderRadius: 20 }}>
          <LogOut size={18} color={theme.danger} />
        </TouchableOpacity>
      </View>

      {!isOnline && (
        <View style={{ backgroundColor: theme.danger + '15', borderBottomWidth: 1, borderBottomColor: theme.danger + '30', paddingHorizontal: 20, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <WifiOff size={14} color={theme.danger} />
          <Text style={{ fontSize: 12, fontWeight: '700', color: theme.danger, fontFamily: 'FjallaOne_400Regular', flex: 1 }}>
            You're offline — showing cached data. Writes are disabled.
          </Text>
        </View>
      )}

      {loading ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color={accentColor} />
        </View>
      ) : !hasLoadedData ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
          <WifiOff size={32} color={theme.danger} />
          <Text style={{ fontSize: 18, fontWeight: '800', color: theme.ink, marginTop: 14, marginBottom: 8, textAlign: 'center', fontFamily: 'FjallaOne_400Regular' }}>
            Couldn't load group data
          </Text>
          <Text style={{ fontSize: 13, color: theme.muted, textAlign: 'center', lineHeight: 20, marginBottom: 20, fontFamily: 'FjallaOne_400Regular' }}>
            {loadError || 'Unable to reach the database right now.'}
          </Text>
          <TouchableOpacity
            onPress={() => {
              setLoading(true);
              fetchData().then((ok) => { if (ok) subscribeRealtime(); });
            }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: accentColor, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 14 }}
          >
            <RefreshCw size={16} color="#fff" />
            <Text style={{ color: '#fff', fontWeight: '800', fontFamily: 'FjallaOne_400Regular' }}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}>

          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 20 }}>
            <TouchableOpacity onPress={openAddExpense} activeOpacity={0.8}
              style={{ flex: 1, backgroundColor: isOnline ? accentColor : theme.surface, paddingVertical: 13, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Receipt size={17} color={isOnline ? '#fff' : theme.muted} />
              <Text style={{ color: isOnline ? '#fff' : theme.muted, fontWeight: '800', fontSize: 13, fontFamily: 'Inter_700Bold' }}>Add Expense</Text>
            </TouchableOpacity>
            {participants.length >= 2 && (
              <TouchableOpacity onPress={() => setSettleModal({ visible: true, fromId: myMemberId })} activeOpacity={0.8}
                style={{ flex: 1, backgroundColor: theme.success + '18', paddingVertical: 13, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: theme.success + '40' }}>
                <Check size={17} color={theme.success} strokeWidth={2.5} />
                <Text style={{ color: theme.success, fontWeight: '800', fontSize: 13, fontFamily: 'Inter_700Bold' }}>Settle Payment</Text>
              </TouchableOpacity>
            )}
          </View>

          {settlements.length > 0 ? (
            <View style={{ backgroundColor: accentColor + '10', borderRadius: 24, padding: 20, borderWidth: 1, borderColor: accentColor + '40', marginBottom: 24 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Users size={18} color={accentColor} />
                  <Text style={{ fontSize: 13, fontWeight: '800', color: accentColor, textTransform: 'uppercase', letterSpacing: 1, fontFamily: 'FjallaOne_400Regular' }}>Who owes who?</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TouchableOpacity onPress={() => { animateLayout(); setSimplifyDebts((v) => !v); }} style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: accentColor + '20' }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: accentColor, fontFamily: 'FjallaOne_400Regular' }}>{simplifyDebts ? 'Simplified' : 'Direct'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={settleAllDebts} style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: theme.success + '20' }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: theme.success, fontFamily: 'FjallaOne_400Regular' }}>Settle All</Text>
                  </TouchableOpacity>
                </View>
              </View>
              {settlements.map((s, i) => {
                const isReceiving = s.to === localInfo.myName;
                const isPaying = s.from === localInfo.myName;
                const settleColor = isReceiving ? theme.success : isPaying ? theme.danger : theme.ink;
                return (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: i < settlements.length -1 ? 1 : 0, borderBottomColor: accentColor + '20' }}>
                  <Text style={{ flex: 1, fontSize: 15, fontWeight: '600', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>{isPaying ? 'You' : s.from} <Text style={{ color: theme.muted, fontWeight: '400', fontFamily: 'FjallaOne_400Regular' }}>give</Text> {isReceiving ? 'You' : s.to}</Text>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: settleColor, marginRight: 10, fontFamily: 'FjallaOne_400Regular' }}>₹{s.amount.toFixed(2)}</Text>
                  <TouchableOpacity onPress={() => setSettleModal({ visible: true, fromId: s.fromId, toId: s.toId, amount: s.amount })} style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: theme.success + '20' }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: theme.success, fontFamily: 'FjallaOne_400Regular' }}>Settle</Text>
                  </TouchableOpacity>
                </View>
                );
              })}
            </View>
          ) : expenses.length > 0 ? (
            <View style={{ backgroundColor: theme.success + '14', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: theme.success + '35', marginBottom: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: theme.success, fontFamily: 'FjallaOne_400Regular' }}>All settled up! 🎉</Text>
              {participants.length >= 2 && (
                <TouchableOpacity onPress={() => setSettleModal({ visible: true })} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: theme.success + '20' }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: theme.success }}>+ Settle Up</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ fontSize: 10, fontWeight: '600', color: theme.muted, letterSpacing: 1.5, textTransform: 'uppercase', fontFamily: 'FjallaOne_400Regular' }}>
              Participants ({activeParticipants.length})
            </Text>
            <TouchableOpacity
              onPress={() => {
                setLinkingMember(null);
                setShowAddMemberModal(true);
              }}
              activeOpacity={0.75}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: accentColor + '18', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, borderWidth: 1, borderColor: accentColor + '35' }}
            >
              <UserPlus size={14} color={accentColor} />
              <Text style={{ fontSize: 12, fontWeight: '800', color: accentColor, fontFamily: 'FjallaOne_400Regular' }}>Add</Text>
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 28 }}>
            {activeParticipants.length === 0 ? (
              <Text style={{ color: theme.muted, fontStyle: 'italic', fontSize: 13, fontFamily: 'FjallaOne_400Regular' }}>No participants yet.</Text>
            ) : (
              activeParticipants.map(p => {
                const bal = memberBalances[p.id] || 0;
                const balColor = bal > 0.01 ? theme.success : bal < -0.01 ? theme.danger : theme.muted;
                const isMe = p.id === myMemberId;
                const statusBadge = p.user_profile_id ? 'SYNCED' : p.phone ? 'PENDING' : 'GUEST';
                const statusColor = p.user_profile_id ? theme.success : p.phone ? theme.warning : theme.muted;
                const canLinkPhone = !isMe && !p.phone;
                return (
                  <TouchableOpacity
                    key={p.id}
                    disabled={!canLinkPhone}
                    activeOpacity={canLinkPhone ? 0.7 : 1}
                    onPress={() => {
                      if (canLinkPhone) {
                        setLinkingMember(p);
                        setShowAddMemberModal(true);
                      }
                    }}
                    style={{ backgroundColor: isMe ? accentColor + '18' : theme.surface, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: isMe ? accentColor + '40' : theme.border, flexDirection: 'row', alignItems: 'center', gap: 6 }}
                  >
                    <Text style={{ fontWeight: '600', color: isMe ? accentColor : theme.ink, fontSize: 13, fontFamily: 'FjallaOne_400Regular' }}>{p.name} {isMe && '(You)'}</Text>
                    {!isMe && (
                      <View style={{ backgroundColor: statusColor + '18', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 6 }}>
                        <Text style={{ fontSize: 8, fontWeight: '800', color: statusColor }}>{statusBadge}</Text>
                      </View>
                    )}
                    <Text style={{ fontSize: 11, fontWeight: '800', color: balColor }}>
                      {Math.abs(bal) < 0.01 ? '• Settled' : `${bal > 0 ? '+' : '-'}₹${Math.abs(bal).toFixed(0)}`}
                    </Text>
                  </TouchableOpacity>
                );
              })
            )}
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ fontSize: 10, fontWeight: '600', color: theme.muted, letterSpacing: 1.5, textTransform: 'uppercase', fontFamily: 'FjallaOne_400Regular' }}>Expenses</Text>
            <TouchableOpacity onPress={openAddExpense} activeOpacity={0.7}>
              <Receipt size={20} color={isOnline ? accentColor : theme.muted} />
            </TouchableOpacity>
          </View>

          <View style={{ backgroundColor: theme.card, borderRadius: 24, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' }}>
            {expenses.length === 0 ? (
              <View style={{ padding: 40, alignItems: 'center' }}>
                <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
                  <Receipt size={26} color={theme.muted} />
                </View>
                <Text style={{ fontSize: 15, fontWeight: '700', color: theme.ink, marginBottom: 6, fontFamily: 'FjallaOne_400Regular' }}>No expenses yet</Text>
                <Text style={{ color: theme.muted, textAlign: 'center', fontSize: 13, lineHeight: 20, fontFamily: 'FjallaOne_400Regular' }}>
                  Tap the receipt icon to add an expense.
                </Text>
              </View>
            ) : (
              expenses.map((exp, i) => {
                const payer = participants.find(p => p.id === exp.paid_by_member_id)?.name || 'Unknown';
                const isSettlement = exp.description.startsWith('Settlement:');
                return (
                  <TouchableOpacity key={exp.id} onPress={() => { animateLayout(); setExpandedExpenseId(expandedExpenseId === exp.id ? null : exp.id); }} onLongPress={() => handleExpenseAction(exp)} delayLongPress={300} activeOpacity={0.7}
                    style={{ padding: 16, borderBottomWidth: i < expenses.length -1 ? 1 : 0, borderBottomColor: theme.border }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                          <Text style={{ fontSize: 15, fontWeight: '700', color: isSettlement ? theme.success : theme.ink, fontFamily: 'FjallaOne_400Regular' }}>{exp.description}</Text>
                          {isSettlement && (
                            <View style={{ backgroundColor: theme.success + '20', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }}>
                              <Text style={{ fontSize: 9, fontWeight: '800', color: theme.success }}>SETTLEMENT</Text>
                            </View>
                          )}
                        </View>
                        <Text style={{ fontSize: 12, color: theme.muted, fontFamily: 'FjallaOne_400Regular' }}>Paid by {payer === localInfo.myName ? 'You' : payer}</Text>
                      </View>
                      <Text style={{ fontSize: 16, fontWeight: '800', color: isSettlement ? theme.success : theme.ink, fontFamily: 'FjallaOne_400Regular' }}>₹{exp.total_amount}</Text>
                    </View>

                    {expandedExpenseId === exp.id && (
                      <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.border + '50' }}>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: theme.muted, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1, fontFamily: 'FjallaOne_400Regular' }}>Split between</Text>
                        {exp.split_between_ids?.map(pId => {
                          const pName = participants.find(p => p.id === pId)?.name || 'Unknown';
                          const splitAmount = Number(exp.total_amount) / (exp.split_between_ids.length || 1);
                          return (
                            <View key={pId} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                              <Text style={{ fontSize: 14, color: theme.ink, fontWeight: '500', fontFamily: 'FjallaOne_400Regular' }}>{pName === localInfo.myName ? 'You' : pName}</Text>
                              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.muted, fontFamily: 'FjallaOne_400Regular' }}>₹{splitAmount.toFixed(2)}</Text>
                            </View>
                          );
                        })}
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })
            )}
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      )}

      <Modal visible={showExpenseModal} animationType="slide" transparent>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <TouchableOpacity activeOpacity={1} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }} onPress={() => setShowExpenseModal(false)}>
            <TouchableOpacity activeOpacity={1} style={{ backgroundColor: theme.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '90%' }}>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <Text style={{ fontSize: 20, fontWeight: '900', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>{editingExpenseId ? 'Edit Expense' : 'Add Expense'}</Text>
                <TouchableOpacity onPress={() => setShowExpenseModal(false)}>
                  <X size={24} color={theme.muted} />
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                <Text style={{ color: theme.muted, fontWeight: '600', marginBottom: 8, fontSize: 13, fontFamily: 'FjallaOne_400Regular' }}>What was it for?</Text>
                <TextInput style={{ backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, borderRadius: 18, padding: 14, color: theme.ink, fontSize: 16, marginBottom: 16, fontFamily: 'FjallaOne_400Regular' }}
                  placeholder="e.g. Dinner, Taxi" placeholderTextColor={theme.muted + '50'} value={expDesc} onChangeText={setExpDesc} />

                <Text style={{ color: theme.muted, fontWeight: '600', marginBottom: 8, fontSize: 13, fontFamily: 'FjallaOne_400Regular' }}>Amount (₹)</Text>
                <TextInput style={{ backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, borderRadius: 18, padding: 14, color: theme.ink, fontSize: 16, marginBottom: 16, fontFamily: 'FjallaOne_400Regular' }}
                  placeholder="0" placeholderTextColor={theme.muted + '50'} keyboardType="numeric" value={expAmount} onChangeText={setExpAmount} />

                <Text style={{ color: theme.muted, fontWeight: '600', marginBottom: 8, fontSize: 13, fontFamily: 'FjallaOne_400Regular' }}>Who paid?</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 20 }} keyboardShouldPersistTaps="handled">
                  {activeParticipants.map(p => {
                    const sel = expPayerId === p.id;
                    return (
                      <TouchableOpacity key={p.id} onPress={() => setExpPayerId(p.id)} activeOpacity={0.8}
                        style={{ backgroundColor: sel ? accentColor : theme.card, borderWidth: 1, borderColor: sel ? accentColor : theme.border, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 18, marginRight: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        {sel && <Check size={14} color="#fff" />}
                        <Text style={{ color: sel ? '#fff' : theme.ink, fontWeight: '600', fontFamily: 'FjallaOne_400Regular' }}>{p.id === myMemberId ? 'You' : p.name}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <Text style={{ color: theme.muted, fontWeight: '600', marginBottom: 8, fontSize: 13, fontFamily: 'FjallaOne_400Regular' }}>Split between (tap to exempt)</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 24 }}>
                  {activeParticipants.map(p => {
                    const included = includedMembers.includes(p.id);
                    return (
                      <TouchableOpacity key={p.id} onPress={() => {
                          if (included) setIncludedMembers(prev => prev.filter(id => id !== p.id));
                          else setIncludedMembers(prev => [...prev, p.id]);
                        }} activeOpacity={0.8}
                        style={{ backgroundColor: included ? accentColor + '15' : theme.card, borderWidth: 1, borderColor: included ? accentColor : theme.border, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={{ color: included ? accentColor : theme.muted, fontWeight: '700', fontSize: 13, textDecorationLine: included ? 'none' : 'line-through', fontFamily: 'FjallaOne_400Regular' }}>{p.id === myMemberId ? 'You' : p.name}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TouchableOpacity onPress={addExpense} disabled={savingExpense} activeOpacity={0.8}
                  style={{ backgroundColor: accentColor, padding: 18, borderRadius: 24, alignItems: 'center', marginBottom: 20 }}>
                  {savingExpense ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700', fontFamily: 'FjallaOne_400Regular' }}>{editingExpenseId ? 'Save Changes' : 'Split Equally'}</Text>
                  )}
                </TouchableOpacity>
                <View style={{ height: Platform.OS === 'ios' ? 40 : 0 }} />
              </ScrollView>

            </TouchableOpacity>
          </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>

      <SettleUpModal
        visible={settleModal.visible}
        participants={participants.map(p => ({ id: p.id, name: p.id === myMemberId ? `${p.name} (You)` : p.left_at ? `${p.name} (Left)` : p.name }))}
        expenses={expenses.map(e => ({ id: e.id, paidBy: e.paid_by_member_id, totalAmount: Number(e.total_amount) }))}
        sharesByExpenseId={sharesByExpenseId}
        initialFromId={settleModal.fromId}
        initialToId={settleModal.toId}
        initialAmount={settleModal.amount}
        onClose={() => setSettleModal({ visible: false })}
        onConfirm={saveSettlement}
      />

      <AddCloudMemberModal
        visible={showAddMemberModal}
        title={linkingMember ? `Link Number for ${linkingMember.name}` : 'Add Group Member'}
        submitLabel={linkingMember ? 'Save & Link' : 'Add Member'}
        initialName={linkingMember?.name || ''}
        initialPhone={linkingMember?.phone || ''}
        onClose={() => {
          setShowAddMemberModal(false);
          setLinkingMember(null);
        }}
        onSubmit={handleSaveMember}
      />
    </View>
  );
}
