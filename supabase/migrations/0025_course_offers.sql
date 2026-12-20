-- Course offers: either a percentage or a fixed amount (toman) off, with an optional last day.
-- Display-only: the website shows the discounted price; real charges are still
-- recorded by the admin in the accounting module.
alter table public.courses
  add column if not exists discount_percent smallint check (discount_percent between 1 and 99),
  add column if not exists discount_amount integer check (discount_amount > 0),
  add column if not exists discount_ends_at date;

-- make the API pick up the new columns immediately
notify pgrst, 'reload schema';
