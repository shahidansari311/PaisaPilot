import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CloudUserProfile, SharedRoomEntry, SharedRoomMember } from '../types/database';
import { supabase } from '../config/supabaseConfig';
import { normalizePhone } from '../utils/phone';

const STORAGE_KEY = 'shared_rooms';
const CACHE_KEY = 'shared_room_cache';

export interface LocalSharedRoom {
  roomCode: string;
  myMemberId: string;
  myName: string;
  roomName: string;
  joinedAt: string;
  cloudLinked?: boolean;
}

export interface SharedRoomCache {
  members: Record<string, SharedRoomMember>;
  entries: SharedRoomEntry[];
  roomName: string;
  lastSynced: string;
}

export function mergeSyncedSharedRooms(
  current: LocalSharedRoom[],
  activeCloud: LocalSharedRoom[]
): LocalSharedRoom[] {
  const activeCodes = new Set(activeCloud.map((r) => r.roomCode));
  const mergedMap = new Map<string, LocalSharedRoom>();

  for (const r of activeCloud) {
    mergedMap.set(r.roomCode, { ...r, cloudLinked: true });
  }

  // Keep legacy pre-migration local-only rooms that were never cloud-linked
  for (const r of current) {
    if (!activeCodes.has(r.roomCode) && !r.cloudLinked) {
      mergedMap.set(r.roomCode, r);
    }
  }

  return Array.from(mergedMap.values()).sort(
    (a, b) => new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime()
  );
}

interface SharedRoomState {
  rooms: LocalSharedRoom[];
  loaded: boolean;
  syncingCloud: boolean;
  cachedRoomData: Record<string, SharedRoomCache>;
  loadRooms: () => Promise<void>;
  loadCache: () => Promise<void>;
  addRoom: (room: LocalSharedRoom) => Promise<void>;
  removeRoom: (roomCode: string) => Promise<void>;
  getRoomByCode: (roomCode: string) => LocalSharedRoom | undefined;
  setCachedRoom: (roomCode: string, data: SharedRoomCache) => Promise<void>;
  getCachedRoom: (roomCode: string) => SharedRoomCache | undefined;
  syncCloudRooms: (profile: CloudUserProfile) => Promise<LocalSharedRoom[]>;
  reset: () => void;
}

export const useSharedRoomStore = create<SharedRoomState>((set, get) => ({
  rooms: [],
  loaded: false,
  syncingCloud: false,
  cachedRoomData: {},

  loadRooms: async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        set({ rooms: JSON.parse(raw), loaded: true });
      } else {
        set({ loaded: true });
      }
    } catch (e) {
      console.error('Failed to load shared rooms', e);
      set({ loaded: true });
    }
  },

  loadCache: async () => {
    try {
      const raw = await AsyncStorage.getItem(CACHE_KEY);
      if (raw) {
        set({ cachedRoomData: JSON.parse(raw) });
      }
    } catch (e) {
      console.error('Failed to load shared room cache', e);
    }
  },

  addRoom: async (room: LocalSharedRoom) => {
    const current = get().rooms;
    const existingIdx = current.findIndex((r) => r.roomCode === room.roomCode);
    const updated =
      existingIdx >= 0
        ? current.map((r, i) => (i === existingIdx ? { ...r, ...room } : r))
        : [room, ...current];
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    set({ rooms: updated });
  },

  removeRoom: async (roomCode: string) => {
    const updated = get().rooms.filter((r) => r.roomCode !== roomCode);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    set({ rooms: updated });

    const currentCache = { ...get().cachedRoomData };
    delete currentCache[roomCode];
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(currentCache));
    set({ cachedRoomData: currentCache });
  },

  getRoomByCode: (roomCode: string) => {
    return get().rooms.find((r) => r.roomCode === roomCode);
  },

  setCachedRoom: async (roomCode: string, data: SharedRoomCache) => {
    const updated = { ...get().cachedRoomData, [roomCode]: data };
    set({ cachedRoomData: updated });
    try {
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error('Failed to write shared room cache', e);
    }
  },

  getCachedRoom: (roomCode: string) => {
    return get().cachedRoomData[roomCode];
  },

  syncCloudRooms: async (profile: CloudUserProfile) => {
    const phone = normalizePhone(profile.phone);
    if (!profile.id && !phone) return get().rooms;

    set({ syncingCloud: true });
    try {
      const filters: string[] = [];
      if (profile.id) filters.push(`user_profile_id.eq.${profile.id}`);
      if (phone) filters.push(`phone.eq.${phone}`);

      const { data: memberships, error: memErr } = await supabase
        .from('room_members')
        .select('id, room_code, name, joined_at, user_profile_id, phone, left_at')
        .or(filters.join(','))
        .is('left_at', null);

      if (memErr) throw memErr;

      const rows = memberships || [];
      if (rows.length === 0) {
        const mergedEmpty = mergeSyncedSharedRooms(get().rooms, []);
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(mergedEmpty));
        set({ rooms: mergedEmpty, loaded: true });
        return mergedEmpty;
      }

      // Claim any matched phone-only rows in the background
      const unlinkedIds = rows
        .filter((r) => !r.user_profile_id && profile.id)
        .map((r) => r.id);
      if (unlinkedIds.length > 0) {
        supabase
          .from('room_members')
          .update({ user_profile_id: profile.id })
          .in('id', unlinkedIds)
          .then(() => {});
      }

      const roomCodes = Array.from(new Set(rows.map((r) => r.room_code)));
      const { data: roomRows, error: roomErr } = await supabase
        .from('shared_rooms')
        .select('code, room_name, created_at')
        .in('code', roomCodes);

      if (roomErr) throw roomErr;

      const roomMap = new Map((roomRows || []).map((r) => [r.code, r]));
      const activeCloud: LocalSharedRoom[] = [];

      for (const m of rows) {
        const rm = roomMap.get(m.room_code);
        if (!rm) continue;
        activeCloud.push({
          roomCode: rm.code,
          myMemberId: m.id,
          myName: m.name || profile.name,
          roomName: rm.room_name || 'Shared Room',
          joinedAt: m.joined_at || rm.created_at || new Date().toISOString(),
          cloudLinked: true,
        });
      }

      const merged = mergeSyncedSharedRooms(get().rooms, activeCloud);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(merged));

      const validCodes = new Set(merged.map((r) => r.roomCode));
      const nextCache = { ...get().cachedRoomData };
      let cacheChanged = false;
      for (const key of Object.keys(nextCache)) {
        if (!validCodes.has(key)) {
          delete nextCache[key];
          cacheChanged = true;
        }
      }
      if (cacheChanged) {
        await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(nextCache));
      }

      set({ rooms: merged, cachedRoomData: nextCache, loaded: true });
      return merged;
    } catch (e) {
      console.warn('syncCloudRooms error:', e);
      return get().rooms;
    } finally {
      set({ syncingCloud: false });
    }
  },

  reset: () => {
    set({ rooms: [], cachedRoomData: {}, loaded: true, syncingCloud: false });
  },
}));
