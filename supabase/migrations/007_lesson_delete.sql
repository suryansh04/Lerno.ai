-- When the student deleted the lesson. It is hidden at once and removed a day later, so it still counts toward the limit.
-- Run once in the Supabase SQL editor; schema.sql already has the result.
alter table lessons add column deleted_at timestamptz;
