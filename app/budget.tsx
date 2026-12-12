import { View, Text, TouchableOpacity, ScrollView, TextInput, KeyboardAvoidingView, Platform, Modal } from 'react-native';
import { CustomAlert as Alert } from '../utils/alert';
import { useAppTheme } from '../store/useThemeStore';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { useFocusEffect, router } from 'expo-router';
import { Gradients } from '../constants/Colors';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Check, Edit3, Target, TrendingDown, TrendingUp, Trash2, AlertTriangle, Plus, X } from 'lucide-react-native';
import { getMonthRange, getDisplayMonth } from '../utils/dateUtils';
import { getCycleMonthKey, getOrCarryOverMonthlyBudget } from '../utils/budgetCycle';
import { useSettingsStore } from '../store/useSettingsStore';
import { Category } from '../types/database';

interface MonthBudget {
  id: string;
  amount: number;
  month: string;
}

interface MonthStats {
  totalExpense: number;
  totalIncome: number;
}

interface CategoryBudgetItem {
  id: string;
  categoryId: string;
  categoryName: string;
  color: string;
  limit: number;
  spent: number;
}

export default function BudgetScreen() {
  const { theme } = useAppTheme();
  const db = useSQLiteContext();
  const [budget, setBudget] = useState<MonthBudget | null>(null);
  const [stats, setStats] = useState<MonthStats>({ totalExpense: 0, totalIncome: 0 });
  const [editing, setEditing] = useState(false);
  const [inputAmount, setInputAmount] = useState('');
  const [catBudgets, setCatBudgets] = useState<CategoryBudgetItem[]>([]);
  const [expenseCats, setExpenseCats] = useState<Category[]>([]);
  const [showCatModal, setShowCatModal] = useState(false);
  const [selectedCatId, setSelectedCatId] = useState('');
  const [catLimitStr, setCatLimitStr] = useState('');
  
  const { monthStartDay, loadSettings, loaded: settingsLoaded } = useSettingsStore();

  useFocusEffect(useCallback(() => { 
    if (!settingsLoaded) loadSettings(db);
    else loadData(); 
  }, [settingsLoaded, monthStartDay]));

  const loadData = async () => {
    try {
      const { start, end } = getMonthRange(new Date(), monthStartDay);
      const b = await getOrCarryOverMonthlyBudget(db, new Date(), monthStartDay, true);
      setBudget(b || null);

      // Check debt toggle
      const setting = await db.getFirstAsync<{ value: string }>(`SELECT value FROM app_settings WHERE key = 'include_debt_in_stats'`);
      const includeDebt = setting?.value === 'true';

      const expRow = await db.getFirstAsync<{ total: number }>(
        `SELECT SUM(amount) as total FROM transactions WHERE type = 'expense' AND date >= ? AND date < ?`, [start, end]
      );
      const incRow = await db.getFirstAsync<{ total: number }>(
        `SELECT SUM(amount) as total FROM transactions WHERE type = 'income' AND date >= ? AND date < ?`, [start, end]
      );
      
      let totalExpense = expRow?.total || 0;
      let totalIncome = incRow?.total || 0;

      if (includeDebt) {
        const lentRow = await db.getFirstAsync<{ total: number }>(`SELECT SUM(amount) as total FROM lend_records WHERE createdAt >= ? AND createdAt < ?`, [start, end]);
        const borrowRow = await db.getFirstAsync<{ total: number }>(`SELECT SUM(amount) as total FROM borrow_records WHERE createdAt >= ? AND createdAt < ?`, [start, end]);
        
        totalExpense += (lentRow?.total || 0);
        totalIncome += (borrowRow?.total || 0);
      }
      
      setStats({ totalExpense, totalIncome });

      // Load category budgets for active cycle
      const { month } = getCycleMonthKey(new Date(), monthStartDay);
      const cats = await db.getAllAsync<Category>(`SELECT * FROM categories WHERE type = 'expense' ORDER BY name ASC`);
      setExpenseCats(cats);
      const cbRows = await db.getAllAsync<{ id: string; categoryId: string; amount: number }>(
        `SELECT id, categoryId, amount FROM budgets WHERE period = 'monthly' AND categoryId IS NOT NULL AND categoryId != '' AND month = ?`,
        [month]
      );
      const spentRows = await db.getAllAsync<{ categoryId: string; total: number }>(
        `SELECT categoryId, SUM(amount) as total FROM transactions WHERE type = 'expense' AND date >= ? AND date < ? GROUP BY categoryId`,
        [start, end]
      );
      const spentByCat = new Map(spentRows.map((r) => [r.categoryId, r.total || 0]));
      const catById = new Map(cats.map((c) => [c.id, c]));
      setCatBudgets(
        cbRows.map((cb) => {
          const cat = catById.get(cb.categoryId);
          return {
            id: cb.id,
            categoryId: cb.categoryId,
            categoryName: cat?.name || 'Category',
            color: cat?.color || theme.primary,
            limit: cb.amount,
            spent: spentByCat.get(cb.categoryId) || 0,
          };
        })
      );
    } catch (e) { console.error(e); }
  };

  const saveCategoryBudget = async () => {
    const amt = parseFloat(catLimitStr);
    if (!selectedCatId) { Alert.alert('Select Category', 'Choose a category first.'); return; }
    if (!amt || amt <= 0) { Alert.alert('Invalid Amount', 'Enter a valid category limit.'); return; }
    try {
      const { month } = getCycleMonthKey(new Date(), monthStartDay);
      const existing = catBudgets.find((c) => c.categoryId === selectedCatId);
      if (existing) {
        await db.runAsync('UPDATE budgets SET amount = ? WHERE id = ?', [amt, existing.id]);
      } else {
        await db.runAsync(
          `INSERT INTO budgets (id, categoryId, amount, period, month, createdAt) VALUES (?, ?, ?, 'monthly', ?, ?)`,
          [`cb-${Date.now()}`, selectedCatId, amt, month, new Date().toISOString()]
        );
      }
      setShowCatModal(false);
      setCatLimitStr('');
      setSelectedCatId('');
      loadData();
    } catch {
      Alert.alert('Error', 'Failed to save category budget.');
    }
  };

  const deleteCategoryBudget = async (id: string) => {
    await db.runAsync('DELETE FROM budgets WHERE id = ?', [id]);
    loadData();
  };

  const saveBudget = async () => {
    const amount = parseFloat(inputAmount);
    if (!amount || amount <= 0) { Alert.alert('Oops!', 'Please enter a valid budget amount.'); return; }
    try {
      const { month } = getCycleMonthKey(new Date(), monthStartDay);
      if (budget) {
        await db.runAsync('UPDATE budgets SET amount = ? WHERE id = ?', [amount, budget.id]);
      } else {
        const id = 'budget-' + Date.now();
        await db.runAsync(
          `INSERT INTO budgets (id, amount, period, month, createdAt) VALUES (?, ?, 'monthly', ?, ?)`,
          [id, amount, month, new Date().toISOString()]
        );
      }
      setEditing(false);
      setInputAmount('');
      loadData();
    } catch (e) { Alert.alert('Oops!', 'We could not save your budget. Please try again.'); }
  };

  const deleteBudget = () => {
    Alert.alert('Remove Budget?', 'This will remove your spending limit for this month.',
      [{ text: 'Cancel', style: 'cancel' },
       { text: 'Remove', style: 'destructive', onPress: async () => {
         if (budget) {
           await db.runAsync('DELETE FROM budgets WHERE id = ?', [budget.id]);
           setBudget(null);
           loadData();
         }
       }}]);
  };

  const budgetAmount = budget?.amount || 0;
  const remaining = budgetAmount + stats.totalIncome - stats.totalExpense;
  const spent = stats.totalExpense;
  const pct = budgetAmount > 0 ? Math.min(1, spent / budgetAmount) : 0;
  const isOverBudget = remaining < 0;

  const progressColor = pct >= 0.9 ? theme.danger : pct >= 0.7 ? theme.warning : theme.success;

  return (
    <KeyboardAvoidingView 
      style={{ flex: 1, backgroundColor: theme.background }} 
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
    >
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 48, paddingBottom: 12, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7}
          style={{ backgroundColor: theme.surface, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
          <ArrowLeft size={18} color={theme.ink} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, fontWeight: '700', color: theme.ink, letterSpacing: -0.5 , fontFamily: 'FjallaOne_400Regular'}}>Monthly Budget</Text>
          <Text style={{ fontSize: 11, fontWeight: '600', color: theme.muted, marginTop: 2 , fontFamily: 'FjallaOne_400Regular'}}>{getDisplayMonth(new Date(), monthStartDay)}</Text>
        </View>
        {budget && !editing && (
          <TouchableOpacity onPress={() => { setInputAmount(String(budget.amount)); setEditing(true); }}
            style={{ backgroundColor: theme.primary + '15', width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }}>
            <Edit3 size={16} color={theme.primary} />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} showsVerticalScrollIndicator={false}>

        {/* Set / Edit Budget */}
        {(!budget || editing) && (
          <View style={{ backgroundColor: theme.card, borderRadius: 16, padding: 14, marginBottom: 16, borderWidth: 2, borderColor: theme.primary + '40' }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: theme.ink, marginBottom: 12 , fontFamily: 'FjallaOne_400Regular'}}>
              {editing ? 'Edit Budget' : 'Set Monthly Budget'}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surface, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: theme.border, marginBottom: 16 }}>
              <Text style={{ fontSize: 20, fontWeight: '900', color: theme.primary, marginRight: 8 , fontFamily: 'FjallaOne_400Regular'}}>₹</Text>
              <TextInput
                style={{ flex: 1, fontSize: 24, fontWeight: '900', color: theme.ink, padding: 0, fontVariant: ['tabular-nums'] }}
                placeholder="0" placeholderTextColor={theme.muted}
                keyboardType="numeric" value={inputAmount} onChangeText={setInputAmount}
                autoFocus
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              {editing && (
                <TouchableOpacity onPress={() => { setEditing(false); setInputAmount(''); }} activeOpacity={0.7}
                  style={{ flex: 1, padding: 12, borderRadius: 20, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}>
                  <Text style={{ color: theme.muted, fontWeight: '700', fontSize: 13 , fontFamily: 'FjallaOne_400Regular'}}>Cancel</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={saveBudget} activeOpacity={0.85}
                style={{ flex: 2, borderRadius: 20, overflow: 'hidden' }}>
                <LinearGradient
                  colors={theme.primaryGradient}
                  start={Gradients.diagonal.start}
                  end={Gradients.diagonal.end}
                  style={{ padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                >
                  <Check size={16} color="#fff" strokeWidth={3} />
                  <Text style={{ color: '#fff', fontWeight: '900', fontSize: 13 , fontFamily: 'FjallaOne_400Regular'}}>Save Budget</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Budget Overview */}
        {budget && !editing && (
          <>
            {/* Main Budget Card */}
            <View style={{ backgroundColor: theme.card, borderRadius: 16, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: theme.border }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
                <View>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: theme.muted, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 4 , fontFamily: 'FjallaOne_400Regular'}}>Monthly Budget</Text>
                  <Text style={{ fontSize: 24, fontWeight: '900', color: theme.ink, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}>
                    ₹{budgetAmount.toLocaleString('en-IN')}
                  </Text>
                </View>
                <View style={{ backgroundColor: theme.primary + '15', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 16 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: theme.primary , fontFamily: 'FjallaOne_400Regular'}}>
                    {Math.round(pct * 100)}% used
                  </Text>
                </View>
              </View>

              {/* Progress Bar */}
              <View style={{ height: 8, backgroundColor: theme.surface, borderRadius: 4, overflow: 'hidden', marginBottom: 16 }}>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: progressColor, width: `${Math.min(100, pct * 100)}%` }} />
              </View>

              {/* Stats Row */}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1, backgroundColor: theme.danger + '12', borderRadius: 12, padding: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}>
                    <TrendingDown size={12} color={theme.danger} />
                    <Text style={{ fontSize: 9, fontWeight: '800', color: theme.danger, textTransform: 'uppercase' , fontFamily: 'FjallaOne_400Regular'}}>Spent</Text>
                  </View>
                  <Text style={{ fontSize: 14, fontWeight: '900', color: theme.danger, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}>
                    ₹{spent.toLocaleString('en-IN')}
                  </Text>
                </View>
                <View style={{ flex: 1, backgroundColor: (isOverBudget ? theme.danger : theme.success) + '12', borderRadius: 12, padding: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}>
                    <Target size={12} color={isOverBudget ? theme.danger : theme.success} />
                    <Text style={{ fontSize: 9, fontWeight: '800', color: isOverBudget ? theme.danger : theme.success, textTransform: 'uppercase' , fontFamily: 'FjallaOne_400Regular'}}>
                      {isOverBudget ? 'Over' : 'Left'}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 14, fontWeight: '900', color: isOverBudget ? theme.danger : theme.success, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}>
                    ₹{Math.abs(remaining).toLocaleString('en-IN')}
                  </Text>
                </View>
                <View style={{ flex: 1, backgroundColor: theme.success + '12', borderRadius: 12, padding: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 }}>
                    <TrendingUp size={12} color={theme.success} />
                    <Text style={{ fontSize: 9, fontWeight: '800', color: theme.success, textTransform: 'uppercase' , fontFamily: 'FjallaOne_400Regular'}}>Income</Text>
                  </View>
                  <Text style={{ fontSize: 14, fontWeight: '900', color: theme.success, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}>
                    ₹{stats.totalIncome.toLocaleString('en-IN')}
                  </Text>
                </View>
              </View>

              {isOverBudget && (
                <View style={{ backgroundColor: theme.danger + '15', borderRadius: 12, padding: 12, marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <AlertTriangle size={16} color={theme.danger} />
                  <Text style={{ flex: 1, fontSize: 12, fontWeight: '700', color: theme.danger, lineHeight: 18 , fontFamily: 'FjallaOne_400Regular'}}>
                    You've exceeded your budget by ₹{Math.abs(remaining).toLocaleString('en-IN')} this month!
                  </Text>
                </View>
              )}
            </View>

            {/* Daily Safe Spend */}
            {!isOverBudget && remaining > 0 && (() => {
              const { start, end } = getMonthRange(new Date(), monthStartDay);
              const endDate = new Date(end);
              const startDate = new Date(start);
              const now = new Date();
              const totalDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
              const daysLeft = Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
              const daily = Math.floor(remaining / Math.max(1, daysLeft));
              return (
                <View style={{ backgroundColor: theme.success + '12', borderRadius: 16, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: theme.success + '25' }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: theme.success, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 4 , fontFamily: 'FjallaOne_400Regular'}}>Daily Safe Spend</Text>
                  <Text style={{ fontSize: 20, fontWeight: '900', color: theme.success, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}>
                    ₹{daily.toLocaleString('en-IN')}<Text style={{ fontSize: 13, fontWeight: '700', opacity: 0.8 , fontFamily: 'FjallaOne_400Regular'}}>/day</Text>
                  </Text>
                  <Text style={{ fontSize: 11, color: theme.success, marginTop: 4, fontWeight: '600' , fontFamily: 'FjallaOne_400Regular'}}>{daysLeft} of {totalDays} days remaining this cycle</Text>
                </View>
              );
            })()}

            {/* Remove budget */}
            <TouchableOpacity onPress={deleteBudget} activeOpacity={0.7}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12, borderRadius: 20, borderWidth: 1, borderColor: theme.danger + '40', backgroundColor: theme.danger + '08' }}>
              <Trash2 size={16} color={theme.danger} />
              <Text style={{ color: theme.danger, fontWeight: '700', fontSize: 13 , fontFamily: 'FjallaOne_400Regular'}}>Remove this month's budget</Text>
            </TouchableOpacity>
          </>
        )}

        {/* No budget placeholder */}
        {!budget && !editing && (
          <View style={{ backgroundColor: theme.card, borderRadius: 16, padding: 32, alignItems: 'center', borderWidth: 1, borderColor: theme.border, borderStyle: 'dashed', marginBottom: 20 }}>
            <Target size={40} color={theme.primary} style={{ marginBottom: 12 }} />
            <Text style={{ fontSize: 16, fontWeight: '800', color: theme.ink, marginBottom: 8, textAlign: 'center' , fontFamily: 'FjallaOne_400Regular'}}>No budget set yet</Text>
            <Text style={{ fontSize: 13, color: theme.muted, textAlign: 'center', lineHeight: 20 , fontFamily: 'FjallaOne_400Regular'}}>
              Set a monthly budget above to track how much you're spending vs your limit.
            </Text>
          </View>
        )}

        {/* Category Budgets */}
        <View style={{ marginTop: 20 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ fontSize: 15, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>Category Limits</Text>
            <TouchableOpacity onPress={() => setShowCatModal(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: theme.primary + '18', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 }}>
              <Plus size={14} color={theme.primary} />
              <Text style={{ fontSize: 12, fontWeight: '800', color: theme.primary }}>Add Limit</Text>
            </TouchableOpacity>
          </View>

          {catBudgets.length === 0 ? (
            <View style={{ backgroundColor: theme.card, borderRadius: 16, padding: 18, borderWidth: 1, borderColor: theme.border }}>
              <Text style={{ fontSize: 12, color: theme.muted, textAlign: 'center' }}>No per-category limits set for this cycle.</Text>
            </View>
          ) : (
            catBudgets.map((cb) => {
              const p = cb.limit > 0 ? Math.min(1, cb.spent / cb.limit) : 0;
              const barColor = p >= 1 ? theme.danger : p >= 0.8 ? theme.warning : cb.color;
              return (
                <View key={cb.id} style={{ backgroundColor: theme.card, borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: theme.border }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: theme.ink }}>{cb.categoryName}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: p >= 1 ? theme.danger : theme.ink }}>
                        ₹{cb.spent.toLocaleString('en-IN')} / ₹{cb.limit.toLocaleString('en-IN')}
                      </Text>
                      <TouchableOpacity onPress={() => deleteCategoryBudget(cb.id)}>
                        <Trash2 size={14} color={theme.muted} />
                      </TouchableOpacity>
                    </View>
                  </View>
                  <View style={{ height: 6, backgroundColor: theme.surface, borderRadius: 3, overflow: 'hidden' }}>
                    <View style={{ height: '100%', width: `${Math.round(p * 100)}%`, backgroundColor: barColor, borderRadius: 3 }} />
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      <Modal visible={showCatModal} transparent animationType="slide">
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={{ backgroundColor: theme.elevated, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: theme.ink }}>Set Category Limit</Text>
              <TouchableOpacity onPress={() => setShowCatModal(false)}><X size={20} color={theme.muted} /></TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              {expenseCats.map((c) => (
                <TouchableOpacity key={c.id} onPress={() => setSelectedCatId(c.id)}
                  style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, borderWidth: 1, backgroundColor: selectedCatId === c.id ? theme.primary : theme.surface, borderColor: selectedCatId === c.id ? theme.primary : theme.border }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: selectedCatId === c.id ? '#fff' : theme.ink }}>{c.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, color: theme.ink, fontSize: 18, marginBottom: 16 }}
              placeholder="Monthly Limit (₹)"
              placeholderTextColor={theme.muted}
              keyboardType="numeric"
              value={catLimitStr}
              onChangeText={setCatLimitStr}
            />
            <TouchableOpacity onPress={saveCategoryBudget} style={{ backgroundColor: theme.primary, padding: 15, borderRadius: 14, alignItems: 'center' }}>
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>Save Limit</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </KeyboardAvoidingView>
  );
}
