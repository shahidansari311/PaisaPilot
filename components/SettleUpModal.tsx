import { View, Text, TouchableOpacity, Modal, TextInput, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { useEffect, useMemo, useState } from 'react';
import { X, Check, ArrowRight, Sparkles } from 'lucide-react-native';
import { useAppTheme } from '../store/useThemeStore';
import {
  allocateSettlementPayment,
  SplitExpenseInput,
  SplitParticipantInfo,
  SplitShareInput,
} from '../utils/splitCalculator';

export interface SettleParticipant {
  id: string;
  name: string;
}

export interface PendingSettlement {
  fromId: string;
  toId: string;
  amount: number;
}

interface Props {
  visible: boolean;
  participants: SettleParticipant[];
  expenses?: SplitExpenseInput[];
  sharesByExpenseId?: Record<string, SplitShareInput[]>;
  initialFromId?: string;
  initialToId?: string;
  initialAmount?: number;
  onClose: () => void;
  onConfirm: (transfers: PendingSettlement[]) => Promise<void> | void;
}

export function SettleUpModal({
  visible,
  participants,
  expenses = [],
  sharesByExpenseId = {},
  initialFromId,
  initialToId,
  initialAmount,
  onClose,
  onConfirm,
}: Props) {
  const { theme } = useAppTheme();
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState<string>('AUTO');
  const [amountStr, setAmountStr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (visible) {
      setFromId(initialFromId || participants[0]?.id || '');
      setToId(initialToId || 'AUTO');
      setAmountStr(initialAmount ? initialAmount.toFixed(2).replace(/\.00$/, '') : '');
    }
  }, [visible, initialFromId, initialToId, initialAmount, participants]);

  const parsedAmount = parseFloat(amountStr) || 0;

  const plannedTransfers: PendingSettlement[] = useMemo(() => {
    if (!fromId || parsedAmount <= 0) return [];
    if (toId !== 'AUTO') {
      if (!toId || toId === fromId) return [];
      return [{ fromId, toId, amount: Math.round(parsedAmount * 100) / 100 }];
    }
    const cleanParts: SplitParticipantInfo[] = participants.map((p) => ({ id: p.id, name: p.name }));
    return allocateSettlementPayment(fromId, parsedAmount, cleanParts, expenses, sharesByExpenseId).map(
      (t) => ({ fromId: t.fromId, toId: t.toId, amount: t.amount })
    );
  }, [fromId, toId, parsedAmount, participants, expenses, sharesByExpenseId]);

  const handleConfirm = async () => {
    if (plannedTransfers.length === 0) return;
    setSubmitting(true);
    try {
      await onConfirm(plannedTransfers);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit = plannedTransfers.length > 0 && !submitting;
  const nameOf = (id: string) => participants.find((p) => p.id === id)?.name || 'Unknown';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ backgroundColor: theme.elevated, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, borderTopWidth: 1, borderColor: theme.border, maxHeight: '90%' }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
            <Text style={{ fontSize: 20, fontWeight: '900', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>Record Settlement</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <X size={22} color={theme.muted} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <Text style={{ fontSize: 12, fontWeight: '700', color: theme.muted, marginBottom: 8 }}>WHO PAID</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
              {participants.map((p) => {
                const sel = fromId === p.id;
                return (
                  <TouchableOpacity key={p.id} onPress={() => setFromId(p.id)}
                    style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, borderWidth: 1, marginRight: 8, backgroundColor: sel ? theme.danger : theme.surface, borderColor: sel ? theme.danger : theme.border }}>
                    <Text style={{ color: sel ? '#fff' : theme.ink, fontWeight: '700', fontSize: 13 }}>{p.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <ArrowRight size={14} color={theme.success} />
              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.muted }}>PAID TO</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
              <TouchableOpacity onPress={() => setToId('AUTO')}
                style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, borderWidth: 1, marginRight: 8, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: toId === 'AUTO' ? theme.primary : theme.surface, borderColor: toId === 'AUTO' ? theme.primary : theme.border }}>
                <Sparkles size={13} color={toId === 'AUTO' ? '#fff' : theme.primary} />
                <Text style={{ color: toId === 'AUTO' ? '#fff' : theme.ink, fontWeight: '700', fontSize: 13 }}>Auto-Calculate All</Text>
              </TouchableOpacity>
              {participants
                .filter((p) => p.id !== fromId)
                .map((p) => {
                  const sel = toId === p.id;
                  return (
                    <TouchableOpacity key={p.id} onPress={() => setToId(p.id)}
                      style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, borderWidth: 1, marginRight: 8, backgroundColor: sel ? theme.success : theme.surface, borderColor: sel ? theme.success : theme.border }}>
                      <Text style={{ color: sel ? '#fff' : theme.ink, fontWeight: '700', fontSize: 13 }}>{p.name}</Text>
                    </TouchableOpacity>
                  );
                })}
            </ScrollView>

            <Text style={{ fontSize: 12, fontWeight: '700', color: theme.muted, marginBottom: 8 }}>AMOUNT PAID (₹)</Text>
            <TextInput
              style={{ backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 14, color: theme.ink, fontSize: 22, fontWeight: '800', marginBottom: 14 }}
              keyboardType="numeric"
              placeholder="0"
              placeholderTextColor={theme.muted}
              value={amountStr}
              onChangeText={setAmountStr}
            />

            {toId === 'AUTO' && plannedTransfers.length > 0 && (
              <View style={{ backgroundColor: theme.surface, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: theme.border, marginBottom: 16 }}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: theme.primary, marginBottom: 6, textTransform: 'uppercase' }}>
                  Auto-Calculated Distribution
                </Text>
                {plannedTransfers.map((t, idx) => (
                  <View key={idx} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
                    <Text style={{ fontSize: 13, color: theme.ink, fontWeight: '600' }}>
                      {nameOf(t.fromId)} → {nameOf(t.toId)}
                    </Text>
                    <Text style={{ fontSize: 13, color: theme.success, fontWeight: '800' }}>
                      ₹{t.amount.toFixed(2)}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            <TouchableOpacity
              onPress={handleConfirm}
              disabled={!canSubmit}
              style={{ backgroundColor: canSubmit ? theme.success : theme.surface, padding: 16, borderRadius: 18, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 8 }}
            >
              <Check size={18} color={canSubmit ? '#fff' : theme.muted} strokeWidth={3} />
              <Text style={{ color: canSubmit ? '#fff' : theme.muted, fontSize: 15, fontWeight: '800' }}>
                {submitting ? 'Saving...' : 'Save & Recalculate'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
