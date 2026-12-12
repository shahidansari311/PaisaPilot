import { View, Text, TouchableOpacity, ScrollView, TextInput, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { CustomAlert as Alert } from '../../utils/alert';
import { useLocalSearchParams, router } from 'expo-router';
import { useThemeStore } from '../../store/useThemeStore';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, UserPlus, Receipt, Trash2, Edit2, Check, X, Users, ChevronDown, Share } from 'lucide-react-native';
import { SplitGroup, SplitParticipant } from '../../types/database';
import { exportSplitGroupPDF } from '../../utils/export';
import { Colors } from '../../constants/Colors';
import { calculateGroupSettlements, computeSharesForExpense, SplitType } from '../../utils/splitCalculator';
import { SettleUpModal, PendingSettlement } from '../../components/SettleUpModal';
import { useAppTheme } from '../../store/useThemeStore';
import { animateLayout } from '../../utils/animations';

type Expense = { id: string; paidBy: string; totalAmount: number; description: string; createdAt: string; };

export default function GroupDetails() {
  const { id } = useLocalSearchParams();
  const { theme } = useAppTheme();
  const accentColor = theme.primary;
  const db = useSQLiteContext();
  const [group, setGroup] = useState<SplitGroup | null>(null);
  const [participants, setParticipants] = useState<SplitParticipant[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [shares, setShares] = useState<Record<string, {participantId: string, owedAmount: number}[]>>({});
  const [expandedExpenseId, setExpandedExpenseId] = useState<string | null>(null);
  const [simplifyDebts, setSimplifyDebts] = useState(true);

  // Modals & Forms
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expAmount, setExpAmount] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [expPayerId, setExpPayerId] = useState('');
  const [includedMembers, setIncludedMembers] = useState<string[]>([]);
  const [splitType, setSplitType] = useState<SplitType>('equal');
  const [splitInputs, setSplitInputs] = useState<Record<string, string>>({});
  const [settleModal, setSettleModal] = useState<{ visible: boolean; fromId?: string; toId?: string; amount?: number }>({ visible: false });

  useEffect(() => { if (id) loadData(); }, [id]);

  const loadData = async () => {
    try {
      const g = await db.getFirstAsync<SplitGroup>(`SELECT * FROM split_groups WHERE id = ?`, [id as string]);
      if (g) setGroup(g);
      
      const parts = await db.getAllAsync<SplitParticipant>(`SELECT * FROM split_participants WHERE groupId = ?`, [id as string]);
      setParticipants(parts);
      
      const exps = await db.getAllAsync<Expense>(`SELECT * FROM split_expenses WHERE groupId = ? ORDER BY createdAt DESC`, [id as string]);
      setExpenses(exps);

      const groupShares = await db.getAllAsync<{expenseId: string, participantId: string, owedAmount: number}>(
        `SELECT ss.expenseId, ss.participantId, ss.owedAmount
         FROM split_shares ss
         INNER JOIN split_expenses se ON ss.expenseId = se.id
         WHERE se.groupId = ?`,
        [id as string]
      );
      const shareMap: Record<string, {participantId: string, owedAmount: number}[]> = {};
      groupShares.forEach(s => {
        if (!shareMap[s.expenseId]) shareMap[s.expenseId] = [];
        shareMap[s.expenseId].push(s);
      });
      setShares(shareMap);
    } catch (e) { console.error(e); }
  };

  const settlements = useMemo(
    () => calculateGroupSettlements(participants, expenses, shares, simplifyDebts),
    [participants, expenses, shares, simplifyDebts]
  );

  const saveSettlement = async (transfers: PendingSettlement[]) => {
    if (transfers.length === 0) return;
    try {
      await db.withTransactionAsync(async () => {
        for (let idx = 0; idx < transfers.length; idx++) {
          const t = transfers[idx];
          const fromName = participants.find(p => p.id === t.fromId)?.name || 'Someone';
          const toName = participants.find(p => p.id === t.toId)?.name || 'Someone';
          const expId = `se-settle-${Date.now()}-${idx}`;
          await db.runAsync(
            'INSERT INTO split_expenses (id, groupId, paidBy, totalAmount, description, createdAt) VALUES (?, ?, ?, ?, ?, ?)',
            [expId, id as string, t.fromId, t.amount, `Settlement: ${fromName} → ${toName}`, new Date().toISOString()]
          );
          await db.runAsync(
            'INSERT INTO split_shares (expenseId, participantId, owedAmount) VALUES (?, ?, ?)',
            [expId, t.toId, t.amount]
          );
        }
      });
      loadData();
    } catch {
      Alert.alert('Error', 'Failed to record settlement');
    }
  };

  const settleAllDebts = () => {
    if (settlements.length === 0) return;
    Alert.alert('Settle All Debts?', `Record ${settlements.length} settlement payment${settlements.length > 1 ? 's' : ''} to clear the group?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Settle All',
        onPress: async () => {
          try {
            await db.withTransactionAsync(async () => {
              for (let idx = 0; idx < settlements.length; idx++) {
                const s = settlements[idx];
                const expId = `se-settle-${Date.now()}-${idx}`;
                await db.runAsync(
                  'INSERT INTO split_expenses (id, groupId, paidBy, totalAmount, description, createdAt) VALUES (?, ?, ?, ?, ?, ?)',
                  [expId, id as string, s.fromId, s.amount, `Settlement: ${s.from} → ${s.to}`, new Date().toISOString()]
                );
                await db.runAsync(
                  'INSERT INTO split_shares (expenseId, participantId, owedAmount) VALUES (?, ?, ?)',
                  [expId, s.toId, s.amount]
                );
              }
            });
            loadData();
          } catch {
            Alert.alert('Error', 'Failed to settle all debts');
          }
        },
      },
    ]);
  };

  const handleExportPDF = async () => {
    try {
      await exportSplitGroupPDF(db, id as string);
    } catch (e: any) {
      Alert.alert('Export Failed', e?.message || 'Failed to generate PDF report');
    }
  };

  // Participant Actions
  const addParticipant = async () => {
    if (!newUserName.trim()) return;
    try {
      if (editingUserId) {
        await db.runAsync('UPDATE split_participants SET name = ? WHERE id = ?', [newUserName.trim(), editingUserId]);
      } else {
        await db.runAsync(`INSERT INTO split_participants (id, groupId, name) VALUES (?, ?, ?)`, [`p-${Date.now()}`, id as string, newUserName.trim()]);
      }
      setNewUserName(''); setIsAddingUser(false); setEditingUserId(null); loadData();
    } catch (e) { Alert.alert('Error', 'Failed to save participant'); }
  };

  const deleteParticipant = async (pId: string) => {
    try {
      await db.runAsync('DELETE FROM split_participants WHERE id = ?', [pId]);
      loadData();
    } catch (e) { Alert.alert('Error', 'Failed to delete'); }
  };

  const handleParticipantAction = (p: SplitParticipant) => {
    Alert.alert('Manage Participant', p.name, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Edit', onPress: () => { setEditingUserId(p.id); setNewUserName(p.name); setIsAddingUser(true); } },
      { text: 'Delete', style: 'destructive', onPress: () => {
        Alert.alert('Delete?', 'This person will be removed from future calculations.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete', style: 'destructive', onPress: () => deleteParticipant(p.id) }
        ])
      }}
    ]);
  };

  // Expense Actions
  const addExpense = async () => {
    const amt = parseFloat(expAmount);
    if (!amt || amt <= 0 || !expDesc.trim() || !expPayerId) { Alert.alert('Error', 'Please fill all fields'); return; }
    if (includedMembers.length === 0) { Alert.alert('Wait!', 'At least one member must be included in the split.'); return; }
    const numericInputs: Record<string, number> = {};
    for (const pid of includedMembers) {
      numericInputs[pid] = parseFloat(splitInputs[pid] || '0') || 0;
    }
    const { shares: computedShares, error: splitErr } = computeSharesForExpense(amt, includedMembers, splitType, numericInputs);
    if (splitErr) { Alert.alert('Check Split', splitErr); return; }
    try {
      let expId = editingExpenseId;
      
      await db.withTransactionAsync(async () => {
        if (expId) {
          await db.runAsync('UPDATE split_expenses SET paidBy = ?, totalAmount = ?, description = ? WHERE id = ?', [expPayerId, amt, expDesc.trim(), expId]);
          await db.runAsync('DELETE FROM split_shares WHERE expenseId = ?', [expId]);
        } else {
          expId = `se-${Date.now()}`;
          await db.runAsync(
            'INSERT INTO split_expenses (id, groupId, paidBy, totalAmount, description, createdAt) VALUES (?, ?, ?, ?, ?, ?)',
            [expId, id as string, expPayerId, amt, expDesc.trim(), new Date().toISOString()]
          );
        }

        for (const pId of includedMembers) {
          await db.runAsync(
            'INSERT INTO split_shares (expenseId, participantId, owedAmount) VALUES (?, ?, ?)',
            [expId as string, pId, computedShares[pId]]
          );
        }
      });
      
      setShowExpenseModal(false); setExpAmount(''); setExpDesc(''); setExpPayerId(''); setEditingExpenseId(null); setIncludedMembers([]); setSplitType('equal'); setSplitInputs({});
      loadData();
    } catch (e) { Alert.alert('Error', 'Failed to save expense'); }
  };

  const handleExpenseAction = (exp: Expense) => {
    Alert.alert('Expense Actions', exp.description, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Edit', onPress: async () => {
          setEditingExpenseId(exp.id);
          setExpAmount(exp.totalAmount.toString());
          setExpDesc(exp.description);
          setExpPayerId(exp.paidBy);
          const existingShares = await db.getAllAsync<{participantId: string}>('SELECT participantId FROM split_shares WHERE expenseId = ?', [exp.id]);
          setIncludedMembers(existingShares.map(s => s.participantId));
          setShowExpenseModal(true);
      }},
      { text: 'Delete', style: 'destructive', onPress: () => deleteExpense(exp.id) }
    ]);
  };

  const deleteExpense = async (expId: string) => {
    Alert.alert('Delete Expense', 'This will remove the expense and recalculate settlements.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
          await db.runAsync('DELETE FROM split_expenses WHERE id = ?', [expId]);
          loadData();
      }}
    ]);
  };



  if (!group) return <View style={{ flex: 1, backgroundColor: theme.background }} />;

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 56, paddingBottom: 16, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ marginRight: 12, padding: 4 }}>
            <ArrowLeft size={22} color={theme.ink} />
          </TouchableOpacity>
          <Text style={{ fontSize: 18, fontWeight: '800', color: theme.ink , fontFamily: 'FjallaOne_400Regular'}}>{group.name}</Text>
        </View>
        <TouchableOpacity onPress={handleExportPDF} activeOpacity={0.7} style={{ padding: 8, backgroundColor: accentColor + '15', borderRadius: 20 }}>
          <Share size={18} color={accentColor} />
        </TouchableOpacity>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }} showsVerticalScrollIndicator={false}>
        
        {/* Settlements Summary */}
        {settlements.length > 0 ? (
          <View style={{ backgroundColor: accentColor + '10', borderRadius: 24, padding: 20, borderWidth: 1, borderColor: accentColor + '40', marginBottom: 24 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Users size={18} color={accentColor} />
                <Text style={{ fontSize: 13, fontWeight: '800', color: accentColor, textTransform: 'uppercase', letterSpacing: 1 , fontFamily: 'FjallaOne_400Regular'}}>Who owes who?</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity onPress={() => { animateLayout(); setSimplifyDebts(v => !v); }} style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: accentColor + '20' }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: accentColor, fontFamily: 'FjallaOne_400Regular' }}>{simplifyDebts ? 'Simplified' : 'Direct'}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={settleAllDebts} style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: theme.success + '20' }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: theme.success, fontFamily: 'FjallaOne_400Regular' }}>Settle All</Text>
                </TouchableOpacity>
              </View>
            </View>
            {settlements.map((s, i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: i < settlements.length -1 ? 1 : 0, borderBottomColor: accentColor + '20' }}>
                <Text style={{ flex: 1, fontSize: 15, fontWeight: '600', color: theme.ink , fontFamily: 'FjallaOne_400Regular'}}>{s.from} <Text style={{ color: theme.muted, fontWeight: '400' , fontFamily: 'FjallaOne_400Regular'}}>owes</Text> {s.to}</Text>
                <Text style={{ fontSize: 15, fontWeight: '800', color: theme.danger, marginRight: 10 , fontFamily: 'FjallaOne_400Regular'}}>₹{s.amount.toFixed(2)}</Text>
                <TouchableOpacity onPress={() => setSettleModal({ visible: true, fromId: s.fromId, toId: s.toId, amount: s.amount })} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: theme.success + '20' }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: theme.success, fontFamily: 'FjallaOne_400Regular' }}>Settle</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        ) : expenses.length > 0 ? (
          <View style={{ backgroundColor: theme.success + '14', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: theme.success + '35', marginBottom: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: theme.success, fontFamily: 'FjallaOne_400Regular' }}>All settled up! 🎉</Text>
            {participants.length >= 2 && (
              <TouchableOpacity onPress={() => setSettleModal({ visible: true })} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, backgroundColor: theme.success + '20' }}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: theme.success }}>+ Record Payment</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : null}

        {/* Participants */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <Text style={{ fontSize: 10, fontWeight: '600', color: theme.muted, letterSpacing: 1.5, textTransform: 'uppercase' , fontFamily: 'FjallaOne_400Regular'}}>Participants</Text>
          <TouchableOpacity onPress={() => setIsAddingUser(!isAddingUser)} activeOpacity={0.7}>
            <UserPlus size={20} color={accentColor} />
          </TouchableOpacity>
        </View>

        {isAddingUser && (
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
            <TextInput
              style={{ flex: 1, backgroundColor: theme.card, borderRadius: 18, padding: 12, color: theme.ink, fontSize: 14, borderWidth: 1, borderColor: theme.border }}
              placeholder="Name (e.g. Rahul)"
              placeholderTextColor={theme.muted + '50'}
              value={newUserName}
              onChangeText={setNewUserName}
            />
            <TouchableOpacity onPress={addParticipant} activeOpacity={0.8}
              style={{ paddingHorizontal: 16, justifyContent: 'center', borderRadius: 18, backgroundColor: accentColor }}>
              <Text style={{ color: '#fff', fontWeight: '700' , fontFamily: 'FjallaOne_400Regular'}}>{editingUserId ? 'Save' : 'Add'}</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 28 }}>
          {participants.length === 0 ? (
            <Text style={{ color: theme.muted, fontStyle: 'italic', fontSize: 13 , fontFamily: 'FjallaOne_400Regular'}}>No participants added yet.</Text>
          ) : (
            participants.map(p => (
              <TouchableOpacity key={p.id} onLongPress={() => handleParticipantAction(p)} delayLongPress={300} activeOpacity={0.7}
                style={{ backgroundColor: accentColor + '18', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: accentColor + '40' }}>
                <Text style={{ fontWeight: '600', color: theme.ink, fontSize: 13 , fontFamily: 'FjallaOne_400Regular'}}>{p.name}</Text>
              </TouchableOpacity>
            ))
          )}
        </View>

        {/* Expenses */}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <Text style={{ fontSize: 10, fontWeight: '600', color: theme.muted, letterSpacing: 1.5, textTransform: 'uppercase' , fontFamily: 'FjallaOne_400Regular'}}>Expenses</Text>
          <TouchableOpacity onPress={() => { setEditingExpenseId(null); setExpAmount(''); setExpDesc(''); setExpPayerId(''); setIncludedMembers(participants.map(p => p.id)); setSplitType('equal'); setSplitInputs({}); setShowExpenseModal(true); }} activeOpacity={0.7}>
            <Receipt size={20} color={accentColor} />
          </TouchableOpacity>
        </View>

        <View style={{ backgroundColor: theme.card, borderRadius: 24, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' }}>
          {expenses.length === 0 ? (
            <View style={{ padding: 40, alignItems: 'center' }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
                <Receipt size={26} color={theme.muted} />
              </View>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.ink, marginBottom: 6 , fontFamily: 'FjallaOne_400Regular'}}>No expenses yet</Text>
              <Text style={{ color: theme.muted, textAlign: 'center', fontSize: 13, lineHeight: 20 , fontFamily: 'FjallaOne_400Regular'}}>
                Tap the receipt icon to add an expense.
              </Text>
            </View>
          ) : (
            expenses.map((exp, i) => {
              const payer = participants.find(p => p.id === exp.paidBy)?.name || 'Unknown';
              const isSettlement = exp.description.startsWith('Settlement:');
              return (
                <TouchableOpacity key={exp.id} onPress={() => { animateLayout(); setExpandedExpenseId(expandedExpenseId === exp.id ? null : exp.id); }} onLongPress={() => handleExpenseAction(exp)} delayLongPress={300} activeOpacity={0.7}
                  style={{ padding: 16, borderBottomWidth: i < expenses.length -1 ? 1 : 0, borderBottomColor: theme.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                        <Text style={{ fontSize: 15, fontWeight: '700', color: isSettlement ? theme.success : theme.ink, fontFamily: 'FjallaOne_400Regular'}}>{exp.description}</Text>
                        {isSettlement && (
                          <View style={{ backgroundColor: theme.success + '20', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }}>
                            <Text style={{ fontSize: 9, fontWeight: '800', color: theme.success }}>SETTLEMENT</Text>
                          </View>
                        )}
                      </View>
                      <Text style={{ fontSize: 12, color: theme.muted , fontFamily: 'FjallaOne_400Regular'}}>Paid by {payer}</Text>
                    </View>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: isSettlement ? theme.success : theme.ink , fontFamily: 'FjallaOne_400Regular'}}>₹{exp.totalAmount}</Text>
                  </View>
                  
                  {expandedExpenseId === exp.id && (
                    <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.border + '50' }}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: theme.muted, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 , fontFamily: 'FjallaOne_400Regular'}}>Split between</Text>
                      {shares[exp.id]?.map(share => {
                        const pName = participants.find(p => p.id === share.participantId)?.name || 'Unknown';
                        return (
                          <View key={share.participantId} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                            <Text style={{ fontSize: 14, color: theme.ink, fontWeight: '500' , fontFamily: 'FjallaOne_400Regular'}}>{pName}</Text>
                            <Text style={{ fontSize: 14, fontWeight: '700', color: theme.muted , fontFamily: 'FjallaOne_400Regular'}}>₹{share.owedAmount.toFixed(2)}</Text>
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

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Add Expense Modal */}
      <Modal visible={showExpenseModal} animationType="slide" transparent>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: theme.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '90%' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <Text style={{ fontSize: 20, fontWeight: '900', color: theme.ink , fontFamily: 'FjallaOne_400Regular'}}>{editingExpenseId ? 'Edit Expense' : 'Add Expense'}</Text>
              <TouchableOpacity onPress={() => setShowExpenseModal(false)}>
                <X size={24} color={theme.muted} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            
            <Text style={{ color: theme.muted, fontWeight: '600', marginBottom: 8, fontSize: 13 , fontFamily: 'FjallaOne_400Regular'}}>What was it for?</Text>
            <TextInput style={{ backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, borderRadius: 18, padding: 14, color: theme.ink, fontSize: 16, marginBottom: 16 , fontFamily: 'FjallaOne_400Regular'}}
              placeholder="e.g. Dinner, Taxi" placeholderTextColor={theme.muted + '50'} value={expDesc} onChangeText={setExpDesc} />
              
            <Text style={{ color: theme.muted, fontWeight: '600', marginBottom: 8, fontSize: 13 , fontFamily: 'FjallaOne_400Regular'}}>Amount (₹)</Text>
            <TextInput style={{ backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, borderRadius: 18, padding: 14, color: theme.ink, fontSize: 16, marginBottom: 16 , fontFamily: 'FjallaOne_400Regular'}}
              placeholder="0" placeholderTextColor={theme.muted + '50'} keyboardType="numeric" value={expAmount} onChangeText={setExpAmount} />

            <Text style={{ color: theme.muted, fontWeight: '600', marginBottom: 8, fontSize: 13 , fontFamily: 'FjallaOne_400Regular'}}>Who paid?</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 20 }}>
              {participants.map(p => {
                const sel = expPayerId === p.id;
                return (
                  <TouchableOpacity key={p.id} onPress={() => setExpPayerId(p.id)} activeOpacity={0.8}
                    style={{ backgroundColor: sel ? accentColor : theme.card, borderWidth: 1, borderColor: sel ? accentColor : theme.border, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 18, marginRight: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {sel && <Check size={14} color="#fff" />}
                    <Text style={{ color: sel ? '#fff' : theme.ink, fontWeight: '600' , fontFamily: 'FjallaOne_400Regular'}}>{p.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={{ color: theme.muted, fontWeight: '600', marginBottom: 8, fontSize: 13 , fontFamily: 'FjallaOne_400Regular'}}>Split mode</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
              {(['equal', 'exact', 'percent', 'shares'] as const).map(mode => (
                <TouchableOpacity key={mode} onPress={() => setSplitType(mode)}
                  style={{ flex: 1, paddingVertical: 8, borderRadius: 12, alignItems: 'center', borderWidth: 1, backgroundColor: splitType === mode ? accentColor : theme.card, borderColor: splitType === mode ? accentColor : theme.border }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: splitType === mode ? '#fff' : theme.muted, textTransform: 'capitalize', fontFamily: 'FjallaOne_400Regular' }}>{mode}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={{ color: theme.muted, fontWeight: '600', marginBottom: 8, fontSize: 13 , fontFamily: 'FjallaOne_400Regular'}}>Split between (tap to exempt)</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
              {participants.map(p => {
                const included = includedMembers.includes(p.id);
                return (
                  <TouchableOpacity key={p.id} onPress={() => {
                      if (included) setIncludedMembers(prev => prev.filter(id => id !== p.id));
                      else setIncludedMembers(prev => [...prev, p.id]);
                    }} activeOpacity={0.8}
                    style={{ backgroundColor: included ? accentColor + '15' : theme.card, borderWidth: 1, borderColor: included ? accentColor : theme.border, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={{ color: included ? accentColor : theme.muted, fontWeight: '700', fontSize: 13, textDecorationLine: included ? 'none' : 'line-through' , fontFamily: 'FjallaOne_400Regular'}}>{p.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {splitType !== 'equal' && includedMembers.length > 0 && (
              <View style={{ marginBottom: 16, gap: 8 }}>
                {participants.filter(p => includedMembers.includes(p.id)).map(p => (
                  <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <Text style={{ flex: 1, color: theme.ink, fontSize: 14, fontWeight: '600', fontFamily: 'FjallaOne_400Regular' }}>{p.name}</Text>
                    <TextInput
                      style={{ width: 100, backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, color: theme.ink, textAlign: 'right' }}
                      keyboardType="numeric"
                      placeholder={splitType === 'percent' ? '%' : splitType === 'shares' ? '1' : '0'}
                      placeholderTextColor={theme.muted}
                      value={splitInputs[p.id] || ''}
                      onChangeText={(v) => setSplitInputs(prev => ({ ...prev, [p.id]: v }))}
                    />
                  </View>
                ))}
              </View>
            )}

            <TouchableOpacity onPress={addExpense} activeOpacity={0.8}
              style={{ backgroundColor: accentColor, padding: 18, borderRadius: 24, alignItems: 'center', marginBottom: 20 }}>
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' , fontFamily: 'FjallaOne_400Regular'}}>{editingExpenseId ? 'Save Changes' : 'Save Expense'}</Text>
            </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>
      <SettleUpModal
        visible={settleModal.visible}
        participants={participants}
        expenses={expenses}
        sharesByExpenseId={shares}
        initialFromId={settleModal.fromId}
        initialToId={settleModal.toId}
        initialAmount={settleModal.amount}
        onClose={() => setSettleModal({ visible: false })}
        onConfirm={saveSettlement}
      />
    </View>
  );
}
