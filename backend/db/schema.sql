-- ============================================================================
-- Escalations table for the WhatsApp <-> widget POC.
-- Paste this whole file into the Supabase SQL Editor and click "Run".
-- ============================================================================

-- The pgcrypto extension gives us gen_random_uuid() for the primary key.
create extension if not exists pgcrypto;

create table if not exists public.escalations (
  id               uuid         primary key default gen_random_uuid(),
  session_id       text         not null,
  customer_message text         not null,
  owner_reply      text,                       -- null until the owner replies
  status           text         not null default 'pending',  -- 'pending' -> 'replied'
  created_at       timestamptz  not null default now(),
  updated_at       timestamptz  not null default now()
);

-- ----------------------------------------------------------------------------
-- Realtime: add this table to the realtime publication so the widget receives
-- UPDATE events. (You can also do this from the dashboard — see the README.)
-- ----------------------------------------------------------------------------
alter publication supabase_realtime add table public.escalations;

-- ----------------------------------------------------------------------------
-- POC NOTE: Row Level Security is intentionally DISABLED so the public anon key
-- can insert/select/update rows without policies. Supabase turns RLS ON by
-- default for tables made via the Table Editor UI, so we force it off here.
-- This is fine for a throwaway single-client demo, NOT for production. Before
-- going live, enable RLS with proper policies and use the service-role key
-- server-side.
-- ----------------------------------------------------------------------------
alter table public.escalations disable row level security;
