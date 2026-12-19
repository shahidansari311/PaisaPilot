-- Migration: Cloud User Profiles (No-OTP) & Auto-Synced Shared Rooms / Live Split Groups
-- Run this in your Supabase SQL Editor before using the new cloud profile and auto-invite features.

-- 1. Cloud user profiles (Name + normalized mobile number, no Auth/OTP required)
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_profiles_phone ON public.user_profiles(phone);

-- 2. Link live split groups to creator's cloud profile
ALTER TABLE public.live_split_groups
  ADD COLUMN IF NOT EXISTS created_by_profile_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL;

-- 3. Extend live split members for phone lookup, auto-linking & soft leave
ALTER TABLE public.live_split_members
  ADD COLUMN IF NOT EXISTS user_profile_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS added_by_profile_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS left_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_live_split_members_profile
  ON public.live_split_members(user_profile_id)
  WHERE left_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_live_split_members_phone
  ON public.live_split_members(phone)
  WHERE left_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_live_split_members_group_phone_active
  ON public.live_split_members(group_id, phone)
  WHERE phone IS NOT NULL AND left_at IS NULL;

-- 4. Link shared rooms to creator's cloud profile
ALTER TABLE public.shared_rooms
  ADD COLUMN IF NOT EXISTS created_by_profile_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL;

-- 5. Extend shared room members for phone lookup, auto-linking & soft leave
ALTER TABLE public.room_members
  ADD COLUMN IF NOT EXISTS user_profile_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS added_by_profile_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS left_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_room_members_profile
  ON public.room_members(user_profile_id)
  WHERE left_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_room_members_phone
  ON public.room_members(phone)
  WHERE left_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_room_members_room_phone_active
  ON public.room_members(room_code, phone)
  WHERE phone IS NOT NULL AND left_at IS NULL;

-- 6. RPC to atomically claim any pending memberships added by phone before user saved their profile
CREATE OR REPLACE FUNCTION public.claim_memberships_by_phone(
  p_profile_id UUID,
  p_phone TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF p_profile_id IS NULL OR p_phone IS NULL OR length(trim(p_phone)) = 0 THEN
    RETURN;
  END IF;

  UPDATE public.live_split_members
  SET user_profile_id = p_profile_id
  WHERE phone = p_phone
    AND user_profile_id IS NULL
    AND left_at IS NULL;

  UPDATE public.room_members
  SET user_profile_id = p_profile_id
  WHERE phone = p_phone
    AND user_profile_id IS NULL
    AND left_at IS NULL;
END;
$$;

-- 7. Ensure Realtime is enabled for instant auto-discovery (safe to re-run)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.live_split_members;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.live_split_groups;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.room_members;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.shared_rooms;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END;
$$;

-- 8. Row-Level Security Note (No-Auth / Anon MVP)
-- Keep policies matching your existing live_split_* / room_* tables.
-- If RLS is enabled on user_profiles, allow anon select/insert/update so no-OTP profiles work:
-- ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY "anon_read_user_profiles" ON public.user_profiles FOR SELECT USING (true);
-- CREATE POLICY "anon_insert_user_profiles" ON public.user_profiles FOR INSERT WITH CHECK (true);
-- CREATE POLICY "anon_update_user_profiles" ON public.user_profiles FOR UPDATE USING (true);
