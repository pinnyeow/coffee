-- Pour — 011: allow a custom bean process ("Other", e.g. 'Carbonic maceration').
-- Apply in Supabase SQL Editor → New query → paste all → Run. Safe to re-run.
-- Presets stay lowercase ('washed', 'natural', 'honey', 'anaerobic'); custom
-- processes are free text up to 40 characters.
alter table public.beans drop constraint if exists beans_process_check;
alter table public.beans
  add constraint beans_process_check check (process is null or char_length(process) <= 40);
