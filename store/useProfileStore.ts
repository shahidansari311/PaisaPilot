import { create } from 'zustand';
import { SQLiteDatabase } from 'expo-sqlite';
import { supabase } from '../config/supabaseConfig';
import { CloudUserProfile } from '../types/database';
import { isValidPhone, normalizePhone } from '../utils/phone';

const PROFILE_ID_KEY = 'user_profile_id';
const USER_NAME_KEY = 'user_name';
const USER_PHONE_KEY = 'user_phone';

export async function lookupCloudProfileByPhone(
  rawPhone: string
): Promise<CloudUserProfile | null> {
  const phone = normalizePhone(rawPhone);
  if (!isValidPhone(phone)) return null;
  const { data, error } = await supabase
    .from('user_profiles')
    .select('id, name, phone, created_at, updated_at')
    .eq('phone', phone)
    .maybeSingle();
  if (error) {
    console.warn('lookupCloudProfileByPhone error:', error.message);
    return null;
  }
  return data || null;
}

export async function claimPendingMemberships(profile: CloudUserProfile): Promise<void> {
  const phone = normalizePhone(profile.phone);
  if (!profile.id || !isValidPhone(phone)) return;

  const { error: rpcErr } = await supabase.rpc('claim_memberships_by_phone', {
    p_profile_id: profile.id,
    p_phone: phone,
  });

  if (rpcErr) {
    // Fallback if RPC migration hasn't been executed yet
    await Promise.all([
      supabase
        .from('live_split_members')
        .update({ user_profile_id: profile.id })
        .eq('phone', phone)
        .is('user_profile_id', null)
        .is('left_at', null),
      supabase
        .from('room_members')
        .update({ user_profile_id: profile.id })
        .eq('phone', phone)
        .is('user_profile_id', null)
        .is('left_at', null),
    ]);
  }
}

interface ProfileState {
  profile: CloudUserProfile | null;
  loaded: boolean;
  syncing: boolean;
  loadProfile: (db: SQLiteDatabase, refreshCloud?: boolean) => Promise<CloudUserProfile | null>;
  saveCloudProfile: (
    db: SQLiteDatabase,
    input: { name: string; phone: string }
  ) => Promise<CloudUserProfile>;
  hasRequiredProfile: () => boolean;
  reset: () => void;
}

export const useProfileStore = create<ProfileState>((set, get) => ({
  profile: null,
  loaded: false,
  syncing: false,

  loadProfile: async (db, refreshCloud = false) => {
    try {
      const [idRow, nameRow, phoneRow] = await Promise.all([
        db.getFirstAsync<{ value: string }>(
          `SELECT value FROM app_settings WHERE key = '${PROFILE_ID_KEY}'`
        ),
        db.getFirstAsync<{ value: string }>(
          `SELECT value FROM app_settings WHERE key = '${USER_NAME_KEY}'`
        ),
        db.getFirstAsync<{ value: string }>(
          `SELECT value FROM app_settings WHERE key = '${USER_PHONE_KEY}'`
        ),
      ]);

      const localName = nameRow?.value?.trim() || '';
      const localPhone = normalizePhone(phoneRow?.value || '');
      const localId = idRow?.value?.trim() || '';

      let localProfile: CloudUserProfile | null = null;
      if (localId && localName && isValidPhone(localPhone)) {
        localProfile = { id: localId, name: localName, phone: localPhone };
        set({ profile: localProfile, loaded: true });
      } else {
        set({ profile: null, loaded: true });
      }

      if (refreshCloud && localProfile) {
        try {
          const { data } = await supabase
            .from('user_profiles')
            .select('id, name, phone, created_at, updated_at')
            .eq('id', localProfile.id)
            .maybeSingle();

          if (data) {
            set({ profile: data, loaded: true });
            await db.runAsync(
              `INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)`,
              [USER_NAME_KEY, data.name]
            );
            await db.runAsync(
              `INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)`,
              [USER_PHONE_KEY, data.phone]
            );
            return data;
          }
        } catch {
          // Offline or unreachable — keep local cached profile
        }
      }

      return localProfile;
    } catch (e) {
      console.error('Failed to load profile', e);
      set({ loaded: true });
      return null;
    }
  },

  saveCloudProfile: async (db, input) => {
    const cleanName = input.name.trim();
    const cleanPhone = normalizePhone(input.phone);

    if (!cleanName) {
      throw new Error('Please enter your name.');
    }
    if (!isValidPhone(cleanPhone)) {
      throw new Error('Please enter a valid 10-digit mobile number.');
    }

    set({ syncing: true });
    try {
      const now = new Date().toISOString();
      const { data: existingByPhone, error: lookupErr } = await supabase
        .from('user_profiles')
        .select('id, name, phone, created_at, updated_at')
        .eq('phone', cleanPhone)
        .maybeSingle();

      if (lookupErr) throw lookupErr;

      let saved: CloudUserProfile;

      if (existingByPhone) {
        const { data: updated, error: updateErr } = await supabase
          .from('user_profiles')
          .update({ name: cleanName, updated_at: now })
          .eq('id', existingByPhone.id)
          .select('id, name, phone, created_at, updated_at')
          .single();
        if (updateErr || !updated) throw updateErr || new Error('Failed to update cloud profile.');
        saved = updated;
      } else {
        const { data: inserted, error: insertErr } = await supabase
          .from('user_profiles')
          .insert({
            name: cleanName,
            phone: cleanPhone,
            created_at: now,
            updated_at: now,
          })
          .select('id, name, phone, created_at, updated_at')
          .single();
        if (insertErr || !inserted) throw insertErr || new Error('Failed to save cloud profile.');
        saved = inserted;
      }

      await db.runAsync(
        `INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)`,
        [PROFILE_ID_KEY, saved.id]
      );
      await db.runAsync(
        `INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)`,
        [USER_NAME_KEY, saved.name]
      );
      await db.runAsync(
        `INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)`,
        [USER_PHONE_KEY, saved.phone]
      );

      set({ profile: saved, loaded: true });

      // Claim any groups/rooms where a friend previously added this mobile number
      await claimPendingMemberships(saved).catch((e) => {
        console.warn('claimPendingMemberships warning:', e);
      });

      return saved;
    } finally {
      set({ syncing: false });
    }
  },

  hasRequiredProfile: () => {
    const p = get().profile;
    return Boolean(p && p.id && p.name.trim() && isValidPhone(p.phone));
  },

  reset: () => {
    set({ profile: null, loaded: true, syncing: false });
  },
}));
