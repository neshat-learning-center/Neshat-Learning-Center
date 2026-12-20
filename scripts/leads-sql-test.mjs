import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
/** Runs 0002 (leads table) + 0022 on PGlite: bots can't insert directly, and submit_lead validates + rate-limits. `npm run test:leads:sql` */
const here = path.dirname(fileURLToPath(import.meta.url));
const db = new PGlite();
await db.exec(`create schema auth; create role anon; create role authenticated;
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create function public.is_admin() returns boolean language sql stable as $$ select false $$;
create table public.leads (id uuid primary key default gen_random_uuid(), kind text not null, name text not null, phone text not null, email text, language text, level text, message text, contacted boolean not null default false, created_at timestamptz not null default now());
alter table public.leads enable row level security;
create policy "leads public insert" on public.leads for insert with check (true);
create policy "leads admin read" on public.leads for select using (public.is_admin());
grant usage on schema public to anon, authenticated; grant insert, select on public.leads to anon, authenticated;`);
await db.exec(fs.readFileSync(path.join(here, "../supabase/migrations/0022_leads_spam_protection.sql"), "utf8"));
let pass=0, fail=0; const ok=(n,c)=>{ if(c){pass++;console.log("  ✓",n)}else{fail++;console.log("  ✗ FAIL",n)} };
const q=async(s)=>(await db.query(s)).rows;
const lead=async(o={})=>{ const a={kind:"contact",name:"Sara Ahmadi",phone:"09121234567",email:"",lang:"",level:"",msg:"",...o};
  return (await db.query(`select submit_lead($1,$2,$3,$4,$5,$6,$7) r`,[a.kind,a.name,a.phone,a.email,a.lang,a.level,a.msg])).rows[0].r; };
const count=async()=>(await q(`select count(*)::int n from leads`))[0].n;
const asAnon=async(fn)=>{ await db.exec(`set role anon`); try{ return await fn(); } finally { await db.exec(`reset role`); } };

console.log("# direct inserts are closed (what the bots were using)");
let denied=false; try{ await asAnon(()=>db.exec(`insert into leads(kind,name,phone) values ('contact','Bot','1234567890')`)); }catch(e){ denied=true; }
ok("anonymous direct INSERT into leads is refused",denied&&(await count())===0);

console.log("\n# the website path");
ok("a normal request is accepted",(await asAnon(()=>lead()))==="ok"&&(await count())===1);
ok("Persian digits + 0098 prefix still count as the same number",(await asAnon(()=>lead({phone:"۰۹۱۲۱۲۳۴۵۶۷"})))==="ok");
ok("a third request from the same number in a day is blocked",(await asAnon(()=>lead({phone:"+98 912 123 4567"})))==="rate"&&(await count())===2);
ok("a different number is fine",(await asAnon(()=>lead({phone:"09351112233",name:"علی رضایی"})))==="ok");
ok("repeated digits rejected",(await lead({phone:"00000000000"}))==="invalid");
ok("too-short number rejected (699563041 — one of the spam rows)",(await lead({phone:"699563041"}))==="invalid");
ok("name that is only digits/punctuation rejected",(await lead({name:"12345 !!",phone:"09361112233"}))==="invalid");
ok("one-letter name rejected",(await lead({name:"A",phone:"09361112233"}))==="invalid");
ok("invalid e-mail rejected",(await lead({email:"nope",phone:"09361112233"}))==="invalid");
ok("message with two links rejected",(await lead({msg:"buy http://a.com and http://b.com",phone:"09361112233"}))==="invalid");
ok("message with one link is allowed",(await lead({msg:"see https://instagram.com/x",phone:"09361112233"}))==="ok");
ok("unknown kind rejected",(await lead({kind:"admin",phone:"09371112233"}))==="invalid");
ok("2000+ character message rejected",(await lead({msg:"x".repeat(2001),phone:"09381112233"}))==="invalid");

console.log("\n# overall brake (15 per 10 minutes)");
const before=await count();
for(let i=0;i<30;i++) await lead({phone:`0913${String(1000000+i).slice(1)}0`.slice(0,11),name:`Person ${i}`});
ok("a flood is capped (≤15 new rows in a burst)",(await count())-before<=15-0&&(await count())<=16);
ok("…and further requests get 'rate'",(await lead({phone:"09399998877"}))==="rate");
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
