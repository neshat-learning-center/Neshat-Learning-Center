-- =============================================================================
-- Course registration + manual (card-to-card) payment instructions.
--   * course_registrations: one row per visitor who clicked "Register" on a course.
--     Nobody can read or write it directly — the website uses the functions below; admins manage it.
--   * payment_settings: a single row the admin edits (card number, holder, receipt phone, note).
--     Shown to a visitor on the last registration step.
-- Run in the Supabase SQL editor.
-- =============================================================================

create table if not exists public.course_registrations (
  id            uuid primary key default gen_random_uuid(),
  reference     text not null unique,                      -- short code the visitor quotes with the receipt, e.g. NLC-48213
  course_id     uuid references public.courses(id) on delete set null,
  course_title  text,                                      -- snapshot, so the row stays readable if the course is renamed/removed
  class_id      uuid references public.classes(id) on delete set null,
  name          text not null,
  phone         text not null,
  email         text,
  notes         text,
  amount        integer,                                   -- price (after any offer) shown to the visitor, in toman
  locale        text not null default 'fa',
  -- new → test (chose the placement test) → details (filled details, saw payment info)
  --     → paid_claimed (says they paid) → confirmed (admin) / cancelled
  status        text not null default 'new' check (status in ('new','test','details','paid_claimed','confirmed','cancelled')),
  admin_note    text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists course_registrations_created_idx on public.course_registrations (created_at desc);
alter table public.course_registrations enable row level security;
drop policy if exists "registrations admin all" on public.course_registrations;
create policy "registrations admin all" on public.course_registrations
  for all using (public.is_admin()) with check (public.is_admin());

-- one row, edited from the admin dashboard
create table if not exists public.payment_settings (
  id             boolean primary key default true check (id),
  bank_name      text,
  card_number    text,
  holder_name    text,
  sheba          text,
  receipt_phone  text,     -- where visitors send the receipt (WhatsApp / Telegram / SMS)
  note_fa        text,
  note_en        text,
  updated_at     timestamptz not null default now()
);
insert into public.payment_settings (id) values (true) on conflict (id) do nothing;
alter table public.payment_settings enable row level security;
drop policy if exists "payment settings read" on public.payment_settings;
create policy "payment settings read" on public.payment_settings for select to anon, authenticated using (true);
drop policy if exists "payment settings admin write" on public.payment_settings;
create policy "payment settings admin write" on public.payment_settings
  for all using (public.is_admin()) with check (public.is_admin());
grant select on public.payment_settings to anon, authenticated;
grant insert, update on public.payment_settings to authenticated;   -- RLS limits this to admins

-- ---- step 1: name + phone ---------------------------------------------------
-- returns {status: ok|invalid|rate|nocourse, id, reference}
create or replace function public.start_course_registration(
  p_course_slug text, p_name text, p_phone text, p_locale text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  nm text := btrim(coalesce(p_name, ''));
  ph text := public.lead_norm_phone(p_phone);
  c public.courses%rowtype;
  ref text;
  new_id uuid;
  tries int := 0;
begin
  if char_length(nm) < 2 or char_length(nm) > 80 or nm ~ '^[0-9[:space:][:punct:]]+$' then return jsonb_build_object('status', 'invalid'); end if;
  if char_length(ph) < 10 or char_length(ph) > 15 or ph ~ '^(\d)\1+$' then return jsonb_build_object('status', 'invalid'); end if;

  select * into c from public.courses where slug = p_course_slug;
  if not found then return jsonb_build_object('status', 'nocourse'); end if;

  -- the same number can register for the same course three times a day (typos happen), no more
  if (select count(*) from public.course_registrations r
       where r.course_id = c.id and public.lead_norm_phone(r.phone) = ph and r.created_at > now() - interval '1 day') >= 3 then
    return jsonb_build_object('status', 'rate');
  end if;
  -- overall brake against floods
  if (select count(*) from public.course_registrations where created_at > now() - interval '10 minutes') >= 20
     or (select count(*) from public.course_registrations where created_at > now() - interval '1 day') >= 200 then
    return jsonb_build_object('status', 'rate');
  end if;

  loop
    ref := 'NLC-' || lpad((10000 + floor(random() * 90000))::int::text, 5, '0');
    begin
      insert into public.course_registrations (reference, course_id, course_title, name, phone, locale)
      values (ref, c.id, coalesce(c.title->>'fa', c.title->>'en'), nm, btrim(p_phone), case when p_locale = 'en' then 'en' else 'fa' end)
      returning id into new_id;
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 5 then return jsonb_build_object('status', 'rate'); end if;
    end;
  end loop;
  return jsonb_build_object('status', 'ok', 'id', new_id, 'reference', ref);
end $$;

-- ---- step 2: "I'll take the placement test first" / "I've paid" -------------
-- p_choice: 'test' | 'paid'  → returns ok | invalid
create or replace function public.set_registration_choice(p_id uuid, p_choice text)
returns text
language plpgsql security definer set search_path = public as $$
begin
  if p_choice = 'test' then
    update public.course_registrations set status = 'test', updated_at = now()
     where id = p_id and status = 'new' and created_at > now() - interval '2 days';
  elsif p_choice = 'paid' then
    update public.course_registrations set status = 'paid_claimed', updated_at = now()
     where id = p_id and status in ('details', 'paid_claimed') and created_at > now() - interval '7 days';
  else
    return 'invalid';
  end if;
  return case when found then 'ok' else 'invalid' end;
end $$;

-- ---- step 3: more details → payment info --------------------------------------
-- returns {status: ok|invalid, reference, amount}
create or replace function public.complete_course_registration(
  p_id uuid, p_email text, p_class_id uuid, p_notes text, p_amount integer
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  em text := nullif(btrim(coalesce(p_email, '')), '');
  nt text := nullif(btrim(coalesce(p_notes, '')), '');
  r public.course_registrations%rowtype;
  cls uuid := null;
begin
  if em is not null and (char_length(em) > 120 or em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then return jsonb_build_object('status', 'invalid'); end if;
  if nt is not null and (char_length(nt) > 1000 or (char_length(nt) - char_length(replace(lower(nt), 'http', ''))) / 4 >= 2) then
    return jsonb_build_object('status', 'invalid');
  end if;
  if p_amount is not null and (p_amount < 0 or p_amount > 2000000000) then return jsonb_build_object('status', 'invalid'); end if;

  select * into r from public.course_registrations
   where id = p_id and status in ('new', 'test', 'details') and created_at > now() - interval '2 days';
  if not found then return jsonb_build_object('status', 'invalid'); end if;

  -- the chosen class must really belong to this course
  if p_class_id is not null then
    select c.id into cls from public.classes c where c.id = p_class_id and c.course_id = r.course_id;
  end if;

  update public.course_registrations
     set email = em, notes = nt, class_id = cls, amount = p_amount, status = 'details', updated_at = now()
   where id = p_id;
  return jsonb_build_object('status', 'ok', 'reference', r.reference, 'amount', p_amount);
end $$;

revoke all on function public.start_course_registration(text, text, text, text) from public;
revoke all on function public.set_registration_choice(uuid, text) from public;
revoke all on function public.complete_course_registration(uuid, text, uuid, text, integer) from public;
grant execute on function public.start_course_registration(text, text, text, text) to anon, authenticated;
grant execute on function public.set_registration_choice(uuid, text) to anon, authenticated;
grant execute on function public.complete_course_registration(uuid, text, uuid, text, integer) to anon, authenticated;

notify pgrst, 'reload schema';
