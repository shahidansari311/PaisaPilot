import { View, Text, TouchableOpacity, ScrollView, TextInput, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowLeft, Plus, Repeat, Trash2, X, Check } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppTheme } from '../store/useThemeStore';
import { Gradients } from '../constants/Colors';
import { Subscription } from '../types/database';
import { CustomAlert as Alert } from '../utils/alert';
import { formatLocalTimestamp, getLocalDateString, isValidYmdDate } from '../utils/dateUtils';

export default function SubscriptionsScreen() {
  const { theme } = useAppTheme();
  const db = useSQLiteContext();
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [nextDate, setNextDate] = useState(getLocalDateString());

  const loadSubs = useCallback(async () => {
    try {
      const rows = await db.getAllAsync<Subscription>('SELECT * FROM subscriptions ORDER BY nextBillingDate ASC');
      setSubs(rows);
    } catch (e) {
      console.error(e);
    }
  }, [db]);

  useFocusEffect(useCallback(() => { loadSubs(); }, [loadSubs]));

  const createSub = async () => {
    const amt = parseFloat(amount);
    if (!name.trim()) { Alert.alert('Error', 'Name is required.'); return; }
    if (!amt || amt <= 0) { Alert.alert('Error', 'Enter a valid amount.'); return; }
    if (!isValidYmdDate(nextDate.trim())) { Alert.alert('Error', 'Use YYYY-MM-DD billing date.'); return; }
    try {
      await db.runAsync(
        'INSERT INTO subscriptions (id, name, amount, billingCycle, nextBillingDate, createdAt) VALUES (?, ?, ?, ?, ?, ?)',
        [`sub-${Date.now()}`, name.trim(), amt, cycle, nextDate.trim(), new Date().toISOString()]
      );
      setShowAdd(false);
      setName('');
      setAmount('');
      loadSubs();
    } catch {
      Alert.alert('Error', 'Failed to save subscription.');
    }
  };

  const logPayment = async (sub: Subscription) => {
    try {
      const now = new Date();
      const [y, m, d] = sub.nextBillingDate.split('-').map(Number);
      const next = new Date(y, m - 1, d);
      if (sub.billingCycle === 'monthly') next.setMonth(next.getMonth() + 1);
      else next.setFullYear(next.getFullYear() + 1);
      const nextStr = getLocalDateString(next);

      await db.withTransactionAsync(async () => {
        await db.runAsync(
          'INSERT INTO transactions (id, accountId, categoryId, amount, type, date, note, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [`tx-sub-${Date.now()}`, 'default-wallet', 'cat-bills', sub.amount, 'expense', formatLocalTimestamp(now), sub.name, now.toISOString()]
        );
        await db.runAsync('UPDATE subscriptions SET nextBillingDate = ? WHERE id = ?', [nextStr, sub.id]);
      });
      loadSubs();
      Alert.alert('Logged ✅', `Recorded ₹${sub.amount} for ${sub.name} and moved next due date to ${nextStr}.`);
    } catch {
      Alert.alert('Error', 'Failed to log payment.');
    }
  };

  const deleteSub = (sub: Subscription) => {
    Alert.alert('Delete Subscription?', `Remove "${sub.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await db.runAsync('DELETE FROM subscriptions WHERE id = ?', [sub.id]);
          loadSubs();
        },
      },
    ]);
  };

  const monthlyTotal = subs.reduce(
    (sum, s) => sum + (s.billingCycle === 'monthly' ? s.amount : s.amount / 12),
    0
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 56, paddingBottom: 16, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12, padding: 4 }}>
            <ArrowLeft size={22} color={theme.ink} />
          </TouchableOpacity>
          <View>
            <Text style={{ fontSize: 20, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>Bills & Subscriptions</Text>
            <Text style={{ fontSize: 12, color: theme.muted, fontFamily: 'Inter_400Regular' }}>~₹{Math.round(monthlyTotal).toLocaleString('en-IN')}/mo recurring</Text>
          </View>
        </View>
        <TouchableOpacity onPress={() => setShowAdd(true)} style={{ backgroundColor: theme.primary + '18', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Plus size={16} color={theme.primary} />
          <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 12, fontFamily: 'Inter_700Bold' }}>Add</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20 }}>
        {subs.length === 0 ? (
          <View style={{ backgroundColor: theme.card, borderRadius: 20, padding: 36, alignItems: 'center', borderWidth: 1, borderColor: theme.border, borderStyle: 'dashed' }}>
            <Repeat size={38} color={theme.primary} style={{ marginBottom: 12 }} />
            <Text style={{ fontSize: 17, fontWeight: '800', color: theme.ink, marginBottom: 6, fontFamily: 'FjallaOne_400Regular' }}>No recurring bills yet</Text>
            <Text style={{ fontSize: 13, color: theme.muted, textAlign: 'center', fontFamily: 'Inter_400Regular' }}>
              Track rent, Wi-Fi, Spotify, Netflix, or SIPs and log them in one tap.
            </Text>
          </View>
        ) : (
          subs.map((sub) => (
            <View key={sub.id} style={{ backgroundColor: theme.card, borderRadius: 18, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: theme.border }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>{sub.name}</Text>
                  <Text style={{ fontSize: 12, color: theme.muted, fontFamily: 'Inter_400Regular' }}>Next due: {sub.nextBillingDate} • {sub.billingCycle}</Text>
                </View>
                <Text style={{ fontSize: 18, fontWeight: '900', color: theme.danger, marginRight: 10, fontFamily: 'FjallaOne_400Regular' }}>₹{sub.amount.toLocaleString('en-IN')}</Text>
                <TouchableOpacity onPress={() => deleteSub(sub)} style={{ padding: 6 }}>
                  <Trash2 size={16} color={theme.muted} />
                </TouchableOpacity>
              </View>
              <TouchableOpacity onPress={() => logPayment(sub)} style={{ backgroundColor: theme.primary + '18', paddingVertical: 10, borderRadius: 12, alignItems: 'center' }}>
                <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 13, fontFamily: 'Inter_700Bold' }}>Log Due Payment</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </ScrollView>

      <Modal visible={showAdd} transparent animationType="slide">
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={{ backgroundColor: theme.elevated, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <Text style={{ fontSize: 20, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>New Subscription / Bill</Text>
              <TouchableOpacity onPress={() => setShowAdd(false)}><X size={22} color={theme.muted} /></TouchableOpacity>
            </View>
            <TextInput style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, color: theme.ink, marginBottom: 12 }} placeholder="Name (e.g. Wi-Fi, Rent, Netflix)" placeholderTextColor={theme.muted} value={name} onChangeText={setName} />
            <TextInput style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, color: theme.ink, marginBottom: 12 }} placeholder="Amount (₹)" placeholderTextColor={theme.muted} keyboardType="numeric" value={amount} onChangeText={setAmount} />
            <TextInput style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, color: theme.ink, marginBottom: 12 }} placeholder="Next Billing Date (YYYY-MM-DD)" placeholderTextColor={theme.muted} value={nextDate} onChangeText={setNextDate} />
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 20 }}>
              {(['monthly', 'yearly'] as const).map((c) => (
                <TouchableOpacity key={c} onPress={() => setCycle(c)} style={{ flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center', borderWidth: 1, backgroundColor: cycle === c ? theme.primary : theme.surface, borderColor: cycle === c ? theme.primary : theme.border }}>
                  <Text style={{ color: cycle === c ? '#fff' : theme.ink, fontWeight: '700', textTransform: 'capitalize' }}>{c}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity onPress={createSub} style={{ borderRadius: 16, overflow: 'hidden' }}>
              <LinearGradient colors={theme.primaryGradient} start={Gradients.diagonal.start} end={Gradients.diagonal.end} style={{ padding: 16, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
                <Check size={18} color="#fff" />
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>Save Bill</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
