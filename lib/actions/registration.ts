"use server";

import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isValidPhone, normalizePhone } from "@/lib/events/phone";
import { getCourseBySlug } from "@/lib/data/public";
import { getPaymentSettings } from "@/lib/data/registration";
import { priceNow } from "@/lib/pricing";
import type { Locale } from "@/lib/i18n/config";
import type { PaymentSettings } from "@/lib/supabase/types";
import { rt, type RegKey } from "@/lib/registration/labels";

export type StartRegState = { error?: string; id?: string; reference?: string };
export type DetailsState = { error?: string; reference?: string; amount?: number | null; payment?: PaymentSettings };

const say = (locale: Locale, k: RegKey) => rt(locale)(k);

/** Step 1 — name + phone only. Saved straight away so the admin has a lead even if the visitor stops here. */
export async function startRegistration(
  locale: Locale,
  courseSlug: string,
  _prev: StartRegState,
  formData: FormData,
): Promise<StartRegState> {
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  if (!name || !phone) return { error: say(locale, "err_missing") };

  // Bot traps (same as the contact form): hidden field + "too fast to be a person". Bots see a normal-looking success.
  const trap = String(formData.get("hp_field") ?? "").trim();
  const opened = Number(formData.get("opened_at") ?? 0);
  const elapsed = Date.now() - opened;
  if (trap || !Number.isFinite(opened) || opened <= 0 || elapsed < 2000 || elapsed > 86_400_000) {
    return { id: "demo", reference: "NLC-00000" };
  }

  if (!isValidPhone(phone) || /^(\d)\1+$/.test(normalizePhone(phone))) return { error: say(locale, "err_phone") };
  if (!isSupabaseConfigured()) return { id: "demo", reference: "NLC-00000" };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_course_registration", {
    p_course_slug: courseSlug,
    p_name: name,
    p_phone: phone,
    p_locale: locale,
  });
  if (error || !data) return { error: say(locale, "err_generic") };
  const res = data as { status: string; id?: string; reference?: string };
  if (res.status === "invalid") return { error: say(locale, "err_invalid") };
  if (res.status === "rate") return { error: say(locale, "err_rate") };
  if (res.status !== "ok" || !res.id) return { error: say(locale, "err_generic") };
  return { id: res.id, reference: res.reference };
}

/** "I'll take the placement test first" — just marks the registration so the admin knows. */
export async function chooseTestFirst(id: string): Promise<void> {
  if (!isSupabaseConfigured() || id === "demo") return;
  const supabase = await createClient();
  await supabase.rpc("set_registration_choice", { p_id: id, p_choice: "test" });
}

/** Step 3 — extra details, then the payment instructions. The amount is recomputed here, never trusted from the browser. */
export async function completeRegistration(
  locale: Locale,
  courseSlug: string,
  id: string,
  _prev: DetailsState,
  formData: FormData,
): Promise<DetailsState> {
  const course = await getCourseBySlug(courseSlug);
  const amount = course ? (priceNow(course) ?? null) : null;
  const payment = await getPaymentSettings();

  if (!isSupabaseConfigured() || id === "demo") return { reference: "NLC-00000", amount, payment };

  const email = String(formData.get("email") ?? "").trim();
  const classId = String(formData.get("class_id") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("complete_course_registration", {
    p_id: id,
    p_email: email,
    p_class_id: /^[0-9a-f-]{36}$/i.test(classId) ? classId : null,
    p_notes: notes,
    p_amount: amount,
  });
  if (error || !data) return { error: say(locale, "err_generic") };
  const res = data as { status: string; reference?: string };
  if (res.status !== "ok") return { error: say(locale, "err_invalid") };
  return { reference: res.reference, amount, payment };
}

/** "I've sent the receipt" — flags it for the admin. */
export async function claimPaid(id: string): Promise<boolean> {
  if (!isSupabaseConfigured() || id === "demo") return true;
  const supabase = await createClient();
  const { data } = await supabase.rpc("set_registration_choice", { p_id: id, p_choice: "paid" });
  return data === "ok";
}
