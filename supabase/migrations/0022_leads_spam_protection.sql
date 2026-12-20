-- =============================================================================
-- Stop spam in `leads` (the contact / placement requests list).
-- Before: "leads public insert ... with check (true)" — anyone, including bots calling the
-- database API directly with the public key, could insert unlimited rows with any content.
-- Now: the table accepts NO direct inserts. The website submits through submit_lead(),
-- which validates the data and rate-limits (per phone number, and overall).
-- =============================================================================

-- same rules as normalizePhone() in lib/events/phone.ts: 0912… / +98912… / 0098912… / ۰۹۱۲… are one number
create or replace function public.lead_norm_phone(p text)
returns text language sql immutable as $$
  select case
    when d ~ '^0098\d{10}$' then substr(d, 5)
    when d ~ '^98\d{10}$'   then substr(d, 3)
    when d ~ '^0\d{10}$'    then substr(d, 2)
    else d end
  from (select regexp_replace(
          translate(coalesce(p, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'),
          '\D', '', 'g') as d) x;
$$;

-- returns: ok | invalid | rate  (the website shows a friendly message for each)
create or replace function public.submit_lead(
  p_kind text, p_name text, p_phone text, p_email text, p_language text, p_level text, p_message text
) returns text
language plpgsql security definer set search_path = public as $$
declare
  nm text := btrim(coalesce(p_name, ''));
  ph text := public.lead_norm_phone(p_phone);
  em text := nullif(btrim(coalesce(p_email, '')), '');
  msg text := nullif(btrim(coalesce(p_message, '')), '');
begin
  if p_kind not in ('placement', 'contact') then return 'invalid'; end if;
  if char_length(nm) < 2 or char_length(nm) > 80 or nm ~ '^[0-9[:space:][:punct:]]+$' then return 'invalid'; end if;
  -- 10–15 digits once normalised (09xx… → 9xx…), and not "0000000000" / "1111111111"
  if char_length(ph) < 10 or char_length(ph) > 15 or ph ~ '^(\d)\1+$' then return 'invalid'; end if;
  if em is not null and (char_length(em) > 120 or em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then return 'invalid'; end if;
  if msg is not null and (char_length(msg) > 2000 or (char_length(msg) - char_length(replace(lower(msg), 'http', ''))) / 4 >= 2) then
    return 'invalid';   -- too long, or two or more links
  end if;
  if char_length(coalesce(p_language, '')) > 60 or char_length(coalesce(p_level, '')) > 60 then return 'invalid'; end if;

  -- the same number can only ask twice a day
  if (select count(*) from public.leads where public.lead_norm_phone(phone) = ph and created_at > now() - interval '1 day') >= 2 then
    return 'rate';
  end if;
  -- overall brake: a real institute never gets this many requests this fast
  if (select count(*) from public.leads where created_at > now() - interval '10 minutes') >= 15
     or (select count(*) from public.leads where created_at > now() - interval '1 day') >= 150 then
    return 'rate';
  end if;

  insert into public.leads (kind, name, phone, email, language, level, message)
  values (p_kind, nm, btrim(p_phone), em, nullif(btrim(coalesce(p_language, '')), ''), nullif(btrim(coalesce(p_level, '')), ''), msg);
  return 'ok';
end $$;

revoke all on function public.submit_lead(text, text, text, text, text, text, text) from public;
grant execute on function public.submit_lead(text, text, text, text, text, text, text) to anon, authenticated;

-- no more direct inserts into the table
drop policy if exists "leads public insert" on public.leads;
