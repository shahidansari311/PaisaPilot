import { View, Text, TextInput, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform, Modal } from 'react-native';
import { CustomAlert as Alert } from '../utils/alert';
import { useThemeStore } from '../store/useThemeStore';
import { useSQLiteContext } from 'expo-sqlite';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Check, Calendar, Plus, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Account, Category, Transaction } from '../types/database';
import { useAppTheme } from '../store/useThemeStore';
import { Colors, Gradients } from '../constants/Colors';
import { LinearGradient } from 'expo-linear-gradient';
import { guessCategoryId } from '../utils/autoCategorize';
import { getLocalDateString, toLocalDateTimeString } from '../utils/dateUtils';
import { Keyboard } from 'react-native';

const transactionSchema = z.object({
  amount: z.coerce.number().min(1, 'Amount must be greater than 0'),
  note: z.string().optional(),
  type: z.enum(['income', 'expense']),
  categoryId: z.string().optional(),
  date: z.string().min(1, 'Please enter a date'),
});
type TransactionForm = z.infer<typeof transactionSchema>;



const todayStr = () => getLocalDateString();

export default function AddTransaction() {
  const { theme } = useAppTheme();
  const db = useSQLiteContext();
  const params = useLocalSearchParams<{ id?: string; prefillDate?: string; prefillType?: string; prefillAmount?: string; prefillNote?: string }>();
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState('default-wallet');
  const [isEditing, setIsEditing] = useState(false);
  
  const [showCatModal, setShowCatModal] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  
  const [isKeyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showSub = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardVisible(false));
    return () => { showSub.remove(); hideSub.remove(); };
  }, []);

  const defaultType = (params.prefillType === 'income' ? 'income' : 'expense') as 'income' | 'expense';

  const { control, handleSubmit, watch, setValue, formState: { errors } } = useForm<TransactionForm>({
    resolver: zodResolver(transactionSchema) as any,
    defaultValues: {
      type: defaultType,
      amount: params.prefillAmount ? Number(params.prefillAmount) || 0 : 0,
      note: params.prefillNote || '',
      date: params.prefillDate || todayStr(),
    }
  });

  const selectedType = watch('type');
  const selectedCategoryId = watch('categoryId');
  const selectedDate = watch('date');

  useEffect(() => { loadOptions(); }, []);
  useEffect(() => { if (params.prefillDate) setValue('date', params.prefillDate); }, [params.prefillDate]);
  useEffect(() => { if (params.prefillAmount) setValue('amount', Number(params.prefillAmount) || 0); }, [params.prefillAmount]);
  useEffect(() => { if (params.prefillNote) setValue('note', params.prefillNote); }, [params.prefillNote]);

  const loadOptions = async () => {
    try {
      setCategories(await db.getAllAsync<Category>('SELECT * FROM categories'));
      const accs = await db.getAllAsync<Account>('SELECT * FROM accounts ORDER BY createdAt ASC');
      setAccounts(accs);
      if (params.id) {
        const tx = await db.getFirstAsync<Transaction>('SELECT * FROM transactions WHERE id = ?', [params.id]);
        if (tx) {
          setIsEditing(true);
          setValue('type', tx.type as 'income' | 'expense');
          setValue('amount', tx.amount);
          setValue('note', tx.note || '');
          setValue('categoryId', tx.categoryId || undefined);
          setValue('date', tx.date.split('T')[0]);
          if (tx.accountId) setSelectedAccountId(tx.accountId);
        }
      }
    } catch (e) { console.error(e); }
  };

  const validateDate = (dateStr: string): Date | null => {
    const d = new Date(dateStr + 'T00:00:00');
    return isNaN(d.getTime()) ? null : d;
  };

  const saveCustomCategory = async () => {
    const name = newCatName.trim();
    if (!name) return;
    try {
      const id = 'cat-custom-' + Date.now();
      await db.runAsync(
        `INSERT INTO categories (id, name, icon, color, type, createdAt) VALUES (?, ?, ?, ?, ?, ?)`,
        [id, name, 'star', selectedType === 'expense' ? '#64748B' : '#10B981', selectedType, new Date().toISOString()]
      );
      setNewCatName('');
      setShowCatModal(false);
      await loadOptions();
      setValue('categoryId', id);
    } catch (e) {
      Alert.alert('Error', 'Failed to save custom category');
    }
  };

  const onSubmit = async (data: TransactionForm) => {
    const parsedDate = validateDate(data.date);
    if (!parsedDate) { Alert.alert('Oops!', 'Please enter a valid date like 2026-12-31.'); return; }
    if (parsedDate > new Date()) { Alert.alert('Hold on!', 'You cannot add a transaction for a future date.'); return; }
    try {
      const now = new Date();
      const finalDateString = toLocalDateTimeString(data.date, now);

      let finalCategoryId = data.categoryId;
      if (!finalCategoryId) {
        finalCategoryId = guessCategoryId(data.note || '', data.type);
      }

      if (isEditing && params.id) {
        await db.runAsync(
          `UPDATE transactions SET accountId = ?, categoryId = ?, amount = ?, type = ?, date = ?, note = ? WHERE id = ?`,
          [selectedAccountId, finalCategoryId, data.amount, data.type, finalDateString, data.note || '', params.id]
        );
      } else {
        const id = 'tx-' + Date.now();
        await db.runAsync(
          `INSERT INTO transactions (id, accountId, categoryId, amount, type, date, note, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [id, selectedAccountId, finalCategoryId, data.amount, data.type, finalDateString, data.note || '', now.toISOString()]
        );
      }
      router.back();
    } catch (e) { console.error(e); Alert.alert('Oops!', 'We could not save your transaction. Please try again.'); }
  };
  const isExpense = selectedType === 'expense';
  const primaryColor = isExpense ? theme.danger : theme.success;
  const primaryGradient = isExpense ? theme.dangerGradient : theme.successGradient;
  const typeCategories = categories.filter(c => c.type === selectedType);
  const isDateToday = selectedDate === todayStr();

  const dateDisplay = (() => {
    const d = validateDate(selectedDate);
    if (!d) return selectedDate;
    return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  })();

  return (
    <KeyboardAvoidingView 
      style={{ flex: 1, backgroundColor: theme.background }} 
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 20}
    >
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 56, paddingBottom: 16, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border, zIndex: 10 }}>
        <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7}
          style={{ marginRight: 14, backgroundColor: theme.surface, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
          <ArrowLeft size={22} color={theme.ink} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 22, fontWeight: '700', color: theme.ink, letterSpacing: -0.5 , fontFamily: 'FjallaOne_400Regular'}}>
            {isEditing ? 'Edit Record' : (isExpense ? 'Add Expense' : 'Add Income')}
          </Text>
          <Text style={{ fontSize: 12, fontWeight: '600', color: theme.muted, marginTop: 2 , fontFamily: 'FjallaOne_400Regular'}}>{dateDisplay}</Text>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} automaticallyAdjustKeyboardInsets={true} contentContainerStyle={{ paddingVertical: 20, paddingBottom: 100 }}>

        {/* Type Toggle */}
        <View style={{ marginHorizontal: 20, backgroundColor: theme.surface, borderRadius: 18, padding: 5, flexDirection: 'row', borderWidth: 1, borderColor: theme.border, marginBottom: 20 }}>
          {(['expense', 'income'] as const).map(type => {
            const isActive = selectedType === type;
            const c = type === 'expense' ? theme.danger : theme.success;
            return (
              <TouchableOpacity key={type} onPress={() => { setValue('type', type); setValue('categoryId', undefined); }} activeOpacity={0.8}
                style={{ flex: 1, paddingVertical: 13, borderRadius: 14, alignItems: 'center', backgroundColor: isActive ? theme.card : 'transparent' }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: isActive ? c : theme.muted, textTransform: 'uppercase', letterSpacing: 0.8 , fontFamily: 'FjallaOne_400Regular'}}>
                  {type === 'expense' ? 'Expense' : 'Income'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Amount */}
        <View style={{ marginHorizontal: 20, backgroundColor: theme.card, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: theme.border, marginBottom: 16 }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: theme.muted, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 14 , fontFamily: 'FjallaOne_400Regular'}}>How much?</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ fontSize: 32, fontWeight: '900', color: primaryColor, marginRight: 6 , fontFamily: 'FjallaOne_400Regular'}}>₹</Text>
            <Controller control={control} name="amount" render={({ field: { onChange, value } }) => (
              <TextInput style={{ flex: 1, fontSize: 40, fontWeight: '900', color: primaryColor, padding: 0, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}
                keyboardType="numeric" placeholder="0" placeholderTextColor={theme.muted + '50'}
                value={value ? value.toString() : ''} onChangeText={onChange} />
            )} />
          </View>
          {errors.amount && <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '600', marginTop: 6 , fontFamily: 'FjallaOne_400Regular'}}>{errors.amount.message}</Text>}
        </View>

        {/* Note */}
        <View style={{ marginHorizontal: 20, backgroundColor: theme.card, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: theme.border, marginBottom: 16 }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: theme.muted, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 10 , fontFamily: 'FjallaOne_400Regular'}}>What was it for?</Text>
          <Controller control={control} name="note" render={({ field: { onChange, value } }) => (
            <TextInput style={{ fontSize: 17, fontWeight: '600', color: theme.ink, padding: 0 , fontFamily: 'FjallaOne_400Regular'}}
              placeholder={isExpense ? 'e.g. Late night pizza' : 'e.g. Pocket money'}
              placeholderTextColor={theme.muted} value={value} onChangeText={onChange} />
          )} />
        </View>

        {/* Date */}
        <View style={{ marginHorizontal: 20, backgroundColor: theme.card, borderRadius: 22, padding: 16, borderWidth: 1, borderColor: theme.border, marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Calendar size={16} color={theme.primary} />
            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.muted, letterSpacing: 1.5, textTransform: 'uppercase' , fontFamily: 'FjallaOne_400Regular'}}>Date</Text>
            {!isDateToday && (
              <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, backgroundColor: theme.primary + '20' }}>
                <Text style={{ fontSize: 10, fontWeight: '800', color: theme.primary , fontFamily: 'FjallaOne_400Regular'}}>Past Entry</Text>
              </View>
            )}
          </View>
          <Controller control={control} name="date" render={({ field: { onChange, value } }) => (
            <TextInput style={{ fontSize: 18, fontWeight: '800', color: theme.ink, padding: 0, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}
              placeholder="YYYY-MM-DD" placeholderTextColor={theme.muted} value={value} onChangeText={onChange} keyboardType="numeric" />
          )} />
          {/* Quick shortcuts */}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
            {[
              { label: 'Today', val: todayStr() },
              { label: 'Yesterday', val: (() => { const d = new Date(); d.setDate(d.getDate() - 1); return getLocalDateString(d); })() },
              { label: '2d ago', val: (() => { const d = new Date(); d.setDate(d.getDate() - 2); return getLocalDateString(d); })() },
              { label: 'Last week', val: (() => { const d = new Date(); d.setDate(d.getDate() - 7); return getLocalDateString(d); })() },
            ].map(({ label, val }) => (
              <TouchableOpacity key={label} onPress={() => setValue('date', val)} activeOpacity={0.75}
                style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, borderWidth: 1.5, backgroundColor: selectedDate === val ? theme.primary : 'transparent', borderColor: selectedDate === val ? theme.primary : theme.border }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: selectedDate === val ? '#fff' : theme.muted , fontFamily: 'FjallaOne_400Regular'}}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Account / Wallet Selector */}
        {accounts.length > 1 && (
          <View style={{ marginHorizontal: 20, marginBottom: 20 }}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.muted, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 10 , fontFamily: 'FjallaOne_400Regular'}}>Account</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {accounts.map(acc => {
                const sel = selectedAccountId === acc.id;
                return (
                  <TouchableOpacity key={acc.id} onPress={() => setSelectedAccountId(acc.id)}
                    style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, borderWidth: 1.5, marginRight: 8, backgroundColor: sel ? theme.primary : theme.card, borderColor: sel ? theme.primary : theme.border }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: sel ? '#fff' : theme.ink, fontFamily: 'Inter_600SemiBold' }}>{acc.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Category */}
        <View style={{ marginHorizontal: 20, marginBottom: 32 }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: theme.muted, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 14 , fontFamily: 'FjallaOne_400Regular'}}>Category (optional)</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {typeCategories.map(cat => {
              const sel = selectedCategoryId === cat.id;
              return (
                <TouchableOpacity key={cat.id} onPress={() => setValue('categoryId', sel ? undefined : cat.id)} activeOpacity={0.7}
                  style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22, borderWidth: 2, backgroundColor: sel ? primaryColor : 'transparent', borderColor: sel ? primaryColor : theme.border }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: sel ? '#fff' : theme.ink , fontFamily: 'FjallaOne_400Regular'}}>{cat.name}</Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity onPress={() => setShowCatModal(true)} activeOpacity={0.7}
              style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22, borderWidth: 2, backgroundColor: 'transparent', borderColor: theme.border, borderStyle: 'dashed', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Plus size={14} color={theme.muted} />
              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.muted , fontFamily: 'FjallaOne_400Regular'}}>Add New</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* Custom Category Modal */}
      <Modal visible={showCatModal} animationType="fade" transparent>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 }}>
            <View style={{ backgroundColor: theme.card, borderRadius: 24, padding: 24 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                <Text style={{ fontSize: 18, fontWeight: '900', color: theme.ink , fontFamily: 'FjallaOne_400Regular'}}>New Category</Text>
                <TouchableOpacity onPress={() => setShowCatModal(false)}><X size={24} color={theme.muted} /></TouchableOpacity>
              </View>
              <TextInput
                style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, color: theme.ink, fontSize: 16, marginBottom: 20, fontWeight: '600' }}
                placeholder="Category Name"
                placeholderTextColor={theme.muted}
                value={newCatName}
                onChangeText={setNewCatName}
                autoFocus
              />
              <TouchableOpacity onPress={saveCustomCategory} activeOpacity={0.85}
                style={{ borderRadius: 18, overflow: 'hidden' }}>
                <LinearGradient colors={primaryGradient} start={Gradients.diagonal.start} end={Gradients.diagonal.end} style={{ padding: 16, alignItems: 'center' }}>
                  <Text style={{ color: '#fff', fontSize: 16, fontWeight: '900' , fontFamily: 'FjallaOne_400Regular'}}>Save Category</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Submit */}
      {(!isKeyboardVisible || Platform.OS === 'ios') && (
        <View style={{ paddingHorizontal: 20, paddingVertical: 16, paddingBottom: 36, borderTopWidth: 1, borderTopColor: theme.border, backgroundColor: theme.card }}>
          <TouchableOpacity onPress={handleSubmit(onSubmit as any)} activeOpacity={0.85}
            style={{ shadowColor: primaryColor, shadowOpacity: 0.4, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 10 }}>
            <LinearGradient
              colors={primaryGradient}
              start={Gradients.diagonal.start}
              end={Gradients.diagonal.end}
              style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, padding: 16, borderRadius: 20 }}
            >
              <Check size={22} color="#fff" strokeWidth={3} />
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 , fontFamily: 'FjallaOne_400Regular'}}>{isEditing ? 'Save Changes' : 'Save Transaction'}</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
