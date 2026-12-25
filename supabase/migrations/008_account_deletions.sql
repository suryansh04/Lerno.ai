-- Accounts the student deleted. Sign-in is blocked at once; the clean-up removes the account and its data a day later.
-- Run once in the Supabase SQL editor; schema.sql already has the result.
create table account_deletions (
  user_id uuid primary key references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
alter table account_deletions enable row level security;
grant select, insert, update, delete on account_deletions to service_role;
