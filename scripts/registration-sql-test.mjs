import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
/** Runs 0022 (phone helper) + 0026 on PGlite: course registration steps, spam limits and who can read what. `npm run test:registration:sql` */
const here = path.dirname(fileURLToPath(import.meta.url));
const db = new PGlite();
await db.exec(`create schema auth; create role anon; create role authenticated;
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create table public.settings_admin_flag (v boolean); insert into settings_admin_flag values (false);
create function public.is_admin() returns boolean language sql stable security definer as $$ select v from public.settings_admin_flag limit 1 $$;
create table public.leads (id uuid primary key default gen_random_uuid(), kind text not null, name text not null, phone text not null, email text, language text, level text, message text, contacted boolean not null default false, created_at timestamptz not null default now());
alter table public.leads enable row level security;
create policy "leads public insert" on public.leads for insert with check (true);
create table public.courses (id uuid primary key default gen_random_uuid(), slug text unique, title jsonb);
create table public.classes (id uuid primary key default gen_random_uuid(), course_id uuid references public.courses(id));
grant usage on schema public to anon, authenticated; grant select on public.courses, public.classes to anon, authenticated;
grant insert, select on public.leads to anon, authenticated;`);
await db.exec(fs.readFileSync(path.join(here, "../supabase/migrations/0022_leads_spam_protection.sql"), "utf8"));
await db.exec(fs.readFileSync(path.join(here, "../supabase/migrations/0026_course_registration.sql"), "utf8").replace(/notify pgrst[^;]*;/, ""));
let pass=0, fail=0; const ok=(n,c)=>{ if(c){pass++;console.log("  ✓",n)}else{fail++;console.log("  ✗ FAIL",n)} };
const q=async(s,p)=>(await db.query(s,p)).rows;
const asAnon=async(fn)=>{ await db.exec(`set role anon`); try{ return await fn(); } finally { await db.exec(`reset role`); } };
const [c1]=await q(`insert into courses(slug,title) values ('nse-5','{"fa":"ان اس ای 5","en":"NSE 5"}'),('other','{"fa":"دیگر","en":"Other"}') returning id`);
const [cls1]=await q(`insert into classes(course_id) values ('${c1.id}') returning id`);
const [clsOther]=await q(`insert into classes(course_id) select id from courses where slug='other' returning id`);
const start=(o={})=>{const a={slug:"nse-5",name:"Sara Ahmadi",phone:"09121234567",loc:"fa",...o}; return asAnon(async()=>(await db.query(`select start_course_registration($1,$2,$3,$4) r`,[a.slug,a.name,a.phone,a.loc])).rows[0].r);};
const rows=async()=>(await q(`select count(*)::int n from course_registrations`))[0].n;

console.log("# nobody reads or writes the table directly");
let denied=false; try{ await asAnon(()=>db.exec(`select * from course_registrations`)); }catch{ denied=true; }
ok("anonymous SELECT on course_registrations is refused",denied);
denied=false; try{ await asAnon(()=>db.exec(`insert into course_registrations(reference,name,phone) values ('X','b','1')`)); }catch{ denied=true; }
ok("anonymous direct INSERT is refused",denied&&(await rows())===0);

console.log("\n# step 1: name + phone");
const s1=await start();
ok("a normal registration is accepted and returns id + reference",s1.status==="ok"&&/^NLC-\d{5}$/.test(s1.reference)&&!!s1.id);
const row=(await q(`select * from course_registrations`))[0];
ok("row starts as 'new' with the course title snapshot",row.status==="new"&&row.course_title==="ان اس ای 5");
ok("unknown course → nocourse",(await start({slug:"nope"})).status==="nocourse");
ok("one-letter name rejected",(await start({name:"A",phone:"09351112233"})).status==="invalid");
ok("digit-only name rejected",(await start({name:"12345",phone:"09351112233"})).status==="invalid");
ok("short phone rejected",(await start({phone:"6995"})).status==="invalid");
ok("repeated-digit phone rejected",(await start({phone:"00000000000"})).status==="invalid");
await start({phone:"+98 912 123 4567"}); await start({phone:"۰۹۱۲۱۲۳۴۵۶۷"});
ok("same number: 3 per day per course, the 4th is blocked",(await start({phone:"09121234567"})).status==="rate");
ok("…but the same number can register for another course",(await start({slug:"other"})).status==="ok");

console.log("\n# step 2: choose the placement test");
const call=(sql,p)=>asAnon(async()=>(await db.query(sql,p)).rows[0].r);
ok("choosing the test moves it to 'test'",(await call(`select set_registration_choice($1,'test') r`,[s1.id]))==="ok"&&(await q(`select status from course_registrations where id=$1`,[s1.id]))[0].status==="test");
ok("unknown choice rejected",(await call(`select set_registration_choice($1,'hack') r`,[s1.id]))==="invalid");
ok("'paid' is refused before details were filled",(await call(`select set_registration_choice($1,'paid') r`,[s1.id]))==="invalid");

console.log("\n# step 3: details");
const done=(id,email,cls,notes,amt)=>call(`select complete_course_registration($1,$2,$3,$4,$5) r`,[id,email,cls,notes,amt]);
const d=await done(s1.id,"sara@example.com",cls1.id,"evenings please",4000000);
ok("details accepted, returns reference + amount",d.status==="ok"&&d.reference===s1.reference&&d.amount===4000000);
const r2=(await q(`select * from course_registrations where id=$1`,[s1.id]))[0];
ok("row now 'details' with email, class and amount",r2.status==="details"&&r2.email==="sara@example.com"&&r2.class_id===cls1.id&&r2.amount===4000000);
const s2=await start({phone:"09351112233"});
const d2=await done(s2.id,"",clsOther.id,"",1000000);
ok("a class of ANOTHER course is dropped (not saved)",d2.status==="ok"&&(await q(`select class_id from course_registrations where id=$1`,[s2.id]))[0].class_id===null);
ok("bad e-mail rejected",(await done(s2.id,"nope",null,"",1)).status==="invalid");
ok("two links in notes rejected",(await done(s2.id,"",null,"http://a.com http://b.com",1)).status==="invalid");
ok("random id rejected",(await done("00000000-0000-0000-0000-000000000000","",null,"",1)).status==="invalid");

console.log("\n# 'I have paid'");
ok("paid claim works after details",(await call(`select set_registration_choice($1,'paid') r`,[s1.id]))==="ok"&&(await q(`select status from course_registrations where id=$1`,[s1.id]))[0].status==="paid_claimed");
await db.exec(`update course_registrations set status='confirmed' where id='${s1.id}'`);
ok("once the admin confirmed, the visitor can no longer change it",(await call(`select set_registration_choice($1,'paid') r`,[s1.id]))==="invalid"&&(await done(s1.id,"x@y.co",null,"",1)).status==="invalid");

console.log("\n# payment settings");
await db.exec(`reset role`);
ok("anyone can read the payment info",(await asAnon(()=>q(`select count(*)::int n from payment_settings`)))[0].n===1);
denied=false; try{ await asAnon(()=>db.exec(`update payment_settings set card_number='6037'`)); }catch{ denied=true; }
const unchanged=(await q(`select card_number from payment_settings`))[0].card_number;
ok("anonymous cannot change the card number",unchanged===null);
await db.exec(`update settings_admin_flag set v=true; set role authenticated`);
await db.exec(`update payment_settings set card_number='6037991234567890'`);
await db.exec(`reset role; update settings_admin_flag set v=false;`);
ok("an admin can",(await q(`select card_number from payment_settings`))[0].card_number==="6037991234567890");
await db.exec(`set role authenticated`); await db.exec(`update payment_settings set card_number='1111'`); await db.exec(`reset role`);
ok("a non-admin signed-in user cannot",(await q(`select card_number from payment_settings`))[0].card_number==="6037991234567890");
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
