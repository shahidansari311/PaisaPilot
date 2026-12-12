import { View, Text, TextInput, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform, Linking } from 'react-native';
import { CustomAlert as Alert } from '../utils/alert';
import { useAppTheme } from '../store/useThemeStore';
import { useSQLiteContext } from 'expo-sqlite';
import { useLocalSearchParams, router } from 'expo-router';
import { useState, useEffect } from 'react';
import { ArrowLeft, Check, IndianRupee, PlusCircle, MinusCircle, Phone, Smartphone } from 'lucide-react-native';
import { Gradients } from '../constants/Colors';
import { LinearGradient } from 'expo-linear-gradient';
import { buildPhoneUpiUri, extractTenDigitMobile } from '../utils/upi';

export default function EditBorrowLend() {
  const { id, type } = useLocalSearchParams<{ id: string; type: 'borrowed' | 'lent' }>();
  const { theme } = useAppTheme();
  const db = useSQLiteContext();

  const [person, setPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [currentAmount, setCurrentAmount] = useState(0);
  const [actionType, setActionType] = useState<'pay' | 'add'>('pay');
  const [amountStr, setAmountStr] = useState('');
  const [loading, setLoading] = useState(true);

  const table = type === 'borrowed' ? 'borrow_records' : 'lend_records';

  useEffect(() => {
    const fetchRecord = async () => {
      try {
        const record = await db.getFirstAsync<{ person: string; amount: number; phone?: string }>(
          `SELECT person, amount, phone FROM ${table} WHERE id = ?`, [id]
        );
        if (record) {
          setPerson(record.person);
          setCurrentAmount(record.amount);
          setPhone(record.phone || '');
        } else {
          Alert.alert('Error', 'Record not found.');
          router.back();
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    if (id) fetchRecord();
  }, [id, table]);

  const onSubmit = async () => {
    const adjustment = parseFloat(amountStr);
    if (isNaN(adjustment) || adjustment <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid amount greater than 0.');
      return;
    }

    try {
      let newAmount = currentAmount;
      if (actionType === 'pay') {
        newAmount -= adjustment;
      } else {
        newAmount += adjustment;
      }

      const finalAmount = Math.max(0, newAmount);
      const newStatus = finalAmount === 0 ? 'settled' : 'pending';

      const cleanPhone = phone.replace(/\D/g, '') || null;
      await db.runAsync(
        `UPDATE ${table} SET amount = ?, status = ?, phone = ? WHERE id = ?`,
        [finalAmount, newStatus, cleanPhone, id]
      );
      router.back();
    } catch (e) {
      console.error(e);
      Alert.alert('Oops!', 'We could not update your record. Please try again.');
    }
  };

  const validMobile = extractTenDigitMobile(phone);

  const payViaUpi = async () => {
    const payAmt = parseFloat(amountStr) > 0 ? parseFloat(amountStr) : currentAmount;
    const uri = buildPhoneUpiUri({
      phone,
      payeeName: person,
      amount: payAmt,
      note: `PaisaPilot settle with ${person}`,
    });
    if (!uri) return;
    try {
      const supported = await Linking.canOpenURL(uri);
      if (!supported) {
        Alert.alert('No UPI App Found', 'Install GPay, PhonePe, Paytm, or BHIM to pay via UPI.');
        return;
      }
      await Linking.openURL(uri);
    } catch {
      Alert.alert('Error', 'Could not launch UPI app.');
    }
  };

  if (loading) {
    return <View style={{ flex: 1, backgroundColor: theme.background }} />;
  }

  const payColor = theme.success; 
  const addColor = theme.danger; 
  const activeColor = actionType === 'pay' ? payColor : addColor;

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
        <Text style={{ fontSize: 22, fontWeight: '700', color: theme.ink, letterSpacing: -0.5 , fontFamily: 'FjallaOne_400Regular'}}>Update Debt</Text>
      </View>

      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} automaticallyAdjustKeyboardInsets={true} contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>

        {/* Current Info */}
        <View style={{ backgroundColor: theme.card, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: theme.border, marginBottom: 24, alignItems: 'center' }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: theme.warning + '15', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
            <Text style={{ fontSize: 24, fontWeight: '900', color: theme.warning , fontFamily: 'FjallaOne_400Regular'}}>{person.charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={{ fontSize: 16, fontWeight: '700', color: theme.muted, marginBottom: 4 , fontFamily: 'FjallaOne_400Regular'}}>Current Balance with {person}</Text>
          <Text style={{ fontSize: 32, fontWeight: '900', color: theme.ink, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}>
            ₹{currentAmount.toLocaleString('en-IN')}
          </Text>
        </View>

        {/* Action Toggle */}
        <View style={{ backgroundColor: theme.surface, borderRadius: 18, padding: 5, flexDirection: 'row', borderWidth: 1, borderColor: theme.border, marginBottom: 24 }}>
          <TouchableOpacity onPress={() => setActionType('pay')} activeOpacity={0.8}
            style={{ flex: 1, paddingVertical: 13, borderRadius: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6, backgroundColor: actionType === 'pay' ? payColor : 'transparent' }}>
            <MinusCircle size={18} color={actionType === 'pay' ? '#fff' : theme.muted} />
            <Text style={{ fontSize: 15, fontWeight: '900', color: actionType === 'pay' ? '#fff' : theme.muted , fontFamily: 'FjallaOne_400Regular'}}>
              Log Payment
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setActionType('add')} activeOpacity={0.8}
            style={{ flex: 1, paddingVertical: 13, borderRadius: 14, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6, backgroundColor: actionType === 'add' ? addColor : 'transparent' }}>
            <PlusCircle size={18} color={actionType === 'add' ? '#fff' : theme.muted} />
            <Text style={{ fontSize: 15, fontWeight: '900', color: actionType === 'add' ? '#fff' : theme.muted , fontFamily: 'FjallaOne_400Regular'}}>
              Add Amount
            </Text>
          </TouchableOpacity>
        </View>

        {/* Amount Input */}
        <View style={{ marginBottom: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <IndianRupee size={16} color={activeColor} />
            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.muted, letterSpacing: 1.5, textTransform: 'uppercase' , fontFamily: 'FjallaOne_400Regular'}}>
              {actionType === 'pay' ? 'Amount Paid (₹)' : 'Extra Amount (₹)'}
            </Text>
          </View>
          <TextInput 
            style={{ backgroundColor: theme.card, borderRadius: 18, padding: 16, color: activeColor, fontSize: 28, fontWeight: '900', borderWidth: 1, borderColor: theme.border, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}
            keyboardType="decimal-pad"
            textContentType="none"
            importantForAutofill="no"
            autoComplete="off"
            placeholder="0" 
            placeholderTextColor={theme.muted + '50'}
            value={amountStr} 
            onChangeText={setAmountStr} 
          />
        </View>

        <Text style={{ fontSize: 13, color: theme.muted, textAlign: 'center', marginTop: 12 , fontFamily: 'FjallaOne_400Regular'}}>
          {actionType === 'pay' 
            ? `This will reduce the debt amount. If it reaches 0, the record will be settled.`
            : `This will increase the total debt amount.`}
        </Text>

        {/* Mobile Number (optional) */}
        <View style={{ marginTop: 22 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <Phone size={15} color="#25D366" />
            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.muted, letterSpacing: 1.5, textTransform: 'uppercase', fontFamily: 'FjallaOne_400Regular' }}>
              Mobile Number (WhatsApp & UPI)
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.card, borderRadius: 16, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 14 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: theme.muted, marginRight: 8 }}>+91</Text>
            <TextInput
              style={{ flex: 1, paddingVertical: 13, color: theme.ink, fontSize: 15, fontWeight: '600' }}
              placeholder="9876543210 (optional)"
              placeholderTextColor={theme.muted}
              keyboardType="number-pad"
              maxLength={10}
              value={phone}
              onChangeText={(t) => setPhone(t.replace(/\D/g, ''))}
            />
          </View>
        </View>

        {type === 'borrowed' && currentAmount > 0 && validMobile && (
          <TouchableOpacity onPress={payViaUpi} activeOpacity={0.8}
            style={{ marginTop: 18, backgroundColor: theme.primary + '16', borderWidth: 1, borderColor: theme.primary + '35', borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Smartphone size={18} color={theme.primary} />
            <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 14, fontFamily: 'Inter_700Bold' }}>
              Pay via UPI (+91 {validMobile})
            </Text>
          </TouchableOpacity>
        )}

      </ScrollView>

      {/* Submit */}
      <View style={{ paddingHorizontal: 20, paddingVertical: 16, paddingBottom: 36, borderTopWidth: 1, borderTopColor: theme.border, backgroundColor: theme.card }}>
        <TouchableOpacity onPress={onSubmit} activeOpacity={0.85}
          style={{ shadowColor: theme.primary, shadowOpacity: 0.4, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 }}>
          <LinearGradient
            colors={theme.primaryGradient}
            start={Gradients.diagonal.start}
            end={Gradients.diagonal.end}
            style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, padding: 18, borderRadius: 22 }}
          >
            <Check size={22} color="#fff" strokeWidth={3} />
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 , fontFamily: 'FjallaOne_400Regular'}}>Update Record</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}
