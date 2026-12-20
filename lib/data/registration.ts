import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { CourseRegistration, PaymentSettings } from "@/lib/supabase/types";

const EMPTY: PaymentSettings = { bank_name: null, card_number: null, holder_name: null, sheba: null, receipt_phone: null, note_fa: null, note_en: null };

/** The bank-card details the admin entered (readable by everyone — they are shown on the registration page). */
export async function getPaymentSettings(): Promise<PaymentSettings> {
  // demo mode (no database yet): sample details so the flow can be previewed
  if (!isSupabaseConfigured()) {
    return { bank_name: "Bank Melli", card_number: "6037991234567890", holder_name: "Neshat Learning Center", sheba: "IR120170000000123456789012", receipt_phone: "09121234567", note_fa: null, note_en: null };
  }
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("payment_settings")
      .select("bank_name, card_number, holder_name, sheba, receipt_phone, note_fa, note_en")
      .maybeSingle();
    return data ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

export interface RegistrationRow extends CourseRegistration {
  class_label: string | null;
}

/** Admin list, newest first, with the chosen class (if any) labelled. */
export async function listRegistrations(): Promise<RegistrationRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("course_registrations")
    .select("*, class:classes(title, title_en)")
    .order("created_at", { ascending: false })
    .limit(500);
  return (data ?? []).map((r) => {
    const cls = Array.isArray(r.class) ? r.class[0] : r.class;
    const { class: _drop, ...rest } = r as typeof r & { class?: unknown };
    void _drop;
    return { ...(rest as CourseRegistration), class_label: cls?.title ?? null };
  });
}
