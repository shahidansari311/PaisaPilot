import {
  View,
  Text,
  TouchableOpacity,
  Image,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { CustomAlert as Alert } from '../utils/alert';
import { useAppTheme } from '../store/useThemeStore';
import { useCallback, useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import {
  ArrowLeft,
  Camera,
  Image as ImageIcon,
  ArrowRight,
  ScanText,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Gradients } from '../constants/Colors';
import { LinearGradient } from 'expo-linear-gradient';
import { parseReceiptOcrText } from '../utils/receiptParser';

const MAX_OCR_BASE64_LEN = 1_100_000; // ~825 KB JPEG binary (safely below OCR.space 1024 KB cap)

type ScanStatus = 'idle' | 'scanning' | 'success' | 'warning' | 'error';

async function prepareReceiptForOcr(
  asset: ImagePicker.ImagePickerAsset
): Promise<{ uri: string; base64: string | null }> {
  try {
    let ctx = ImageManipulator.manipulate(asset.uri);
    if (asset.width > 1400) {
      ctx = ctx.resize({ width: 1400 });
    } else if (asset.height > 1800) {
      ctx = ctx.resize({ height: 1800 });
    }
    const firstRef = await ctx.renderAsync();
    const firstSaved = await firstRef.saveAsync({
      compress: 0.72,
      format: SaveFormat.JPEG,
      base64: true,
    });

    if (firstSaved.base64 && firstSaved.base64.length <= MAX_OCR_BASE64_LEN) {
      return { uri: firstSaved.uri, base64: firstSaved.base64 };
    }

    // Second pass if still too large (e.g., very tall stitched screenshot)
    const secondRef = await ImageManipulator.manipulate(firstSaved.uri)
      .resize({ width: 1000 })
      .renderAsync();
    const secondSaved = await secondRef.saveAsync({
      compress: 0.5,
      format: SaveFormat.JPEG,
      base64: true,
    });

    return {
      uri: secondSaved.uri || firstSaved.uri,
      base64: secondSaved.base64 || firstSaved.base64 || asset.base64 || null,
    };
  } catch {
    return { uri: asset.uri, base64: asset.base64 || null };
  }
}

async function callOcrSpace(
  base64: string,
  engine: '2' | '1'
): Promise<{ text: string; error: string | null }> {
  const form = new FormData();
  form.append('base64Image', `data:image/jpeg;base64,${base64}`);
  form.append('language', 'eng');
  form.append('isOverlayRequired', 'false');
  form.append('detectOrientation', 'true');
  form.append('scale', 'true');
  form.append('isTable', 'true');
  form.append('OCREngine', engine);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch('https://api.ocr.space/parse/image', {
      method: 'POST',
      headers: { apikey: process.env.EXPO_PUBLIC_OCR_SPACE_KEY || 'helloworld' },
      body: form,
      signal: controller.signal,
    });

    if (!res.ok) {
      return { text: '', error: `OCR server returned status ${res.status}` };
    }

    const json = await res.json();
    const errList = Array.isArray(json?.ErrorMessage)
      ? json.ErrorMessage
      : json?.ErrorMessage
        ? [String(json.ErrorMessage)]
        : [];
    const parsedResult = json?.ParsedResults?.[0];
    const parsedText: string =
      typeof parsedResult?.ParsedText === 'string' ? parsedResult.ParsedText.trim() : '';

    if (parsedText) {
      return { text: parsedText, error: null };
    }

    const parsedErr =
      typeof parsedResult?.ErrorMessage === 'string' && parsedResult.ErrorMessage.trim()
        ? parsedResult.ErrorMessage.trim()
        : '';
    const msg = errList[0] || parsedErr || 'No readable text found in this image.';
    return { text: '', error: msg };
  } catch (e: any) {
    if (e?.name === 'AbortError') {
      return { text: '', error: 'OCR request timed out. Check your internet connection and retry.' };
    }
    return { text: '', error: 'Offline or OCR service unreachable. Enter values manually or retry.' };
  } finally {
    clearTimeout(timeout);
  }
}

export default function ReceiptOcr() {
  const { theme } = useAppTheme();
  const [image, setImage] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState<ScanStatus>('idle');
  const [scanMessage, setScanMessage] = useState('');
  const [rawOcrText, setRawOcrText] = useState('');
  const [showRawText, setShowRawText] = useState(false);

  const activeScanIdRef = useRef(0);

  const runOcr = useCallback(async (base64: string | null) => {
    const scanId = ++activeScanIdRef.current;

    if (!base64) {
      setScanning(false);
      setScanStatus('error');
      setScanMessage('Could not encode receipt image for scanning. Try another photo or enter details manually.');
      return;
    }

    setScanning(true);
    setScanStatus('scanning');
    setScanMessage('Reading text from receipt...');

    // Try Engine 2 first (better for receipts/tables), fallback to Engine 1 if needed
    let result = await callOcrSpace(base64, '2');
    if (activeScanIdRef.current !== scanId) return;

    if (!result.text) {
      const fallback = await callOcrSpace(base64, '1');
      if (activeScanIdRef.current !== scanId) return;
      if (fallback.text) {
        result = fallback;
      }
    }

    if (result.text) {
      setRawOcrText(result.text);
      const parsed = parseReceiptOcrText(result.text);
      if (parsed.merchant) setMerchant(parsed.merchant);
      if (parsed.amount !== null) setAmount(String(parsed.amount));

      if (parsed.amount !== null && parsed.merchant) {
        setScanStatus('success');
        setScanMessage(`Detected ${parsed.merchant} • ₹${parsed.amount}`);
      } else if (parsed.amount !== null || parsed.merchant) {
        setScanStatus('warning');
        setScanMessage('Partial match found — please verify store name and total below.');
      } else {
        setScanStatus('warning');
        setScanMessage('Text detected, but total could not be identified. Tap "View Detected Text" or enter manually.');
      }
    } else {
      setScanStatus('error');
      setScanMessage(result.error || 'Could not extract text. Enter store and total manually.');
    }

    setScanning(false);
  }, []);

  const processSelectedAsset = useCallback(
    async (asset: ImagePicker.ImagePickerAsset) => {
      const scanId = ++activeScanIdRef.current;
      setImage(asset.uri);
      setImageBase64(null);
      setMerchant('');
      setAmount('');
      setRawOcrText('');
      setShowRawText(false);
      setScanning(true);
      setScanStatus('scanning');
      setScanMessage('Optimizing image for scan...');

      const prepared = await prepareReceiptForOcr(asset);
      if (activeScanIdRef.current !== scanId) return;

      setImage(prepared.uri);
      setImageBase64(prepared.base64);
      await runOcr(prepared.base64);
    },
    [runOcr]
  );

  // Recover Android camera/gallery result if the OS destroyed the activity while picker was open
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let mounted = true;
    (async () => {
      try {
        const pending = await ImagePicker.getPendingResultAsync();
        if (!mounted || !pending) return;
        if ('assets' in pending && !pending.canceled && pending.assets?.[0]?.uri) {
          await processSelectedAsset(pending.assets[0]);
        }
      } catch {}
    })();
    return () => {
      mounted = false;
    };
  }, [processSelectedAsset]);

  const pickImage = async () => {
    try {
      if (Platform.OS === 'ios') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted && !perm.canAskAgain) {
          Alert.alert('Gallery Permission Needed', 'Please allow photo library access in Settings to upload receipt images.');
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.9,
        base64: Platform.OS === 'web',
      });
      const asset = !result.canceled ? result.assets?.[0] : undefined;
      if (asset?.uri) {
        await processSelectedAsset(asset);
      }
    } catch (e: any) {
      Alert.alert('Gallery Error', e?.message || 'Could not open photo gallery.');
    }
  };

  const captureImage = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Camera Permission Needed',
          perm.canAskAgain
            ? 'Please allow camera access to capture receipt photos.'
            : 'Camera permission was denied. Enable it in Android/iOS app settings.'
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.9,
        base64: Platform.OS === 'web',
      });
      const asset = !result.canceled ? result.assets?.[0] : undefined;
      if (asset?.uri) {
        await processSelectedAsset(asset);
      }
    } catch (e: any) {
      Alert.alert('Camera Error', e?.message || 'Could not launch camera on this device.');
    }
  };

  const clearPhoto = () => {
    activeScanIdRef.current++;
    setImage(null);
    setImageBase64(null);
    setMerchant('');
    setAmount('');
    setScanning(false);
    setScanStatus('idle');
    setScanMessage('');
    setRawOcrText('');
    setShowRawText(false);
  };

  const continueToAddTransaction = () => {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) {
      Alert.alert('Enter Total', 'Enter the total amount from the receipt to log the expense.');
      return;
    }
    router.replace({
      pathname: '/add-transaction',
      params: {
        prefillType: 'expense',
        prefillAmount: String(amt),
        prefillNote: merchant.trim() || 'Receipt Expense',
      },
    } as any);
  };

  const statusColor =
    scanStatus === 'success'
      ? theme.success
      : scanStatus === 'error'
        ? theme.danger
        : scanStatus === 'warning'
          ? theme.warning
          : theme.primary;

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 20,
          paddingTop: 56,
          paddingBottom: 16,
          backgroundColor: theme.card,
          borderBottomWidth: 1,
          borderBottomColor: theme.border,
        }}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={{ marginRight: 12, padding: 4 }}
        >
          <ArrowLeft size={22} color={theme.ink} />
        </TouchableOpacity>
        <Text style={{ fontSize: 18, fontWeight: '800', color: theme.ink, fontFamily: 'FjallaOne_400Regular' }}>
          Scan Receipt
        </Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        {!image ? (
          <View
            style={{
              backgroundColor: theme.card,
              borderRadius: 20,
              padding: 28,
              alignItems: 'center',
              borderWidth: 2,
              borderStyle: 'dashed',
              borderColor: theme.border,
              marginBottom: 20,
            }}
          >
            <View
              style={{
                width: 68,
                height: 68,
                borderRadius: 34,
                backgroundColor: theme.surface,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 14,
              }}
            >
              <Camera size={30} color={theme.primary} />
            </View>
            <Text style={{ fontSize: 16, fontWeight: '800', color: theme.ink, marginBottom: 6, fontFamily: 'FjallaOne_400Regular' }}>
              Capture or Upload Receipt
            </Text>
            <Text style={{ color: theme.muted, textAlign: 'center', fontSize: 13, lineHeight: 20, marginBottom: 18, fontFamily: 'Inter_400Regular' }}>
              Snap a photo or upload a bill/UPI screenshot from gallery to auto-extract the store & total.
            </Text>
            <View style={{ flexDirection: 'row', gap: 12, width: '100%' }}>
              <TouchableOpacity
                onPress={captureImage}
                activeOpacity={0.8}
                style={{
                  flex: 1,
                  backgroundColor: theme.primary,
                  paddingVertical: 12,
                  borderRadius: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
              >
                <Camera size={16} color="#fff" />
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>Camera</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={pickImage}
                activeOpacity={0.8}
                style={{
                  flex: 1,
                  backgroundColor: theme.surface,
                  paddingVertical: 12,
                  borderRadius: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  borderWidth: 1,
                  borderColor: theme.border,
                }}
              >
                <ImageIcon size={16} color={theme.ink} />
                <Text style={{ color: theme.ink, fontWeight: '800', fontSize: 13 }}>Gallery</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={{ marginBottom: 16 }}>
            <Image
              source={{ uri: image }}
              style={{ width: '100%', height: 260, borderRadius: 20, backgroundColor: theme.surface }}
              resizeMode="contain"
            />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
              <TouchableOpacity
                onPress={() => runOcr(imageBase64)}
                disabled={scanning || !imageBase64}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: theme.primary + '18',
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 14,
                  opacity: scanning || !imageBase64 ? 0.65 : 1,
                }}
              >
                {scanning ? <ActivityIndicator size="small" color={theme.primary} /> : <ScanText size={15} color={theme.primary} />}
                <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '800' }}>
                  {scanning ? 'Scanning...' : 'Re-scan Text'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={clearPhoto}
                activeOpacity={0.7}
                style={{
                  backgroundColor: theme.surface,
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: theme.border,
                }}
              >
                <Text style={{ color: theme.ink, fontSize: 12, fontWeight: '700' }}>Change Photo</Text>
              </TouchableOpacity>
            </View>

            {scanStatus !== 'idle' && (
              <View
                style={{
                  marginTop: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  borderRadius: 12,
                  backgroundColor: statusColor + '14',
                  borderWidth: 1,
                  borderColor: statusColor + '35',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                {scanning ? (
                  <ActivityIndicator size="small" color={statusColor} />
                ) : scanStatus === 'success' ? (
                  <CheckCircle2 size={16} color={statusColor} />
                ) : (
                  <AlertCircle size={16} color={statusColor} />
                )}
                <Text style={{ flex: 1, fontSize: 12, fontWeight: '600', color: theme.ink, fontFamily: 'Inter_400Regular' }}>
                  {scanMessage}
                </Text>
              </View>
            )}

            {rawOcrText.length > 0 && (
              <View style={{ marginTop: 8 }}>
                <TouchableOpacity
                  onPress={() => setShowRawText((v) => !v)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: theme.primary }}>
                    {showRawText ? 'Hide Detected Text' : 'View Detected Text'}
                  </Text>
                  {showRawText ? <ChevronUp size={14} color={theme.primary} /> : <ChevronDown size={14} color={theme.primary} />}
                </TouchableOpacity>
                {showRawText && (
                  <View
                    style={{
                      marginTop: 4,
                      padding: 10,
                      borderRadius: 12,
                      backgroundColor: theme.surface,
                      borderWidth: 1,
                      borderColor: theme.border,
                    }}
                  >
                    <Text selectable style={{ fontSize: 11, color: theme.muted, lineHeight: 16 }}>
                      {rawOcrText}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        <View
          style={{
            backgroundColor: theme.card,
            borderRadius: 18,
            padding: 16,
            borderWidth: 1,
            borderColor: theme.border,
            marginBottom: 16,
          }}
        >
          <Text style={{ fontSize: 12, fontWeight: '700', color: theme.muted, marginBottom: 6 }}>MERCHANT / STORE</Text>
          <TextInput
            style={{
              backgroundColor: theme.surface,
              borderWidth: 1,
              borderColor: theme.border,
              borderRadius: 12,
              padding: 12,
              color: theme.ink,
              fontSize: 15,
              marginBottom: 12,
            }}
            placeholder="e.g. Reliance Smart, D-Mart"
            placeholderTextColor={theme.muted}
            value={merchant}
            onChangeText={setMerchant}
          />
          <Text style={{ fontSize: 12, fontWeight: '700', color: theme.muted, marginBottom: 6 }}>TOTAL AMOUNT (₹)</Text>
          <TextInput
            style={{
              backgroundColor: theme.surface,
              borderWidth: 1,
              borderColor: theme.border,
              borderRadius: 12,
              padding: 12,
              color: theme.ink,
              fontSize: 20,
              fontWeight: '800',
            }}
            placeholder="0"
            placeholderTextColor={theme.muted}
            keyboardType="numeric"
            value={amount}
            onChangeText={setAmount}
          />
        </View>

        <TouchableOpacity onPress={continueToAddTransaction} activeOpacity={0.85} style={{ borderRadius: 16, overflow: 'hidden' }}>
          <LinearGradient
            colors={theme.primaryGradient}
            start={Gradients.diagonal.start}
            end={Gradients.diagonal.end}
            style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, padding: 16 }}
          >
            <Text style={{ fontWeight: '800', fontSize: 16, color: '#fff' }}>Review & Save Expense</Text>
            <ArrowRight size={18} color="#fff" />
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}
