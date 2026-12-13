-- Pour — 012: pour recipe steps for hand-poured brewers (V60, Chemex).
-- Apply in Supabase SQL Editor → New query → paste all → Run. Safe to re-run.
-- Each step: {water_g, temp_c, pattern, time_s, agitation}; step 1 is the bloom.
-- The app validates each step; the database checks it's a list of at most 10.

alter table public.brews
  add column if not exists pour_steps jsonb
    constraint brews_pour_steps_check check (
      pour_steps is null or (jsonb_typeof(pour_steps) = 'array' and jsonb_array_length(pour_steps) between 1 and 10)
    );

alter table public.profiles
  add column if not exists pour_steps jsonb
    constraint profiles_pour_steps_check check (
      pour_steps is null or (jsonb_typeof(pour_steps) = 'array' and jsonb_array_length(pour_steps) between 1 and 10)
    );

-- Clean up an earlier draft of this feature (flat bloom/pours/agitation
-- columns) in case it was applied. Nothing reads these.
alter table public.brews
  drop column if exists bloom_water_g, drop column if exists bloom_time_s,
  drop column if exists pour_count, drop column if exists agitation;
alter table public.profiles
  drop column if exists bloom_water_g, drop column if exists bloom_time_s,
  drop column if exists pour_count, drop column if exists agitation;
