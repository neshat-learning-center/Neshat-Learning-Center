-- =============================================================================
-- Homework & file-storage hardening (found while auditing the teacher workflow)
--
-- 1. A student could grade themselves: the submissions UPDATE/INSERT policies let the owner write
--    ANY column, so a direct API call could set `grade`/`feedback`. A trigger now makes the grading
--    columns (and which homework/student a row belongs to) writable by the class teacher / admin only.
-- 2. The private `homework` bucket let every enrolled student read, overwrite-by-name and DELETE any
--    file in the class folder — including the teacher's handouts and classmates' submissions.
--    New layout:  <class_id>/<file>                       teacher/admin files (students read only)
--                 <class_id>/submissions/<student_id>/…   a student's own work (only they, the
--                                                         teacher and admins can see or change it)
--    Files uploaded before this migration sit directly under <class_id>/ and stay readable as before.
-- 3. A 25 MB cap on the two upload buckets.
-- Requires 0004 and 0017 (is_class_teacher).
-- =============================================================================

-- 1) ------------------------------------------------------------------------------------------
create or replace function public.homework_grading_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare cls uuid;
begin
  if auth.uid() is null then return new; end if;            -- service role / SQL editor
  select class_id into cls from public.homeworks where id = new.homework_id;
  if public.is_admin() or (cls is not null and public.is_class_teacher(cls)) then return new; end if;

  -- anyone else (the student): grading is not theirs to set
  if tg_op = 'INSERT' then
    new.grade := null; new.feedback := null; new.graded_at := null; new.graded_by := null;
  else
    new.grade := old.grade; new.feedback := old.feedback; new.graded_at := old.graded_at; new.graded_by := old.graded_by;
    new.homework_id := old.homework_id; new.student_id := old.student_id;
  end if;
  return new;
end $$;

drop trigger if exists homework_grading_guard on public.homework_submissions;
create trigger homework_grading_guard before insert or update on public.homework_submissions
  for each row execute function public.homework_grading_guard();

-- 2) ------------------------------------------------------------------------------------------
drop policy if exists "homework storage read" on storage.objects;
drop policy if exists "homework storage write" on storage.objects;
drop policy if exists "homework storage delete" on storage.objects;
drop policy if exists "homework storage update" on storage.objects;

create policy "homework storage read" on storage.objects for select
  using (bucket_id = 'homework' and (
    public.is_admin()
    or exists (select 1 from public.classes c
                where c.id::text = (storage.foldername(name))[1] and c.teacher_id = auth.uid())
    or exists (select 1 from public.enrollments e
                where e.class_id::text = (storage.foldername(name))[1] and e.student_id = auth.uid()
                  and (array_length(storage.foldername(name), 1) = 1                       -- teacher handouts + older files
                       or ((storage.foldername(name))[2] = 'submissions'
                           and (storage.foldername(name))[3] = auth.uid()::text))          -- my own work
  )));

create policy "homework storage write" on storage.objects for insert
  with check (bucket_id = 'homework' and (
    public.is_admin()
    or exists (select 1 from public.classes c
                where c.id::text = (storage.foldername(name))[1] and c.teacher_id = auth.uid())
    or exists (select 1 from public.enrollments e
                where e.class_id::text = (storage.foldername(name))[1] and e.student_id = auth.uid()
                  and (storage.foldername(name))[2] = 'submissions'
                  and (storage.foldername(name))[3] = auth.uid()::text)
  ));

create policy "homework storage delete" on storage.objects for delete
  using (bucket_id = 'homework' and (
    public.is_admin()
    or exists (select 1 from public.classes c
                where c.id::text = (storage.foldername(name))[1] and c.teacher_id = auth.uid())
    or exists (select 1 from public.enrollments e
                where e.class_id::text = (storage.foldername(name))[1] and e.student_id = auth.uid()
                  and (storage.foldername(name))[2] = 'submissions'
                  and (storage.foldername(name))[3] = auth.uid()::text)
  ));

-- 3) ------------------------------------------------------------------------------------------
update storage.buckets set file_size_limit = 26214400 where id in ('homework', 'materials');
