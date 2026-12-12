import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../config/supabaseConfig';

const QUEUE_KEY = 'offline_mutation_queue';

export type OfflineMutation =
  | {
      id: string;
      scope: 'shared_room';
      roomCode: string;
      action: 'insert';
      payload: {
        paidByMemberId: string;
        paidByName: string;
        amount: number;
        description: string;
        date: string;
        createdAt: string;
      };
    }
  | {
      id: string;
      scope: 'shared_room';
      roomCode: string;
      action: 'toggle_paid';
      entryId: string;
      nextIsPaid: boolean;
    };

interface OfflineQueueState {
  queue: OfflineMutation[];
  loaded: boolean;
  loadQueue: () => Promise<void>;
  enqueue: (mutation: OfflineMutation) => Promise<void>;
  flushSharedRoom: (roomCode: string) => Promise<number>;
  clear: () => Promise<void>;
}

export const useOfflineQueueStore = create<OfflineQueueState>((set, get) => ({
  queue: [],
  loaded: false,

  loadQueue: async () => {
    try {
      const raw = await AsyncStorage.getItem(QUEUE_KEY);
      set({ queue: raw ? JSON.parse(raw) : [], loaded: true });
    } catch {
      set({ loaded: true });
    }
  },

  enqueue: async (mutation) => {
    const updated = [...get().queue, mutation];
    set({ queue: updated });
    try {
      await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error('Failed to persist offline queue', e);
    }
  },

  flushSharedRoom: async (roomCode) => {
    const pending = get().queue.filter(
      (m) => m.scope === 'shared_room' && m.roomCode === roomCode
    );
    if (pending.length === 0) return 0;

    let flushed = 0;
    const failedIds = new Set<string>();

    for (const item of pending) {
      try {
        if (item.action === 'insert') {
          const { error } = await supabase.from('room_entries').insert({
            room_code: item.roomCode,
            paid_by_member_id: item.payload.paidByMemberId,
            paid_by_name: item.payload.paidByName,
            amount: item.payload.amount,
            description: item.payload.description,
            date: item.payload.date,
            is_paid: false,
            created_at: item.payload.createdAt,
          });
          if (error) throw error;
          flushed++;
        } else if (item.action === 'toggle_paid') {
          // Skip temporary offline IDs that haven't been synced yet
          if (item.entryId.startsWith('offline-')) {
            flushed++;
            continue;
          }
          const { error } = await supabase
            .from('room_entries')
            .update({ is_paid: item.nextIsPaid })
            .eq('id', item.entryId);
          if (error) throw error;
          flushed++;
        }
      } catch {
        failedIds.add(item.id);
      }
    }

    const remaining = get().queue.filter(
      (m) => !(m.scope === 'shared_room' && m.roomCode === roomCode && !failedIds.has(m.id))
    );
    set({ queue: remaining });
    try {
      await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
    } catch {}
    return flushed;
  },

  clear: async () => {
    set({ queue: [], loaded: true });
    await AsyncStorage.removeItem(QUEUE_KEY);
  },
}));
