import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SQLiteDatabase } from 'expo-sqlite';

const BACKUP_TABLES = [
  'accounts',
  'categories',
  'transactions',
  'budgets',
  'borrow_records',
  'lend_records',
  'goals',
  'subscriptions',
  'reminders',
  'split_groups',
  'split_participants',
  'split_expenses',
  'split_shares',
  'roommate_ledgers',
  'roommate_entries',
  'app_settings',
] as const;

export interface PaisaPilotBackup {
  version: 1;
  exportedAt: string;
  tables: Record<string, Record<string, any>[]>;
  asyncStorage: {
    shared_rooms: string | null;
    live_split_groups: string | null;
  };
}

export function validateBackupPayload(raw: any): raw is PaisaPilotBackup {
  return Boolean(
    raw &&
      raw.version === 1 &&
      raw.tables &&
      typeof raw.tables === 'object' &&
      Array.isArray(raw.tables.transactions)
  );
}

export async function exportFullBackupJSON(db: SQLiteDatabase): Promise<void> {
  const tables: Record<string, Record<string, any>[]> = {};
  for (const table of BACKUP_TABLES) {
    tables[table] = await db.getAllAsync<Record<string, any>>(`SELECT * FROM ${table}`);
  }

  const [sharedRooms, liveGroups] = await Promise.all([
    AsyncStorage.getItem('shared_rooms'),
    AsyncStorage.getItem('live_split_groups'),
  ]);

  const payload: PaisaPilotBackup = {
    version: 1,
    exportedAt: new Date().toISOString(),
    tables,
    asyncStorage: {
      shared_rooms: sharedRooms,
      live_split_groups: liveGroups,
    },
  };

  const file = new File(Paths.cache, `PaisaPilot_Backup_${Date.now()}.json`);
  file.write(JSON.stringify(payload, null, 2));

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this platform.');
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: 'PaisaPilot Full Backup',
  });
}

export async function importFullBackupJSON(db: SQLiteDatabase): Promise<{ restoredRows: number } | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain'],
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const rawText = await new File(result.assets[0].uri).text();
  const parsed = JSON.parse(rawText);
  if (!validateBackupPayload(parsed)) {
    throw new Error('Invalid PaisaPilot backup file.');
  }

  let restoredRows = 0;

  await db.withTransactionAsync(async () => {
    for (const table of [...BACKUP_TABLES].reverse()) {
      await db.runAsync(`DELETE FROM ${table}`);
    }

    for (const table of BACKUP_TABLES) {
      const rows = parsed.tables[table] || [];
      for (const row of rows) {
        const cols = Object.keys(row);
        if (cols.length === 0) continue;
        const placeholders = cols.map(() => '?').join(', ');
        const values = cols.map((c) => row[c]);
        await db.runAsync(
          `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`,
          values
        );
        restoredRows++;
      }
    }
  });

  if (parsed.asyncStorage?.shared_rooms) {
    await AsyncStorage.setItem('shared_rooms', parsed.asyncStorage.shared_rooms);
  }
  if (parsed.asyncStorage?.live_split_groups) {
    await AsyncStorage.setItem('live_split_groups', parsed.asyncStorage.live_split_groups);
  }

  return { restoredRows };
}
