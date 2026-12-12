-- Optional Supabase Postgres migration for Splitwise-parity cloud features.
-- Run this in your Supabase SQL Editor before enabling unequal cloud splits,
-- categories, custom dates, multi-currency, or activity logs on cloud tables.

ALTER TABLE public.live_split_expenses
  ADD COLUMN IF NOT EXISTS split_type TEXT NOT NULL DEFAULT 'equal',
  ADD COLUMN IF NOT EXISTS split_details JSONB,
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS expense_date DATE,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS is_settlement BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'INR';

ALTER TABLE public.live_split_groups
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS simplify_debts BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE public.room_entries
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS is_settlement BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.shared_rooms
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'INR';

CREATE TABLE IF NOT EXISTS public.room_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_room_activity_code ON public.room_activity(room_code, created_at DESC);
