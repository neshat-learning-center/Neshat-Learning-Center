-- =============================================================================
-- A teacher's salary broken down per class.
-- For each of the teacher's salary statements and each class they teach, the sessions held
-- (attendance recorded) inside the statement's period, their total minutes, and the amount that
-- class contributes using the statement's own method + rate:
--   per_class  -> sessions x rate        hourly -> minutes x rate / 60
--   percentage -> net student payments for that class in the period x rate (basis points)
-- A session's length is that weekday's time slot (0021), else the class start/end, else the
-- default session length from Finance settings — the same rules the admin's salary page uses.
-- Requires 0015, 0021. Only returns the caller's own rows.
-- =============================================================================
create or replace function public.my_salary_by_class()
returns table (
  out_statement uuid, out_class uuid, out_class_title text, out_class_title_en text,
  out_sessions int, out_minutes int, out_revenue bigint, out_amount bigint
)
language sql stable security definer set search_path = public as $$
  with mine as (
    select s.id as sid, s.method, s.rate, s.period_start, s.period_end, c.id as cid, c.title, c.title_en,
           c.schedule_slots, c.start_time, c.end_time
      from public.salary_statements s
      join public.classes c on c.teacher_id = s.teacher_id
     where s.teacher_id = auth.uid()
  ),
  sess as (
    select m.sid, m.cid,
           coalesce(
             (select case when (e->>'end')::time > (e->>'start')::time
                          then (extract(epoch from ((e->>'end')::time - (e->>'start')::time)) / 60)::int end
                from jsonb_array_elements(coalesce(m.schedule_slots, '[]'::jsonb)) e
               where e->>'day' = (array['sun','mon','tue','wed','thu','fri','sat'])[extract(dow from fcs.session_date)::int + 1]
               limit 1),
             case when m.end_time > m.start_time
                  then (extract(epoch from (m.end_time - m.start_time)) / 60)::int end,
             (select default_session_minutes from public.fin_settings limit 1),
             90
           ) as minutes
      from mine m
      join public.fin_class_sessions fcs on fcs.class_id = m.cid
     where fcs.session_date between m.period_start and m.period_end
  ),
  agg as (
    select sid, cid, count(*)::int as sessions, coalesce(sum(minutes), 0)::int as minutes
      from sess group by sid, cid
  ),
  rev as (
    select m.sid, m.cid,
           coalesce(sum(case p.kind when 'payment' then p.amount else -p.amount end), 0)::bigint as revenue
      from mine m
      join public.student_payments p on p.class_id = m.cid and p.status = 'completed' and p.voided_at is null
                                    and p.paid_at between m.period_start and m.period_end
     group by m.sid, m.cid
  )
  select m.sid, m.cid, m.title, m.title_en,
         coalesce(a.sessions, 0), coalesce(a.minutes, 0), coalesce(r.revenue, 0)::bigint,
         case m.method
           when 'hourly'     then round(coalesce(a.minutes, 0) * m.rate / 60.0)
           when 'per_class'  then coalesce(a.sessions, 0) * m.rate
           else                   round(greatest(coalesce(r.revenue, 0), 0) * m.rate / 10000.0)
         end::bigint
    from mine m
    left join agg a on a.sid = m.sid and a.cid = m.cid
    left join rev r on r.sid = m.sid and r.cid = m.cid
   where coalesce(a.sessions, 0) > 0 or coalesce(r.revenue, 0) <> 0
   order by m.sid, m.title;
$$;

revoke all on function public.my_salary_by_class() from public, anon;
grant execute on function public.my_salary_by_class() to authenticated;
