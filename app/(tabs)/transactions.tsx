import { View, Text, TouchableOpacity, FlatList, TextInput } from 'react-native';
import { CustomAlert as Alert } from '../../utils/alert';
import { useAppTheme } from '../../store/useThemeStore';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { Transaction } from '../../types/database';
import { Link, router, useFocusEffect } from 'expo-router';
import { Plus, ReceiptText, Coffee, Car, ShoppingBag, Book, Heart, FileText, Smile, MoreHorizontal, Briefcase, Laptop, Gift, CircleDashed, ChevronLeft, ChevronRight, Smartphone, CreditCard, Search, X } from 'lucide-react-native';
import { Colors, Gradients } from '../../constants/Colors';
import { LinearGradient } from 'expo-linear-gradient';
import { ReportView } from '../../components/report/ReportView';
import { getMonthRange, getDisplayMonth, addMonths } from '../../utils/dateUtils';
import { useSettingsStore } from '../../store/useSettingsStore';
import { animateLayout } from '../../utils/animations';

const IconMap: Record<string, any> = {
  coffee: Coffee, car: Car, bag: ShoppingBag, book: Book, heart: Heart, 
  file: FileText, smile: Smile, more: MoreHorizontal, briefcase: Briefcase, 
  laptop: Laptop, gift: Gift, smartphone: Smartphone, 'credit-card': CreditCard
};

type TxWithCategory = Transaction & { categoryName?: string; categoryIcon?: string; categoryColor?: string; };

export default function Transactions() {
  const { theme } = useAppTheme();
  const db = useSQLiteContext();
  const [transactions, setTransactions] = useState<TxWithCategory[]>([]);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<'list' | 'report'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const { monthStartDay, loadSettings, loaded: settingsLoaded } = useSettingsStore();

  useFocusEffect(
    useCallback(() => {
      if (!settingsLoaded) loadSettings(db);
      else loadTransactions(currentDate);
    }, [currentDate, settingsLoaded, monthStartDay])
  );

  const loadTransactions = async (date: Date) => {
    try {
      const { start, end } = getMonthRange(date, monthStartDay);
      const allTx = await db.getAllAsync<TxWithCategory>(`
        SELECT t.*, c.name as categoryName, c.icon as categoryIcon, c.color as categoryColor 
        FROM transactions t 
        LEFT JOIN categories c ON t.categoryId = c.id 
        WHERE t.date >= ? AND t.date < ?
        ORDER BY date DESC
      `, [start, end]);
      setTransactions(allTx);
    } catch (e) { console.error(e); }
  };

  const nextMonth = () => {
    setCurrentDate(prev => addMonths(prev, 1));
  };

  const prevMonth = () => {
    setCurrentDate(prev => addMonths(prev, -1));
  };

  const deleteTransaction = async (id: string) => {
    try {
      await db.runAsync('DELETE FROM transactions WHERE id = ?', [id]);
      loadTransactions(currentDate);
    } catch (e) {
      console.error('Delete failed', e);
      Alert.alert('Oops!', 'We could not delete the transaction. Please try again.');
    }
  };

  const handleAction = (id: string) => {
    Alert.alert(
      'Transaction Actions ⚙️',
      'What would you like to do with this transaction?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Edit', onPress: () => router.navigate({ pathname: '/add-transaction', params: { id } } as any) },
        { text: 'Delete', style: 'destructive', onPress: () => deleteTransaction(id) },
      ]
    );
  };

  const now = new Date();
  const { start: viewStart } = getMonthRange(currentDate, monthStartDay);
  const { start: currentStart } = getMonthRange(now, monthStartDay);
  const isCurrentMonth = viewStart === currentStart;

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (!q) return true;
      return (
        (tx.note || '').toLowerCase().includes(q) ||
        (tx.categoryName || '').toLowerCase().includes(q) ||
        String(tx.amount).includes(q)
      );
    });
  }, [transactions, searchQuery, typeFilter]);

  const renderItem = useCallback(({ item }: { item: TxWithCategory }) => {
    const isExp = item.type === 'expense';
    const amountColor = isExp ? theme.danger : theme.success;
    
    // Category Fallbacks
    const catColor = item.categoryColor || amountColor;
    const initial = (item.note || 'T').charAt(0).toUpperCase();
    const IconComp = item.categoryIcon ? (IconMap[item.categoryIcon] || CircleDashed) : null;

    return (
      <TouchableOpacity
        onLongPress={() => handleAction(item.id)}
        delayLongPress={350}
        activeOpacity={0.7}
        style={{
          flexDirection: 'row', alignItems: 'center',
          paddingHorizontal: 16, paddingVertical: 16,
          backgroundColor: theme.card,
          marginBottom: 12,
          borderRadius: 24,
          borderWidth: 1,
          borderColor: theme.border,
          shadowColor: '#1E1B4B', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 10, elevation: 2
        }}
      >
        <View style={{
          width: 52, height: 52, borderRadius: 26, marginRight: 14,
          backgroundColor: catColor + '20', alignItems: 'center', justifyContent: 'center',
          borderWidth: 1, borderColor: catColor + '40'
        }}>
          {IconComp ? <IconComp size={22} color={catColor} strokeWidth={2.5} /> : <Text style={{ fontSize: 20, fontWeight: '900', color: catColor , fontFamily: 'FjallaOne_400Regular'}}>{initial}</Text>}
        </View>
        
        <View style={{ flex: 1, marginRight: 10 }}>
          <Text style={{ fontSize: 16, fontWeight: '800', color: theme.ink, marginBottom: 4 , fontFamily: 'FjallaOne_400Regular'}} numberOfLines={1}>
            {item.note || 'Transaction'}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {item.categoryName && (
              <View style={{ backgroundColor: theme.surface, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 }}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: theme.muted, textTransform: 'uppercase' , fontFamily: 'FjallaOne_400Regular'}}>{item.categoryName}</Text>
              </View>
            )}
            <Text style={{ fontSize: 12, fontWeight: '600', color: theme.muted , fontFamily: 'FjallaOne_400Regular'}}>
              {new Date(item.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
            </Text>
          </View>
        </View>
        
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontSize: 17, fontWeight: '900', color: amountColor, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}>
            {isExp ? '−' : '+'}₹{item.amount.toLocaleString('en-IN')}
          </Text>
        </View>
      </TouchableOpacity>
    );
  }, [theme]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      {/* Header */}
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
          zIndex: 10,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={{ fontSize: 32, fontWeight: '900', color: '#FFFFFF', letterSpacing: -1 , fontFamily: 'FjallaOne_400Regular'}}>History</Text>
            <Text style={{ fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.8)', marginTop: 4 , fontFamily: 'FjallaOne_400Regular'}}>View past transactions</Text>
          </View>
          
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 20, padding: 4 }}>
            <TouchableOpacity onPress={prevMonth} style={{ padding: 6, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 16 }}>
              <ChevronLeft size={20} color="#FFFFFF" />
            </TouchableOpacity>
            
            <Text style={{ marginHorizontal: 12, fontSize: 14, fontWeight: '800', color: '#FFFFFF', fontFamily: 'FjallaOne_400Regular', minWidth: 80, textAlign: 'center' }}>
              {getDisplayMonth(currentDate, monthStartDay)}
            </Text>
            
            <TouchableOpacity onPress={nextMonth} disabled={isCurrentMonth} style={{ padding: 6, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 16, opacity: isCurrentMonth ? 0.3 : 1 }}>
              <ChevronRight size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 24, padding: 4, marginTop: 24 }}>
          <TouchableOpacity 
            onPress={() => { animateLayout(); setViewMode('list'); }}
            activeOpacity={0.8}
            style={{ flex: 1, paddingVertical: 10, alignItems: 'center', backgroundColor: viewMode === 'list' ? 'rgba(255,255,255,0.25)' : 'transparent', borderRadius: 20 }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF', fontFamily: 'FjallaOne_400Regular' }}>List</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            onPress={() => { animateLayout(); setViewMode('report'); }}
            activeOpacity={0.8}
            style={{ flex: 1, paddingVertical: 10, alignItems: 'center', backgroundColor: viewMode === 'report' ? 'rgba(255,255,255,0.25)' : 'transparent', borderRadius: 20 }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF', fontFamily: 'FjallaOne_400Regular' }}>Report</Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      {/* Content Area */}
      {viewMode === 'list' ? (
        <View style={{ flex: 1, marginHorizontal: 20, marginTop: 10 }}>
          {/* Search & Type Filter */}
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.card, borderRadius: 16, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 12, marginTop: 6, marginBottom: 10 }}>
            <Search size={16} color={theme.muted} />
            <TextInput
              style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 8, color: theme.ink, fontSize: 14, fontFamily: 'Inter_400Regular' }}
              placeholder="Search note, category, or amount..."
              placeholderTextColor={theme.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {!!searchQuery && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <X size={16} color={theme.muted} />
              </TouchableOpacity>
            )}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
            {(['all', 'expense', 'income'] as const).map((t) => (
              <TouchableOpacity key={t} onPress={() => { animateLayout(); setTypeFilter(t); }}
                style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, borderWidth: 1, backgroundColor: typeFilter === t ? theme.primary : theme.card, borderColor: typeFilter === t ? theme.primary : theme.border }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: typeFilter === t ? '#fff' : theme.muted, textTransform: 'capitalize', fontFamily: 'Inter_600SemiBold' }}>{t}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <FlatList
            data={filteredTransactions}
            renderItem={renderItem}
            showsVerticalScrollIndicator={false}
            keyExtractor={(item) => item.id}
            initialNumToRender={12}
            maxToRenderPerBatch={10}
            windowSize={7}
            removeClippedSubviews
            contentContainerStyle={{ paddingBottom: 24, paddingTop: 10 }}
            ListEmptyComponent={
              <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 100, paddingHorizontal: 40 }}>
                <View style={{
                  width: 88, height: 88, borderRadius: 44, marginBottom: 24,
                  backgroundColor: theme.surface,
                  alignItems: 'center', justifyContent: 'center',
                  borderWidth: 2, borderColor: theme.border, borderStyle: 'dashed'
                }}>
                  <ReceiptText size={40} color={theme.muted} strokeWidth={1.5} />
                </View>
                <Text style={{ fontSize: 20, fontWeight: '800', color: theme.ink, marginBottom: 8 , fontFamily: 'FjallaOne_400Regular'}}>Ghost town 👻</Text>
                <Text style={{ fontSize: 15, color: theme.muted, textAlign: 'center', lineHeight: 22, fontWeight: '500' , fontFamily: 'FjallaOne_400Regular'}}>
                  Every rupee you spend or earn will show up here. Add one now!
                </Text>
              </View>
            }
          />
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <ReportView transactions={transactions} />
        </View>
      )}

      {/* FAB */}
      <Link href="/add-transaction" asChild>
        <TouchableOpacity activeOpacity={0.85} style={{
          position: 'absolute', bottom: 24, right: 24,
          shadowColor: theme.primary, shadowOpacity: 0.5, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 12
        }}>
          <LinearGradient
            colors={theme.primaryGradient}
            start={Gradients.diagonal.start}
            end={Gradients.diagonal.end}
            style={{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' }}
          >
            <Plus size={32} color="#fff" strokeWidth={3.5} />
          </LinearGradient>
        </TouchableOpacity>
      </Link>
    </View>
  );
}
