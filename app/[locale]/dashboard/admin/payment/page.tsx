import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { requireAdminSession } from "@/lib/admin-guard";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getPaymentSettings } from "@/lib/data/registration";
import { rt } from "@/lib/registration/labels";
import { NotConnected } from "@/components/admin/NotConnected";
import { PaymentSettingsForm } from "@/components/admin/PaymentSettingsForm";

export default async function AdminPaymentPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const l = locale as Locale;
  await requireAdminSession(l);
  const t = rt(l);
  const dict = getDictionary(l);

  return (
    <div>
      <h1 className="text-2xl font-extrabold text-ink">{t("adminPayment")}</h1>
      <p className="mt-2 max-w-xl text-sm text-muted">{t("adminPaymentLead")}</p>
      <div className="mt-6">
        {isSupabaseConfigured() ? (
          <PaymentSettingsForm locale={l} settings={await getPaymentSettings()} />
        ) : (
          <NotConnected message={dict.admin.notConnected} />
        )}
      </div>
    </div>
  );
}
