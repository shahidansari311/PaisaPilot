import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CloudUserProfile, LiveSplitMember, LiveSplitExpense } from '../types/database';
import { supabase } from '../config/supabaseConfig';
import { normalizePhone } from '../utils/phone';

const STORAGE_KEY = 'live_split_groups';
const CACHE_KEY = 'live_split_cache';

export interface LocalLiveGroup {
  groupId: string;
  myMemberId: string;
  myName: string;
  groupName: string;
  joinedAt: string;
  cloudLinked?: boolean;
}

export interface LiveGroupCache {
  groupName: string;
  participants: LiveSplitMember[];
  expenses: LiveSplitExpense[];
  lastSynced: string;
}

export function mergeSyncedLiveGroups(
  current: LocalLiveGroup[],
  activeCloud: LocalLiveGroup[]
): LocalLiveGroup[] {
  const activeIds = new Set(activeCloud.map((g) => g.groupId));
  const mergedMap = new Map<string, LocalLiveGroup>();

  for (const g of activeCloud) {
    mergedMap.set(g.groupId, { ...g, cloudLinked: true });
  }

  // Keep legacy pre-migration local-only groups that were never cloud-linked
  for (const g of current) {
    if (!activeIds.has(g.groupId) && !g.cloudLinked) {
      mergedMap.set(g.groupId, g);
    }
  }

  return Array.from(mergedMap.values()).sort(
    (a, b) => new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime()
  );
}

interface LiveSplitState {
  groups: LocalLiveGroup[];
  loaded: boolean;
  syncingCloud: boolean;
  cachedGroupData: Record<string, LiveGroupCache>;
  loadGroups: () => Promise<void>;
  loadCache: () => Promise<void>;
  addGroup: (group: LocalLiveGroup) => Promise<void>;
  removeGroup: (groupId: string) => Promise<void>;
  getGroupById: (groupId: string) => LocalLiveGroup | undefined;
  setCachedGroup: (groupId: string, data: LiveGroupCache) => Promise<void>;
  getCachedGroup: (groupId: string) => LiveGroupCache | undefined;
  syncCloudGroups: (profile: CloudUserProfile) => Promise<LocalLiveGroup[]>;
  reset: () => void;
}

export const useLiveSplitStore = create<LiveSplitState>((set, get) => ({
  groups: [],
  loaded: false,
  syncingCloud: false,
  cachedGroupData: {},

  loadGroups: async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        set({ groups: JSON.parse(raw), loaded: true });
      } else {
        set({ loaded: true });
      }
    } catch (e) {
      console.error('Failed to load live split groups', e);
      set({ loaded: true });
    }
  },

  loadCache: async () => {
    try {
      const raw = await AsyncStorage.getItem(CACHE_KEY);
      if (raw) {
        set({ cachedGroupData: JSON.parse(raw) });
      }
    } catch (e) {
      console.error('Failed to load live split cache', e);
    }
  },

  addGroup: async (group: LocalLiveGroup) => {
    const current = get().groups;
    const existingIdx = current.findIndex((r) => r.groupId === group.groupId);
    const updated =
      existingIdx >= 0
        ? current.map((r, i) => (i === existingIdx ? { ...r, ...group } : r))
        : [group, ...current];
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    set({ groups: updated });
  },

  removeGroup: async (groupId: string) => {
    const updated = get().groups.filter((r) => r.groupId !== groupId);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    set({ groups: updated });

    const currentCache = { ...get().cachedGroupData };
    delete currentCache[groupId];
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(currentCache));
    set({ cachedGroupData: currentCache });
  },

  getGroupById: (groupId: string) => {
    return get().groups.find((r) => r.groupId === groupId);
  },

  setCachedGroup: async (groupId: string, data: LiveGroupCache) => {
    const updated = { ...get().cachedGroupData, [groupId]: data };
    set({ cachedGroupData: updated });
    try {
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error('Failed to write live split cache', e);
    }
  },

  getCachedGroup: (groupId: string) => {
    return get().cachedGroupData[groupId];
  },

  syncCloudGroups: async (profile: CloudUserProfile) => {
    const phone = normalizePhone(profile.phone);
    if (!profile.id && !phone) return get().groups;

    set({ syncingCloud: true });
    try {
      const filters: string[] = [];
      if (profile.id) filters.push(`user_profile_id.eq.${profile.id}`);
      if (phone) filters.push(`phone.eq.${phone}`);

      const { data: memberships, error: memErr } = await supabase
        .from('live_split_members')
        .select('id, group_id, name, joined_at, user_profile_id, phone, left_at')
        .or(filters.join(','))
        .is('left_at', null);

      if (memErr) throw memErr;

      const rows = memberships || [];
      if (rows.length === 0) {
        const mergedEmpty = mergeSyncedLiveGroups(get().groups, []);
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(mergedEmpty));
        set({ groups: mergedEmpty, loaded: true });
        return mergedEmpty;
      }

      // Claim any matched phone-only rows in the background
      const unlinkedIds = rows
        .filter((r) => !r.user_profile_id && profile.id)
        .map((r) => r.id);
      if (unlinkedIds.length > 0) {
        supabase
          .from('live_split_members')
          .update({ user_profile_id: profile.id })
          .in('id', unlinkedIds)
          .then(() => {});
      }

      const groupIds = Array.from(new Set(rows.map((r) => r.group_id)));
      const { data: groupRows, error: grpErr } = await supabase
        .from('live_split_groups')
        .select('id, name, created_at')
        .in('id', groupIds);

      if (grpErr) throw grpErr;

      const groupMap = new Map((groupRows || []).map((g) => [g.id, g]));
      const activeCloud: LocalLiveGroup[] = [];

      for (const m of rows) {
        const grp = groupMap.get(m.group_id);
        if (!grp) continue;
        activeCloud.push({
          groupId: grp.id,
          myMemberId: m.id,
          myName: m.name || profile.name,
          groupName: grp.name,
          joinedAt: m.joined_at || grp.created_at || new Date().toISOString(),
          cloudLinked: true,
        });
      }

      const merged = mergeSyncedLiveGroups(get().groups, activeCloud);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(merged));

      // Prune cached data for groups no longer present
      const validIds = new Set(merged.map((g) => g.groupId));
      const nextCache = { ...get().cachedGroupData };
      let cacheChanged = false;
      for (const key of Object.keys(nextCache)) {
        if (!validIds.has(key)) {
          delete nextCache[key];
          cacheChanged = true;
        }
      }
      if (cacheChanged) {
        await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(nextCache));
      }

      set({ groups: merged, cachedGroupData: nextCache, loaded: true });
      return merged;
    } catch (e) {
      console.warn('syncCloudGroups error:', e);
      return get().groups;
    } finally {
      set({ syncingCloud: false });
    }
  },

  reset: () => {
    set({ groups: [], cachedGroupData: {}, loaded: true, syncingCloud: false });
  },
}));
