"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdminSession } from "@/lib/admin-guard";
import { REG_STATUSES, rt, type RegStatus } from "@/lib/registration/labels";
import type { Locale } from "@/lib/i18n/config";

export async function setRegistrationStatus(locale: Locale, id: string, status: string): Promise<void> {
  await requireAdminSession(locale);
  if (!(REG_STATUSES as readonly string[]).includes(status)) return;
  const supabase = await createClient();
  await supabase.from("course_registrations").update({ status: status as RegStatus, updated_at: new Date().toISOString() }).eq("id", id);
  revalidatePath(`/${locale}/dashboard/admin/registrations`);
}

export async function deleteRegistration(locale: Locale, id: string): Promise<void> {
  await requireAdminSession(locale);
  const supabase = await createClient();
  await supabase.from("course_registrations").delete().eq("id", id);
  revalidatePath(`/${locale}/dashboard/admin/registrations`);
}

export type PaymentFormState = { error?: string; saved?: boolean };

const digitsFa = (s: string) =>
  s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

export async function savePaymentSettings(
  locale: Locale,
  _prev: PaymentFormState,
  formData: FormData,
): Promise<PaymentFormState> {
  await requireAdminSession(locale);
  const t = rt(locale);
  const clean = (k: string) => String(formData.get(k) ?? "").trim() || null;
  const card = digitsFa(String(formData.get("card_number") ?? "")).replace(/\D/g, "");
  if (card && card.length !== 16) {
    return { error: locale === "fa" ? "شماره کارت باید ۱۶ رقم باشد." : "The card number must be 16 digits." };
  }
  const sheba = digitsFa(String(formData.get("sheba") ?? "")).replace(/\s/g, "").toUpperCase();
  if (sheba && !/^(IR)?\d{24}$/.test(sheba)) {
    return { error: locale === "fa" ? "شماره شبا درست نیست (IR و ۲۴ رقم)." : "The IBAN should be IR followed by 24 digits." };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("payment_settings")
    .upsert(
      {
        id: true,
        bank_name: clean("bank_name"),
        card_number: card || null,
        holder_name: clean("holder_name"),
        sheba: sheba ? (sheba.startsWith("IR") ? sheba : `IR${sheba}`) : null,
        receipt_phone: clean("receipt_phone"),
        note_fa: clean("note_fa"),
        note_en: clean("note_en"),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    );
  if (error) return { error: error.message };
  revalidatePath(`/${locale}/dashboard/admin/payment`);
  void t;
  return { saved: true };
}
