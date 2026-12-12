import { View, Text, TouchableOpacity, ScrollView, TextInput, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowLeft, Plus, Wallet, Trash2, X, Check } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppTheme } from '../store/useThemeStore';
import { Gradients } from '../constants/Colors';
import { Account } from '../types/database';
import { CustomAlert as Alert } from '../utils/alert';

type AccountWithComputed = Account & { netFlow: number };

const ACCOUNT_TYPES: Account['type'][] = ['Cash', 'Bank', 'UPI', 'Credit Card', 'Wallet'];

export default function AccountsScreen() {
  const { theme } = useAppTheme();
  const db = useSQLiteContext();
  const [accounts, setAccounts] = useState<AccountWithComputed[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<Account['type']>('Bank');
  const [openingBalance, setOpeningBalance] = useState('0');

  const loadAccounts = useCallback(async () => {
    try {
      const rows = await db.getAllAsync<Account>('SELECT * FROM accounts ORDER BY createdAt ASC');
      const flows = await db.getAllAsync<{ accountId: string; type: string; total: number }>(
        `SELECT accountId, type, SUM(amount) as total FROM transactions GROUP BY accountId, type`
      );
      const flowMap: Record<string, number> = {};
      for (const f of flows) {
        if (!flowMap[f.accountId]) flowMap[f.accountId] = 0;
        if (f.type === 'income') flowMap[f.accountId] += f.total;
        else if (f.type === 'expense') flowMap[f.accountId] -= f.total;
      }
      setAccounts(rows.map((a) => ({ ...a, netFlow: (a.balance || 0) + (flowMap[a.id] || 0) })));
    } catch (e) {
      console.error(e);
    }
  }, [db]);

  useFocusEffect(useCallback(() => { loadAccounts(); }, [loadAccounts]));

  const createAccount = async () => {
    if (!name.trim()) { Alert.alert('Error', 'Account name is required.'); return; }
    const bal = parseFloat(openingBalance) || 0;
    try {
      await db.runAsync(
        'INSERT INTO accounts (id, name, type, balance, createdAt) VALUES (?, ?, ?, ?, ?)',
        [`acc-${Date.now()}`, name.trim(), type, bal, new Date().toISOString()]
      );
      setShowAdd(false);
      setName('');
      setOpeningBalance('0');
      loadAccounts();
    } catch {
      Alert.alert('Error', 'Failed to create account.');
    }
  };

  const deleteAccount = (acc: AccountWithComputed) => {
    if (acc.id === 'default-wallet') {
      Alert.alert('Default Wallet', 'The primary wallet cannot be deleted.');
      return;
    }
    Alert.alert('Delete Account?', `Remove "${acc.name}" and its transactions?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await db.runAsync('DELETE FROM accounts WHERE id = ?', [acc.id]);
          loadAccounts();
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 56, paddingBottom: 16, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={() => router.back()} style={{ marginRight: 12, padding: 4 }}>
            <ArrowLeft size={22} color={theme.ink} />
          </TouchableOpacity>
          <Text style={{ fontSize: 20, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>Accounts & Wallets</Text>
        </View>
        <TouchableOpacity onPress={() => setShowAdd(true)} style={{ backgroundColor: theme.primary + '18', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Plus size={16} color={theme.primary} />
          <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 12, fontFamily: 'Inter_700Bold' }}>Add</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20 }}>
        {accounts.map((acc) => (
          <View key={acc.id} style={{ backgroundColor: theme.card, borderRadius: 18, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: theme.border, flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: theme.primary + '18', alignItems: 'center', justifyContent: 'center', marginRight: 14 }}>
              <Wallet size={20} color={theme.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>{acc.name}</Text>
              <Text style={{ fontSize: 12, color: theme.muted, fontFamily: 'Inter_400Regular' }}>{acc.type}</Text>
            </View>
            <Text style={{ fontSize: 17, fontWeight: '900', color: acc.netFlow >= 0 ? theme.success : theme.danger, marginRight: 10, fontVariant: ['tabular-nums'], fontFamily: 'FjallaOne_400Regular' }}>
              ₹{acc.netFlow.toLocaleString('en-IN')}
            </Text>
            {acc.id !== 'default-wallet' && (
              <TouchableOpacity onPress={() => deleteAccount(acc)} style={{ padding: 6 }}>
                <Trash2 size={16} color={theme.muted} />
              </TouchableOpacity>
            )}
          </View>
        ))}
      </ScrollView>

      <Modal visible={showAdd} transparent animationType="slide">
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={{ backgroundColor: theme.elevated, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <Text style={{ fontSize: 20, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>Add Account</Text>
              <TouchableOpacity onPress={() => setShowAdd(false)}><X size={22} color={theme.muted} /></TouchableOpacity>
            </View>
            <TextInput style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, color: theme.ink, marginBottom: 12 }} placeholder="Account Name (e.g. HDFC UPI)" placeholderTextColor={theme.muted} value={name} onChangeText={setName} />
            <TextInput style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, color: theme.ink, marginBottom: 12 }} placeholder="Opening Balance (₹)" placeholderTextColor={theme.muted} keyboardType="numeric" value={openingBalance} onChangeText={setOpeningBalance} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
              {ACCOUNT_TYPES.map((t) => (
                <TouchableOpacity key={t} onPress={() => setType(t)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderWidth: 1, backgroundColor: type === t ? theme.primary : theme.surface, borderColor: type === t ? theme.primary : theme.border }}>
                  <Text style={{ color: type === t ? '#fff' : theme.ink, fontSize: 12, fontWeight: '700' }}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity onPress={createAccount} style={{ borderRadius: 16, overflow: 'hidden' }}>
              <LinearGradient colors={theme.primaryGradient} start={Gradients.diagonal.start} end={Gradients.diagonal.end} style={{ padding: 16, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
                <Check size={18} color="#fff" />
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>Save Account</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
