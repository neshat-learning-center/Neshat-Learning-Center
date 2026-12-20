"use client";

import { useActionState } from "react";
import type { Locale } from "@/lib/i18n/config";
import type { PaymentSettings } from "@/lib/supabase/types";
import { rt } from "@/lib/registration/labels";
import { Field, TextInput, TextArea, SubmitButton } from "@/components/admin/fields";
import { savePaymentSettings, type PaymentFormState } from "@/lib/actions/admin/registrations";

export function PaymentSettingsForm({ locale, settings }: { locale: Locale; settings: PaymentSettings }) {
  const t = rt(locale);
  const [state, action, pending] = useActionState<PaymentFormState, FormData>(savePaymentSettings.bind(null, locale), {});
  const fa = locale === "fa";
  return (
    <form action={action} className="flex max-w-2xl flex-col gap-6">
      <div className="grid gap-6 sm:grid-cols-2">
        <Field label={t("cardNumber")} note={t("cardNumberHelp")}>
          <TextInput name="card_number" dir="ltr" inputMode="numeric" className="text-start tracking-wider" defaultValue={settings.card_number ?? ""} placeholder="6037 9912 3456 7890" />
        </Field>
        <Field label={t("holder")}>
          <TextInput name="holder_name" defaultValue={settings.holder_name ?? ""} />
        </Field>
        <Field label={t("bank")}>
          <TextInput name="bank_name" defaultValue={settings.bank_name ?? ""} placeholder={fa ? "مثلاً ملی" : "e.g. Bank Melli"} />
        </Field>
        <Field label={t("sheba")}>
          <TextInput name="sheba" dir="ltr" className="text-start" defaultValue={settings.sheba ?? ""} placeholder="IR…" />
        </Field>
      </div>
      <Field label={t("receiptPhone")}>
        <TextInput name="receipt_phone" type="tel" dir="ltr" className="text-start" defaultValue={settings.receipt_phone ?? ""} placeholder="0912…" />
      </Field>
      <Field label={t("noteFa")}>
        <TextArea name="note_fa" rows={3} defaultValue={settings.note_fa ?? ""} />
      </Field>
      <Field label={t("noteEn")}>
        <TextArea name="note_en" dir="ltr" className="text-start" rows={3} defaultValue={settings.note_en ?? ""} />
      </Field>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.saved && <p className="text-sm font-medium text-accent-deep">{t("saved")}</p>}
      <SubmitButton pending={pending}>{t("save")}</SubmitButton>
    </form>
  );
}
