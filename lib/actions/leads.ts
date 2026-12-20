"use server";

import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isValidPhone, normalizePhone } from "@/lib/events/phone";
import type { Locale } from "@/lib/i18n/config";

export type LeadFormState = { error?: string; success?: boolean };

const MSG = {
  missing: ["نام و شماره تماس را وارد کن.", "Please enter your name and phone number."],
  phone: ["شماره تماس درست نیست. مثلاً ۰۹۱۲۱۲۳۴۵۶۷", "That phone number doesn't look right, e.g. 0912 123 4567."],
  invalid: ["اطلاعات واردشده درست نیست؛ دوباره بررسی کن.", "Some of the details look invalid — please check them."],
  rate: ["درخواست قبلاً ثبت شده است؛ همکاران ما به‌زودی تماس می‌گیرند.", "We already have your request — our team will contact you soon."],
  generic: ["مشکلی پیش آمد. دوباره تلاش کن.", "Something went wrong. Please try again."],
} as const;
const say = (l: Locale, k: keyof typeof MSG) => MSG[k][l === "fa" ? 0 : 1];

export async function submitLead(
  kind: "placement" | "contact",
  locale: Locale,
  _prev: LeadFormState,
  formData: FormData,
): Promise<LeadFormState> {
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  if (!name || !phone) return { error: say(locale, "missing") };

  // Bot traps. A hidden field real people never fill in, and a form that was "submitted" in under
  // 2.5 s (or has no timestamp at all). Bots get the normal success screen so they learn nothing.
  const trap = String(formData.get("hp_field") ?? "").trim();
  const opened = Number(formData.get("opened_at") ?? 0);
  const elapsed = Date.now() - opened;
  if (trap || !Number.isFinite(opened) || opened <= 0 || elapsed < 2500 || elapsed > 86_400_000) return { success: true };

  if (!isValidPhone(phone) || /^(\d)\1+$/.test(normalizePhone(phone))) return { error: say(locale, "phone") };

  if (!isSupabaseConfigured()) {
    // Demo mode: nothing to persist to yet — still confirm to the visitor.
    return { success: true };
  }

  const clean = (k: string) => String(formData.get(k) ?? "").trim();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_lead", {
    p_kind: kind,
    p_name: name,
    p_phone: phone,
    p_email: clean("email"),
    p_language: clean("language"),
    p_level: clean("level"),
    p_message: clean("message"),
  });
  if (error) return { error: say(locale, "generic") };
  if (data === "invalid") return { error: say(locale, "invalid") };
  if (data === "rate") return { error: say(locale, "rate") };
  return { success: true };
}
