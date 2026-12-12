import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { CustomAlert as Alert } from '../utils/alert';
import { useAppTheme } from '../store/useThemeStore';
import { useState } from 'react';
import { router } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import Papa from 'papaparse';
import { File } from 'expo-file-system';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowLeft, UploadCloud, CheckCircle2 } from 'lucide-react-native';
import { Colors } from '../constants/Colors';
import { parseCSVRows } from '../utils/csvParser';

export default function CSVImport() {
  const { theme } = useAppTheme();
  const db = useSQLiteContext();
  const [isProcessing, setIsProcessing] = useState(false);
  const [results, setResults] = useState<{ imported: number; failed: number } | null>(null);

  const handlePickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'application/vnd.ms-excel'],
        copyToCacheDirectory: true,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        setIsProcessing(true);
        const fileContent = await new File(result.assets[0].uri).text();
        Papa.parse(fileContent, {
          header: true, skipEmptyLines: true,
          complete: async (parseResult: any) => {
            const { valid, failed: parseFailed } = parseCSVRows(parseResult.data || []);
            let imported = 0;
            let failed = parseFailed;

            await db.withTransactionAsync(async () => {
              for (const row of valid) {
                try {
                  const txId = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
                  await db.runAsync(
                    'INSERT INTO transactions (id, accountId, categoryId, amount, type, date, note, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                    [txId, 'default-wallet', row.categoryId, row.amount, row.type, row.date, row.note, new Date().toISOString()]
                  );
                  imported++;
                } catch {
                  failed++;
                }
              }
            });

            try {
              if (imported > 0) {
                await db.runAsync(`INSERT OR REPLACE INTO app_settings (key, value) VALUES ('has_imported_csv', 'true')`);
              }
            } catch (e) {}

            setIsProcessing(false);
            setResults({ imported, failed: failed + (parseResult.errors ? parseResult.errors.length : 0) });
            Alert.alert('Import Complete', `Successfully imported ${imported} transactions.`);
          },
          error: (error: any) => { setIsProcessing(false); Alert.alert('Parse Error', error.message); }
        });
      }
    } catch (e) { console.error(e); setIsProcessing(false); Alert.alert('Error', 'Failed to pick or process document.'); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 56, paddingBottom: 16, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7} style={{ marginRight: 12, padding: 4 }}>
          <ArrowLeft size={22} color={theme.ink} />
        </TouchableOpacity>
        <Text style={{ fontSize: 18, fontWeight: '800', color: theme.ink , fontFamily: 'FjallaOne_400Regular'}}>Import CSV</Text>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, alignItems: 'center', justifyContent: 'center', flexGrow: 1 }}>
        {!results ? (
          <TouchableOpacity
            onPress={handlePickDocument}
            disabled={isProcessing}
            activeOpacity={0.7}
            style={{ width: '100%', padding: 40, borderRadius: 20, borderWidth: 2, borderStyle: 'dashed', borderColor: isProcessing ? theme.muted : theme.primary, alignItems: 'center' }}
          >
            <UploadCloud size={56} color={theme.primary} />
            <Text style={{ marginTop: 20, fontSize: 18, fontWeight: '800', color: theme.ink, textAlign: 'center' , fontFamily: 'FjallaOne_400Regular'}}>
              {isProcessing ? 'Processing...' : 'Upload CSV Statement'}
            </Text>
            <Text style={{ color: theme.muted, textAlign: 'center', marginTop: 8, lineHeight: 20, fontSize: 13 , fontFamily: 'FjallaOne_400Regular'}}>
              Select a bank statement in CSV format. We'll automatically map the columns and import your transactions.
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: '100%', backgroundColor: theme.card, padding: 32, borderRadius: 20, borderWidth: 1, borderColor: theme.border, alignItems: 'center' }}>
            <CheckCircle2 size={56} color={theme.success} />
            <Text style={{ marginTop: 20, fontSize: 22, fontWeight: '900', color: theme.ink , fontFamily: 'FjallaOne_400Regular'}}>Import Complete</Text>
            <View style={{ flexDirection: 'row', gap: 48, marginTop: 20 }}>
              <View style={{ alignItems: 'center' }}>
                <Text style={{ fontSize: 32, fontWeight: '900', color: theme.success, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}>{results.imported}</Text>
                <Text style={{ color: theme.muted, marginTop: 4, fontWeight: '600' , fontFamily: 'FjallaOne_400Regular'}}>Imported</Text>
              </View>
              <View style={{ alignItems: 'center' }}>
                <Text style={{ fontSize: 32, fontWeight: '900', color: theme.danger, fontVariant: ['tabular-nums'] , fontFamily: 'FjallaOne_400Regular'}}>{results.failed}</Text>
                <Text style={{ color: theme.muted, marginTop: 4, fontWeight: '600' , fontFamily: 'FjallaOne_400Regular'}}>Failed</Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => setResults(null)}
              activeOpacity={0.7}
              style={{ marginTop: 24, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 18, backgroundColor: theme.surface }}
            >
              <Text style={{ color: theme.ink, fontWeight: '600' , fontFamily: 'FjallaOne_400Regular'}}>Import Another</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
