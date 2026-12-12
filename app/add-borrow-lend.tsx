import { View, Text, TextInput, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { CustomAlert as Alert } from '../utils/alert';
import { useAppTheme } from '../store/useThemeStore';
import { useSQLiteContext } from 'expo-sqlite';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { router } from 'expo-router';
import { ArrowLeft, Check, User, Phone, IndianRupee, Calendar, FileText } from 'lucide-react-native';
import { Colors, Gradients } from '../constants/Colors';
import { LinearGradient } from 'expo-linear-gradient';
import { getLocalDateString, isValidYmdDate } from '../utils/dateUtils';

const formSchema = z.object({
  type: z.enum(['borrowed', 'lent']),
  person: z.string().min(1, 'Person name is required'),
  phone: z.string().optional(),
  amount: z.coerce.number().min(1, 'Amount must be greater than 0'),
  dueDate: z.string().min(1, 'Due date is required'),
  notes: z.string().optional(),
});
type FormData = z.infer<typeof formSchema>;

export default function AddBorrowLend() {
  const { theme } = useAppTheme();
  const db = useSQLiteContext();

  const { control, handleSubmit, watch, setValue, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(formSchema) as any,
    defaultValues: { type: 'borrowed', amount: 0, dueDate: getLocalDateString() }
  });

  const selectedType = watch('type');

  const onSubmit = async (data: FormData) => {
    if (!isValidYmdDate(data.dueDate.trim())) {
      Alert.alert('Invalid Date', 'Please enter a valid due date in YYYY-MM-DD format.');
      return;
    }
    try {
      const id = 'bl-' + Date.now();
      const date = new Date().toISOString();
      const table = data.type === 'borrowed' ? 'borrow_records' : 'lend_records';
      const cleanPhone = data.phone?.replace(/\D/g, '') || null;
      await db.runAsync(
        `INSERT INTO ${table} (id, person, phone, amount, dueDate, notes, status, createdAt) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
        [id, data.person.trim(), cleanPhone, data.amount, data.dueDate.trim(), data.notes || '', date]
      );
      router.back();
    } catch (e) {
      console.error(e);
      Alert.alert('Oops!', 'We could not save your record. Please try again.');
    }
  };
  const activeAccent = selectedType === 'borrowed' ? theme.danger : theme.success;

  const Field = ({ icon, label, error, children }: { icon: React.ReactNode; label: string; error?: string; children: React.ReactNode }) => (
    <View style={{ marginBottom: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        {icon}
        <Text style={{ fontSize: 11, fontWeight: '800', color: theme.muted, letterSpacing: 1.5, textTransform: 'uppercase' , fontFamily: 'FjallaOne_400Regular'}}>{label}</Text>
      </View>
      {children}
      {error && <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '600', marginTop: 6 , fontFamily: 'FjallaOne_400Regular'}}>{error}</Text>}
    </View>
  );

  const inputStyle = { backgroundColor: theme.card, borderRadius: 16, padding: 14, color: theme.ink, fontSize: 15, fontWeight: '600' as const, borderWidth: 1, borderColor: theme.border };

  return (
    <KeyboardAvoidingView 
      style={{ flex: 1, backgroundColor: theme.background }} 
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 20}
    >
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 56, paddingBottom: 16, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7}
          style={{ marginRight: 14, backgroundColor: theme.surface, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}>
          <ArrowLeft size={22} color={theme.ink} />
        </TouchableOpacity>
        <Text style={{ fontSize: 22, fontWeight: '700', color: theme.ink, letterSpacing: -0.5 , fontFamily: 'FjallaOne_400Regular'}}>Track Debt</Text>
      </View>

      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} automaticallyAdjustKeyboardInsets={true} contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>

        {/* Type Toggle */}
        <View style={{ backgroundColor: theme.surface, borderRadius: 18, padding: 5, flexDirection: 'row', borderWidth: 1, borderColor: theme.border, marginBottom: 16 }}>
          {(['borrowed', 'lent'] as const).map(t => {
            const c = t === 'borrowed' ? theme.danger : theme.success;
            const active = selectedType === t;
            return (
              <TouchableOpacity key={t} onPress={() => setValue('type', t)} activeOpacity={0.8}
                style={{ flex: 1, paddingVertical: 13, borderRadius: 14, alignItems: 'center', backgroundColor: active ? c : 'transparent' }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: active ? '#fff' : theme.muted , fontFamily: 'FjallaOne_400Regular'}}>
                  {t === 'borrowed' ? 'I Borrowed' : 'I Lent'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Field icon={<User size={16} color={theme.muted} />} label="Person Name" error={errors.person?.message}>
          <Controller control={control} name="person" render={({ field: { onChange, value } }) => (
            <TextInput style={inputStyle} placeholder="e.g. Arjun Sharma" placeholderTextColor={theme.muted} value={value} onChangeText={onChange} />
          )} />
        </Field>

        <Field icon={<Phone size={16} color={'#25D366'} />} label="WhatsApp Number (for reminders)">
          <Controller control={control} name="phone" render={({ field: { onChange, value } }) => (
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.card, borderRadius: 18, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 14 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.muted, marginRight: 8 , fontFamily: 'FjallaOne_400Regular'}}>+91</Text>
              <TextInput
                style={{ flex: 1, paddingVertical: 14, color: theme.ink, fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] }}
                placeholder="9876543210 (optional)"
                placeholderTextColor={theme.muted}
                keyboardType="number-pad"
                textContentType="none"
                autoComplete="off"
                importantForAutofill="no"
                maxLength={10}
                value={value}
                onChangeText={(t) => onChange(t.replace(/\D/g, ''))}
              />
            </View>
          )} />
          <Text style={{ fontSize: 12, color: theme.muted, marginTop: 6, fontWeight: '500' , fontFamily: 'FjallaOne_400Regular'}}>
            Saves their number for quick WhatsApp reminders
          </Text>
        </Field>

        <Field icon={<IndianRupee size={16} color={activeAccent} />} label="Amount (₹)" error={errors.amount?.message}>
          <Controller control={control} name="amount" render={({ field: { onChange, value } }) => (
            <TextInput style={{ ...inputStyle, fontSize: 24, fontWeight: '900', color: activeAccent, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}
              keyboardType="decimal-pad" textContentType="none" autoComplete="off" importantForAutofill="no" placeholder="0" placeholderTextColor={theme.muted + '50'}
              value={value ? value.toString() : ''} onChangeText={onChange} />
          )} />
        </Field>

        <Field icon={<Calendar size={16} color={theme.muted} />} label="Due Date (YYYY-MM-DD)" error={errors.dueDate?.message}>
          <Controller control={control} name="dueDate" render={({ field: { onChange, value } }) => (
            <TextInput style={inputStyle} placeholder="2026-12-31" placeholderTextColor={theme.muted} value={value} onChangeText={onChange} keyboardType="numeric" />
          )} />
          {/* Quick shortcuts */}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            {[
              { label: '1 week', days: 7 }, { label: '2 weeks', days: 14 },
              { label: '1 month', days: 30 }, { label: '3 months', days: 90 },
            ].map(({ label, days }) => {
              const d = new Date(); d.setDate(d.getDate() + days);
              const val = d.toISOString().split('T')[0];
              return (
                <TouchableOpacity key={label} onPress={() => setValue('dueDate', val)} activeOpacity={0.7}
                  style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 18, borderWidth: 1.5, borderColor: theme.border, backgroundColor: theme.surface }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: theme.muted , fontFamily: 'FjallaOne_400Regular'}}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Field>

        <Field icon={<FileText size={16} color={theme.muted} />} label="Note (optional)">
          <Controller control={control} name="notes" render={({ field: { onChange, value } }) => (
            <TextInput style={inputStyle} placeholder="e.g. For concert tickets" placeholderTextColor={theme.muted} value={value} onChangeText={onChange} />
          )} />
        </Field>

      </ScrollView>

      {/* Submit */}
      <View style={{ paddingHorizontal: 20, paddingVertical: 16, paddingBottom: 36, borderTopWidth: 1, borderTopColor: theme.border, backgroundColor: theme.card }}>
        <TouchableOpacity onPress={handleSubmit(onSubmit as any)} activeOpacity={0.85}
          style={{ shadowColor: theme.primary, shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 }}>
          <LinearGradient
            colors={theme.primaryGradient}
            start={Gradients.diagonal.start}
            end={Gradients.diagonal.end}
            style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, padding: 16, borderRadius: 20 }}
          >
            <Check size={22} color="#fff" strokeWidth={3} />
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 , fontFamily: 'FjallaOne_400Regular'}}>Save Record</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}
