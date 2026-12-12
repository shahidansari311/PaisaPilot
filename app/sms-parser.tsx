import { View, Text, TextInput, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { CustomAlert as Alert } from '../utils/alert';
import { useAppTheme } from '../store/useThemeStore';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { router } from 'expo-router';
import { ArrowLeft, Check, MessageSquare, RefreshCw } from 'lucide-react-native';
import { Colors, Gradients } from '../constants/Colors';
import { LinearGradient } from 'expo-linear-gradient';
import { parseSMSBatch, ParsedSmsTransaction } from '../utils/smsParser';
import { formatLocalTimestamp } from '../utils/dateUtils';

export default function SmsParser() {
  const { theme } = useAppTheme();
  const db = useSQLiteContext();
  const [smsText, setSmsText] = useState('');
  const [parsedList, setParsedList] = useState<ParsedSmsTransaction[]>([]);
  const [saved, setSaved] = useState(false);
  const handleParse = () => {
    if (!smsText.trim()) { Alert.alert('Oops!', 'Please paste an SMS first.'); return; }
    const results = parseSMSBatch(smsText);
    if (results.length === 0) {
      Alert.alert('Could Not Read SMS', 'Please make sure the SMS contains an amount like "INR 450" or "₹450".');
      return;
    }
    setParsedList(results);
    setSaved(false);
  };

  const handleSave = async () => {
    if (parsedList.length === 0) return;
    try {
      const now = new Date();
      const localDate = formatLocalTimestamp(now);
      const createdAt = now.toISOString();

      await db.withTransactionAsync(async () => {
        for (let i = 0; i < parsedList.length; i++) {
          const item = parsedList[i];
          const id = `tx-sms-${Date.now()}-${i}`;
          await db.runAsync(
            `INSERT INTO transactions (id, accountId, categoryId, amount, type, date, note, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [id, 'default-wallet', item.categoryId, item.amount, item.type, localDate, item.note, createdAt]
          );
        }
      });
      setSaved(true);
      const msg =
        parsedList.length === 1
          ? `We recorded your ${parsedList[0].type} of ₹${parsedList[0].amount} for "${parsedList[0].note}".`
          : `Saved ${parsedList.length} SMS transactions!`;
      Alert.alert('Saved! ✅', msg);
    } catch (e) {
      console.error(e);
      Alert.alert('Oops!', 'We could not save the transaction. Please try again.');
    }
  };

  const handleReset = () => { setSmsText(''); setParsedList([]); setSaved(false); };

  const parsed = parsedList[0] || null;
  const txColor = parsed?.type === 'expense' ? theme.danger : theme.success;

  return (
      <KeyboardAvoidingView 
      style={{ flex: 1, backgroundColor: theme.background }} 
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 48, paddingBottom: 12, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7}
          style={{ marginRight: 12, backgroundColor: theme.surface, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }}>
          <ArrowLeft size={18} color={theme.ink} />
        </TouchableOpacity>
        <Text style={{ fontSize: 18, fontWeight: '900', color: theme.ink , fontFamily: 'FjallaOne_400Regular'}}>SMS Parser 📱</Text>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }} showsVerticalScrollIndicator={false}>

        {/* Info banner */}
        <View style={{ backgroundColor: theme.primary + '15', borderRadius: 12, padding: 12, marginBottom: 16, flexDirection: 'row', gap: 10 }}>
          <MessageSquare size={16} color={theme.primary} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: theme.primary, marginBottom: 2 , fontFamily: 'FjallaOne_400Regular'}}>Paste your bank SMS</Text>
            <Text style={{ fontSize: 11, color: theme.primary, opacity: 0.8, lineHeight: 16 , fontFamily: 'FjallaOne_400Regular'}}>
              Copy the SMS from your Messages app and paste it below. We'll extract the amount and type automatically.
            </Text>
          </View>
        </View>

        {/* SMS Input */}
        <View style={{ backgroundColor: theme.card, borderRadius: 16, borderWidth: 1, borderColor: theme.border, marginBottom: 16, overflow: 'hidden' }}>
          <TextInput
            style={{ padding: 14, color: theme.ink, fontSize: 13, minHeight: 100, textAlignVertical: 'top', lineHeight: 20, fontWeight: '500' }}
            placeholder={'Paste one or multiple bank SMS messages (separated by blank lines)\ne.g. Your A/c XX1234 is debited by INR 450.00 at ZOMATO'}
            placeholderTextColor={theme.muted}
            multiline
            value={smsText}
            onChangeText={(t) => { setSmsText(t); setParsedList([]); setSaved(false); }}
          />
        </View>

        {/* Parse button */}
        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 20 }}>
          <TouchableOpacity onPress={handleReset} activeOpacity={0.7}
            style={{ backgroundColor: theme.surface, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <RefreshCw size={14} color={theme.muted} />
            <Text style={{ color: theme.muted, fontWeight: '700', fontSize: 13 , fontFamily: 'FjallaOne_400Regular'}}>Clear</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={handleParse} activeOpacity={0.85} style={{ flex: 1, borderRadius: 16, overflow: 'hidden' }}>
            <LinearGradient
              colors={theme.primaryGradient}
              start={Gradients.diagonal.start}
              end={Gradients.diagonal.end}
              style={{ paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
            >
              <MessageSquare size={16} color="#fff" />
              <Text style={{ color: '#fff', fontWeight: '900', fontSize: 14 , fontFamily: 'FjallaOne_400Regular'}}>Extract Data</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* Parsed result card(s) */}
        {parsedList.length > 0 && (
          <View style={{ backgroundColor: theme.card, borderRadius: 16, borderWidth: 2, borderColor: txColor + '50', overflow: 'hidden', marginBottom: 16 }}>
            <View style={{ height: 4, backgroundColor: txColor }} />
            <View style={{ padding: 14 }}>
              <Text style={{ fontSize: 10, fontWeight: '800', color: theme.muted, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 12 , fontFamily: 'FjallaOne_400Regular'}}>
                {saved ? '✅ Saved!' : `Detected ${parsedList.length} Transaction${parsedList.length > 1 ? 's' : ''}`}
              </Text>
              {parsedList.map((item, idx) => {
                const itemColor = item.type === 'expense' ? theme.danger : theme.success;
                return (
                  <View key={idx} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12, paddingBottom: idx < parsedList.length - 1 ? 10 : 0, borderBottomWidth: idx < parsedList.length - 1 ? 1 : 0, borderBottomColor: theme.border }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: theme.ink, marginBottom: 4 , fontFamily: 'FjallaOne_400Regular'}}>{item.note}</Text>
                      <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 16, backgroundColor: itemColor + '20', alignSelf: 'flex-start' }}>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: itemColor, textTransform: 'capitalize' , fontFamily: 'FjallaOne_400Regular'}}>{item.type}</Text>
                      </View>
                    </View>
                    <Text style={{ fontSize: 20, fontWeight: '900', color: itemColor, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}>
                      {item.type === 'expense' ? '−' : '+'}₹{item.amount.toLocaleString('en-IN')}
                    </Text>
                  </View>
                );
              })}

              {!saved && (
                <TouchableOpacity onPress={handleSave} activeOpacity={0.85}
                  style={{ backgroundColor: txColor, padding: 12, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                  <Check size={16} color="#fff" strokeWidth={3} />
                  <Text style={{ color: '#fff', fontWeight: '900', fontSize: 14 , fontFamily: 'FjallaOne_400Regular'}}>
                    {parsedList.length > 1 ? `Save All (${parsedList.length})` : 'Save Transaction'}
                  </Text>
                </TouchableOpacity>
              )}

              {saved && (
                <TouchableOpacity onPress={() => router.back()} activeOpacity={0.85}
                  style={{ backgroundColor: theme.success, padding: 14, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <Check size={20} color="#fff" strokeWidth={3} />
                  <Text style={{ color: '#fff', fontWeight: '900', fontSize: 16 , fontFamily: 'FjallaOne_400Regular'}}>Done! Go Back</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
