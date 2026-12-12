import { View, Text, TouchableOpacity, ScrollView, Linking } from 'react-native';
import { CustomAlert as Alert } from '../../utils/alert';
import { useAppTheme } from '../../store/useThemeStore';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { BorrowRecord, LendRecord } from '../../types/database';
import { Plus, HandCoins, Handshake, Clock, AlertTriangle, MessageCircle, Smartphone } from 'lucide-react-native';
import { Link, useFocusEffect, router } from 'expo-router';
import { Gradients } from '../../constants/Colors';
import { LinearGradient } from 'expo-linear-gradient';
import { buildPhoneUpiUri, extractTenDigitMobile, normalizeWhatsAppPhone } from '../../utils/upi';
import { animateLayout } from '../../utils/animations';

const WA_GREEN = '#25D366';

export default function BorrowLend() {
  const { theme } = useAppTheme();
  const db = useSQLiteContext();
  const [activeTab, setActiveTab] = useState<'borrowed' | 'lent'>('borrowed');
  const [borrowRecords, setBorrowRecords] = useState<BorrowRecord[]>([]);
  const [lendRecords, setLendRecords] = useState<LendRecord[]>([]);

  useFocusEffect(useCallback(() => { loadRecords(); }, []));

  const loadRecords = async () => {
    try {
      setBorrowRecords(await db.getAllAsync<BorrowRecord>('SELECT * FROM borrow_records ORDER BY createdAt DESC'));
      setLendRecords(await db.getAllAsync<LendRecord>('SELECT * FROM lend_records ORDER BY createdAt DESC'));
    } catch (e) { console.error(e); }
  };

  const deleteRecord = async (id: string, table: string) => {
    try {
      await db.runAsync(`DELETE FROM ${table} WHERE id = ?`, [id]);
      loadRecords();
    } catch (e) {
      Alert.alert('Oops!', 'We could not delete the record. Please try again.');
    }
  };

  const confirmDelete = (id: string, person: string) => {
    const table = activeTab === 'borrowed' ? 'borrow_records' : 'lend_records';
    Alert.alert('Delete Record? 🗑️', `Remove the record for ${person}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteRecord(id, table) },
    ]);
  };

  const sendWhatsApp = (record: BorrowRecord | LendRecord, type: 'borrowed' | 'lent') => {
    const amount = record.amount;
    const person = record.person;
    const formattedDate = new Date(record.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

    let message = '';
    if (type === 'lent') {
      message = `Bhai paise wapas kar de 🙏\n₹${amount} baaki hai. Jarurat hai `;
    } else {
      message = `Hey ${person}! Mai tere ₹${amount} rupey nahi bhula hoon. ${formattedDate} tak clear kar dunga! 🙏`;
    }

    // If phone is saved, open directly to their chat
    const phone = (record as any).phone;
    const fullPhone = normalizeWhatsAppPhone(phone);
    const url = fullPhone
      ? `whatsapp://send?phone=${fullPhone}&text=${encodeURIComponent(message)}`
      : `whatsapp://send?text=${encodeURIComponent(message)}`;

    Linking.canOpenURL(url).then(supported => {
      if (supported) Linking.openURL(url);
      else Alert.alert('WhatsApp Missing', 'We could not find WhatsApp on your phone.');
    }).catch(console.error);
  };

  const payViaUpi = async (record: BorrowRecord) => {
    const uri = buildPhoneUpiUri({
      phone: (record as any).phone,
      payeeName: record.person,
      amount: record.amount,
      note: `PaisaPilot settle with ${record.person}`,
    });
    if (!uri) return;
    try {
      const supported = await Linking.canOpenURL(uri);
      if (!supported) {
        Alert.alert('No UPI App Found', 'Install GPay, PhonePe, Paytm, or BHIM to pay via UPI.');
        return;
      }
      await Linking.openURL(uri);
      Alert.alert('Payment Completed?', `Mark ₹${record.amount.toLocaleString('en-IN')} to ${record.person} as settled?`, [
        { text: 'Not Yet', style: 'cancel' },
        {
          text: 'Mark Settled',
          onPress: async () => {
            await db.runAsync("UPDATE borrow_records SET amount = 0, status = 'settled' WHERE id = ?", [record.id]);
            loadRecords();
          },
        },
      ]);
    } catch {
      Alert.alert('Error', 'Could not launch UPI app.');
    }
  };

  const totalBorrowed = borrowRecords.filter(r => r.status === 'pending').reduce((s, r) => s + r.amount, 0);
  const totalLent = lendRecords.filter(r => r.status === 'pending').reduce((s, r) => s + r.amount, 0);
  const activeRecords = activeTab === 'borrowed' ? borrowRecords : lendRecords;
  const getDaysLeft = (dueDate: string) => Math.ceil((new Date(dueDate).getTime() - Date.now()) / 86400000);
  const activeAccent = activeTab === 'borrowed' ? theme.danger : theme.success;

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      {/* HEADER */}
      <LinearGradient
        colors={theme.headerGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          paddingTop: 56,
          paddingBottom: 20,
          paddingHorizontal: 24,
          borderBottomLeftRadius: 28,
          borderBottomRightRadius: 28,
          marginBottom: 0,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <View>
            <Text style={{ fontSize: 32, fontWeight: '900', color: '#FFFFFF', letterSpacing: -1 , fontFamily: 'FjallaOne_400Regular'}}>Debt Tracker</Text>
            <Text style={{ fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.8)', marginTop: 4 , fontFamily: 'FjallaOne_400Regular'}}>Long press a record to delete</Text>
          </View>
        </View>
      </LinearGradient>

      {/* SUMMARY */}
      <View style={{ flexDirection: 'row', paddingHorizontal: 16, paddingTop: 16, gap: 12, marginBottom: 16 }}>
        {[
          { label: 'Homies Owe Me', value: totalLent, color: theme.success },
          { label: 'I Owe Homies', value: totalBorrowed, color: theme.danger },
        ].map(({ label, value, color }) => (
          <View key={label} style={{ flex: 1, backgroundColor: theme.card, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: theme.border }}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: theme.muted, textTransform: 'uppercase', marginBottom: 6 , fontFamily: 'FjallaOne_400Regular'}}>{label}</Text>
            <Text style={{ fontSize: 22, fontWeight: '900', color, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}} adjustsFontSizeToFit numberOfLines={1}>
              ₹{value.toLocaleString('en-IN')}
            </Text>
          </View>
        ))}
      </View>

      {/* TAB TOGGLE */}
      <View style={{ marginHorizontal: 16, marginBottom: 16, backgroundColor: theme.surface, borderRadius: 18, padding: 5, flexDirection: 'row', borderWidth: 1, borderColor: theme.border }}>
        {(['borrowed', 'lent'] as const).map(tab => {
          const tabColor = tab === 'borrowed' ? theme.danger : theme.success;
          const isActive = activeTab === tab;
          return (
            <TouchableOpacity key={tab} onPress={() => { animateLayout(); setActiveTab(tab); }} activeOpacity={0.8}
              style={{ flex: 1, paddingVertical: 12, borderRadius: 14, alignItems: 'center', backgroundColor: isActive ? theme.card : 'transparent', elevation: isActive ? 2 : 0 }}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: isActive ? tabColor : theme.muted, textTransform: 'uppercase' , fontFamily: 'FjallaOne_400Regular'}}>
                {tab === 'borrowed' ? 'I Borrowed' : 'I Lent'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* LIST */}
      <ScrollView style={{ flex: 1, paddingHorizontal: 16 }} showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}>

        {activeRecords.length === 0 ? (
          <View style={{ backgroundColor: theme.card, borderRadius: 22, padding: 36, alignItems: 'center', borderWidth: 1, borderColor: theme.border, borderStyle: 'dashed', marginTop: 8 }}>
            <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: activeAccent + '15', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
              {activeTab === 'borrowed' ? <HandCoins size={32} color={activeAccent} /> : <Handshake size={32} color={activeAccent} />}
            </View>
            <Text style={{ fontSize: 17, fontWeight: '900', color: theme.ink, marginBottom: 6 , fontFamily: 'FjallaOne_400Regular'}}>No debts here! 🎉</Text>
            <Text style={{ fontSize: 13, color: theme.muted, textAlign: 'center', lineHeight: 20 , fontFamily: 'FjallaOne_400Regular'}}>
              Tap the + button to add a record.
            </Text>
          </View>
        ) : (
          activeRecords.map(record => {
            const daysLeft = getDaysLeft(record.dueDate);
            const isOverdue = daysLeft < 0;
            const isUrgent = daysLeft >= 0 && daysLeft <= 3;
            const urgColor = isOverdue ? theme.danger : isUrgent ? theme.warning : activeAccent;
            const isPending = record.status === 'pending';
            const validMobile = extractTenDigitMobile((record as any).phone);
            const hasPhone = Boolean((record as any).phone);

            return (
              <TouchableOpacity key={record.id}
                onPress={() => router.push({ pathname: '/edit-borrow-lend', params: { id: record.id, type: activeTab } } as any)}
                onLongPress={() => confirmDelete(record.id, record.person)}
                delayLongPress={350}
                activeOpacity={0.85}
                style={{ backgroundColor: theme.card, borderRadius: 22, marginBottom: 14, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' }}>
                {/* Urgency bar */}
                <View style={{ height: 4, backgroundColor: urgColor }} />
                <View style={{ padding: 16 }}>
                  {/* Top row */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                      <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: urgColor + '15', alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ fontSize: 18, fontWeight: '900', color: urgColor , fontFamily: 'FjallaOne_400Regular'}}>{record.person.charAt(0).toUpperCase()}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 17, fontWeight: '800', color: theme.ink , fontFamily: 'FjallaOne_400Regular'}}>{record.person}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
                          {isOverdue ? <AlertTriangle size={13} color={urgColor} /> : <Clock size={13} color={theme.muted} />}
                          <Text style={{ fontSize: 12, fontWeight: '700', color: isOverdue ? urgColor : theme.muted , fontFamily: 'FjallaOne_400Regular'}}>
                            {isOverdue ? `${Math.abs(daysLeft)}d late 💀` : daysLeft === 0 ? 'Due today 🚨' : `${daysLeft}d left ⏳`}
                          </Text>
                        </View>
                      </View>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ fontSize: 20, fontWeight: '900', color: activeAccent, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}>
                        ₹{record.amount.toLocaleString('en-IN')}
                      </Text>
                      <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: isPending ? theme.warning + '20' : theme.success + '20', marginTop: 5 }}>
                        <Text style={{ fontSize: 10, fontWeight: '800', textTransform: 'uppercase', color: isPending ? theme.warning : theme.success , fontFamily: 'FjallaOne_400Regular'}}>
                          {record.status}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Notes */}
                  {(record as any).notes ? (
                    <Text style={{ fontSize: 13, color: theme.muted, marginBottom: 12, backgroundColor: theme.surface, padding: 10, borderRadius: 10, fontWeight: '500' , fontFamily: 'FjallaOne_400Regular'}}>
                      "{(record as any).notes}"
                    </Text>
                  ) : null}

                  {/* Phone badge */}
                  {hasPhone && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                      <View style={{ backgroundColor: WA_GREEN + '20', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: WA_GREEN , fontFamily: 'FjallaOne_400Regular'}}>
                          📱 +91 {(record as any).phone}
                        </Text>
                      </View>
                    </View>
                  )}

                  {/* Action buttons */}
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity onPress={() => sendWhatsApp(record, activeTab)} activeOpacity={0.75}
                      style={{ flex: 1, backgroundColor: WA_GREEN + '15', paddingVertical: 11, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: WA_GREEN + '30' }}>
                      <MessageCircle size={17} color={WA_GREEN} />
                      <Text style={{ color: WA_GREEN, fontWeight: '800', fontSize: 13 , fontFamily: 'FjallaOne_400Regular'}}>
                        {hasPhone ? 'WhatsApp Chat' : 'WhatsApp'}
                      </Text>
                    </TouchableOpacity>
                    {activeTab === 'borrowed' && isPending && validMobile && (
                      <TouchableOpacity onPress={() => payViaUpi(record as BorrowRecord)} activeOpacity={0.75}
                        style={{ backgroundColor: theme.primary + '18', paddingHorizontal: 14, paddingVertical: 11, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: theme.primary + '35' }}>
                        <Smartphone size={16} color={theme.primary} />
                        <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 13, fontFamily: 'FjallaOne_400Regular' }}>Pay UPI</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {/* FAB — positioned above tab bar */}
      <Link href="/add-borrow-lend" asChild>
        <TouchableOpacity activeOpacity={0.85} style={{
          position: 'absolute', bottom: 24, right: 20,
          shadowColor: theme.primary, shadowOpacity: 0.5, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 12
        }}>
          <LinearGradient
            colors={theme.primaryGradient}
            start={Gradients.diagonal.start}
            end={Gradients.diagonal.end}
            style={{ width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' }}
          >
            <Plus size={28} color="#fff" strokeWidth={3.5} />
          </LinearGradient>
        </TouchableOpacity>
      </Link>
    </View>
  );
}
