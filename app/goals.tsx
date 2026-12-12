import { View, Text, TouchableOpacity, ScrollView, TextInput, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowLeft, Plus, Target, Trash2, X, Check } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppTheme } from '../store/useThemeStore';
import { Gradients } from '../constants/Colors';
import { Goal } from '../types/database';
import { CustomAlert as Alert } from '../utils/alert';
import { getLocalDateString, isValidYmdDate } from '../utils/dateUtils';

export default function GoalsScreen() {
  const { theme } = useAppTheme();
  const db = useSQLiteContext();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [targetDate, setTargetDate] = useState(getLocalDateString());

  const [contribGoal, setContribGoal] = useState<Goal | null>(null);
  const [contribAmt, setContribAmt] = useState('');

  const loadGoals = useCallback(async () => {
    try {
      const rows = await db.getAllAsync<Goal>('SELECT * FROM goals ORDER BY createdAt DESC');
      setGoals(rows);
    } catch (e) {
      console.error(e);
    }
  }, [db]);

  useFocusEffect(useCallback(() => { loadGoals(); }, [loadGoals]));

  const createGoal = async () => {
    const amt = parseFloat(target);
    if (!name.trim()) { Alert.alert('Error', 'Goal name is required.'); return; }
    if (!amt || amt <= 0) { Alert.alert('Error', 'Enter a valid target amount.'); return; }
    if (!isValidYmdDate(targetDate.trim())) { Alert.alert('Error', 'Use YYYY-MM-DD target date.'); return; }

    try {
      await db.runAsync(
        'INSERT INTO goals (id, name, targetAmount, currentAmount, targetDate, createdAt) VALUES (?, ?, ?, 0, ?, ?)',
        [`goal-${Date.now()}`, name.trim(), amt, targetDate.trim(), new Date().toISOString()]
      );
      setShowAdd(false);
      setName('');
      setTarget('');
      loadGoals();
    } catch {
      Alert.alert('Error', 'Failed to save goal.');
    }
  };

  const addContribution = async () => {
    if (!contribGoal) return;
    const amt = parseFloat(contribAmt);
    if (!amt || amt <= 0) { Alert.alert('Error', 'Enter a valid contribution amount.'); return; }
    try {
      const next = Math.min(contribGoal.targetAmount, contribGoal.currentAmount + amt);
      await db.runAsync('UPDATE goals SET currentAmount = ? WHERE id = ?', [next, contribGoal.id]);
      setContribGoal(null);
      setContribAmt('');
      loadGoals();
    } catch {
      Alert.alert('Error', 'Failed to update goal.');
    }
  };

  const deleteGoal = (goal: Goal) => {
    Alert.alert('Delete Goal?', `Remove "${goal.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await db.runAsync('DELETE FROM goals WHERE id = ?', [goal.id]);
          loadGoals();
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
          <Text style={{ fontSize: 20, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>Savings Goals</Text>
        </View>
        <TouchableOpacity onPress={() => setShowAdd(true)} style={{ backgroundColor: theme.primary + '18', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Plus size={16} color={theme.primary} />
          <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 12, fontFamily: 'Inter_700Bold' }}>New Goal</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20 }}>
        {goals.length === 0 ? (
          <View style={{ backgroundColor: theme.card, borderRadius: 20, padding: 36, alignItems: 'center', borderWidth: 1, borderColor: theme.border, borderStyle: 'dashed' }}>
            <Target size={38} color={theme.primary} style={{ marginBottom: 12 }} />
            <Text style={{ fontSize: 17, fontWeight: '800', color: theme.ink, marginBottom: 6, fontFamily: 'FjallaOne_400Regular' }}>No savings goals yet</Text>
            <Text style={{ fontSize: 13, color: theme.muted, textAlign: 'center', fontFamily: 'Inter_400Regular' }}>
              Set targets for an emergency fund, laptop, or Goa trip.
            </Text>
          </View>
        ) : (
          goals.map((g) => {
            const pct = g.targetAmount > 0 ? Math.min(1, g.currentAmount / g.targetAmount) : 0;
            const done = pct >= 1;
            return (
              <View key={g.id} style={{ backgroundColor: theme.card, borderRadius: 20, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: done ? theme.success + '50' : theme.border }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 17, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>{g.name}</Text>
                    <Text style={{ fontSize: 12, color: theme.muted, fontFamily: 'Inter_400Regular' }}>Target by {g.targetDate}</Text>
                  </View>
                  <TouchableOpacity onPress={() => deleteGoal(g)} style={{ padding: 6 }}>
                    <Trash2 size={16} color={theme.muted} />
                  </TouchableOpacity>
                </View>

                <View style={{ height: 8, backgroundColor: theme.surface, borderRadius: 4, overflow: 'hidden', marginVertical: 10 }}>
                  <View style={{ height: '100%', width: `${Math.round(pct * 100)}%`, backgroundColor: done ? theme.success : theme.primary, borderRadius: 4 }} />
                </View>

                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>
                    ₹{g.currentAmount.toLocaleString('en-IN')} <Text style={{ color: theme.muted, fontSize: 12 }}>/ ₹{g.targetAmount.toLocaleString('en-IN')}</Text>
                  </Text>
                  {!done ? (
                    <TouchableOpacity onPress={() => { setContribGoal(g); setContribAmt(''); }} style={{ backgroundColor: theme.primary + '18', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 }}>
                      <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '800', fontFamily: 'Inter_700Bold' }}>+ Add Savings</Text>
                    </TouchableOpacity>
                  ) : (
                    <Text style={{ color: theme.success, fontSize: 12, fontWeight: '800', fontFamily: 'Inter_700Bold' }}>Completed 🎉</Text>
                  )}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <Modal visible={showAdd} transparent animationType="slide">
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={{ backgroundColor: theme.elevated, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <Text style={{ fontSize: 20, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>New Savings Goal</Text>
              <TouchableOpacity onPress={() => setShowAdd(false)}><X size={22} color={theme.muted} /></TouchableOpacity>
            </View>
            <TextInput style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, color: theme.ink, marginBottom: 12 }} placeholder="Goal Name (e.g. Emergency Fund)" placeholderTextColor={theme.muted} value={name} onChangeText={setName} />
            <TextInput style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, color: theme.ink, marginBottom: 12 }} placeholder="Target Amount (₹)" placeholderTextColor={theme.muted} keyboardType="numeric" value={target} onChangeText={setTarget} />
            <TextInput style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, color: theme.ink, marginBottom: 20 }} placeholder="Target Date (YYYY-MM-DD)" placeholderTextColor={theme.muted} value={targetDate} onChangeText={setTargetDate} />
            <TouchableOpacity onPress={createGoal} style={{ borderRadius: 16, overflow: 'hidden' }}>
              <LinearGradient colors={theme.primaryGradient} start={Gradients.diagonal.start} end={Gradients.diagonal.end} style={{ padding: 16, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
                <Check size={18} color="#fff" />
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15, fontFamily: 'Inter_700Bold' }}>Create Goal</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={!!contribGoal} transparent animationType="fade">
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={{ backgroundColor: theme.elevated, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: theme.border }}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: theme.ink, marginBottom: 12, fontFamily: 'FjallaOne_400Regular' }}>Add to {contribGoal?.name}</Text>
            <TextInput style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, color: theme.ink, fontSize: 18, marginBottom: 16 }} placeholder="Amount (₹)" placeholderTextColor={theme.muted} keyboardType="numeric" value={contribAmt} onChangeText={setContribAmt} autoFocus />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity onPress={() => setContribGoal(null)} style={{ flex: 1, padding: 12, borderRadius: 12, backgroundColor: theme.surface, alignItems: 'center' }}>
                <Text style={{ color: theme.muted, fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={addContribution} style={{ flex: 1, padding: 12, borderRadius: 12, backgroundColor: theme.primary, alignItems: 'center' }}>
                <Text style={{ color: '#fff', fontWeight: '800' }}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
