import { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { X, UserPlus, CheckCircle2, Clock, User } from 'lucide-react-native';
import { useAppTheme } from '../store/useThemeStore';
import { CloudUserProfile } from '../types/database';
import { lookupCloudProfileByPhone } from '../store/useProfileStore';
import { isValidPhone, normalizePhone } from '../utils/phone';

export interface AddCloudMemberResult {
  name: string;
  phone: string | null;
  matchedProfile: CloudUserProfile | null;
}

interface Props {
  visible: boolean;
  title?: string;
  submitLabel?: string;
  initialName?: string;
  initialPhone?: string;
  onClose: () => void;
  onSubmit: (result: AddCloudMemberResult) => Promise<void>;
}

export function AddCloudMemberModal({
  visible,
  title = 'Add Member',
  submitLabel = 'Add Member',
  initialName = '',
  initialPhone = '',
  onClose,
  onSubmit,
}: Props) {
  const { theme } = useAppTheme();
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [matchedProfile, setMatchedProfile] = useState<CloudUserProfile | null>(null);
  const [lookupDoneFor, setLookupDoneFor] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setName(initialName);
      setPhone(normalizePhone(initialPhone));
      setMatchedProfile(null);
      setLookupDoneFor('');
      setErrorMsg(null);
      setSubmitting(false);
    }
  }, [visible, initialName, initialPhone]);

  useEffect(() => {
    if (!visible) return;
    const clean = normalizePhone(phone);
    if (!isValidPhone(clean)) {
      setMatchedProfile(null);
      setLookupDoneFor('');
      setLookupLoading(false);
      return;
    }

    let cancelled = false;
    setLookupLoading(true);
    const timer = setTimeout(async () => {
      try {
        const found = await lookupCloudProfileByPhone(clean);
        if (cancelled) return;
        setMatchedProfile(found);
        setLookupDoneFor(clean);
        if (found?.name && !name.trim()) {
          setName(found.name);
        }
      } catch {
        if (!cancelled) {
          setMatchedProfile(null);
          setLookupDoneFor(clean);
        }
      } finally {
        if (!cancelled) setLookupLoading(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phone, visible]);

  const handleSave = async () => {
    setErrorMsg(null);
    const cleanName = name.trim();
    const cleanPhone = normalizePhone(phone);

    if (cleanPhone && !isValidPhone(cleanPhone)) {
      setErrorMsg('Enter a valid 10-digit mobile number, or leave it blank.');
      return;
    }

    const finalName = cleanName || matchedProfile?.name || '';
    if (!finalName) {
      setErrorMsg('Please enter a name for this member.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: finalName,
        phone: cleanPhone || null,
        matchedProfile: cleanPhone ? matchedProfile : null,
      });
      onClose();
    } catch (e: any) {
      setErrorMsg(e?.message || 'Could not add member. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const cleanPhone = normalizePhone(phone);
  const phoneReady = isValidPhone(cleanPhone);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={onClose}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={{
              backgroundColor: theme.background,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 24,
              paddingBottom: Platform.OS === 'ios' ? 40 : 24,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: theme.primary + '18', alignItems: 'center', justifyContent: 'center' }}>
                  <UserPlus size={18} color={theme.primary} />
                </View>
                <Text style={{ fontSize: 19, fontWeight: '900', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>
                  {title}
                </Text>
              </View>
              <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={22} color={theme.muted} />
              </TouchableOpacity>
            </View>

            <Text style={{ fontSize: 12, color: theme.muted, marginBottom: 16, lineHeight: 18, fontFamily: 'FjallaOne_400Regular' }}>
              Enter a mobile number to find & auto-add them in their app (no room code needed), or leave it blank to add a guest by name only.
            </Text>

            <Text style={{ color: theme.muted, fontWeight: '700', marginBottom: 6, fontSize: 12, fontFamily: 'FjallaOne_400Regular' }}>
              MOBILE NUMBER (OPTIONAL)
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.card, borderWidth: 1, borderColor: matchedProfile ? theme.success : theme.border, borderRadius: 16, paddingHorizontal: 14, marginBottom: 8 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.muted, marginRight: 8, fontFamily: 'FjallaOne_400Regular' }}>+91</Text>
              <TextInput
                style={{ flex: 1, paddingVertical: 12, color: theme.ink, fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] }}
                placeholder="9876543210"
                placeholderTextColor={theme.muted + '60'}
                keyboardType="phone-pad"
                maxLength={10}
                value={phone}
                onChangeText={(t) => {
                  setPhone(normalizePhone(t));
                  setErrorMsg(null);
                }}
              />
              {lookupLoading && <ActivityIndicator size="small" color={theme.primary} />}
            </View>

            {phoneReady && !lookupLoading && lookupDoneFor === cleanPhone && (
              matchedProfile ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.success + '15', borderRadius: 12, padding: 10, marginBottom: 14, borderWidth: 1, borderColor: theme.success + '35' }}>
                  <CheckCircle2 size={16} color={theme.success} />
                  <Text style={{ flex: 1, fontSize: 12, fontWeight: '700', color: theme.success, fontFamily: 'FjallaOne_400Regular' }}>
                    Found on PaisaPilot: {matchedProfile.name} — will be added automatically!
                  </Text>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.warning + '15', borderRadius: 12, padding: 10, marginBottom: 14, borderWidth: 1, borderColor: theme.warning + '35' }}>
                  <Clock size={16} color={theme.warning} />
                  <Text style={{ flex: 1, fontSize: 12, fontWeight: '700', color: theme.warning, fontFamily: 'FjallaOne_400Regular' }}>
                    Not on PaisaPilot yet — will auto-link as soon as they save this number.
                  </Text>
                </View>
              )
            )}

            <Text style={{ color: theme.muted, fontWeight: '700', marginBottom: 6, marginTop: phoneReady ? 0 : 8, fontSize: 12, fontFamily: 'FjallaOne_400Regular' }}>
              NAME *
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, borderRadius: 16, paddingHorizontal: 14, marginBottom: 16 }}>
              <User size={16} color={theme.muted} style={{ marginRight: 8 }} />
              <TextInput
                style={{ flex: 1, paddingVertical: 12, color: theme.ink, fontSize: 15, fontWeight: '600' }}
                placeholder="e.g. Arjun"
                placeholderTextColor={theme.muted + '60'}
                value={name}
                onChangeText={(t) => {
                  setName(t);
                  setErrorMsg(null);
                }}
              />
            </View>

            {errorMsg && (
              <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '700', marginBottom: 12, fontFamily: 'FjallaOne_400Regular' }}>
                {errorMsg}
              </Text>
            )}

            <TouchableOpacity
              onPress={handleSave}
              disabled={submitting}
              activeOpacity={0.85}
              style={{
                backgroundColor: theme.primary,
                padding: 15,
                borderRadius: 16,
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'row',
                gap: 8,
                opacity: submitting ? 0.7 : 1,
              }}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <UserPlus size={18} color="#fff" />
                  <Text style={{ color: '#fff', fontSize: 15, fontWeight: '800', fontFamily: 'FjallaOne_400Regular' }}>
                    {submitLabel}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </Modal>
  );
}
