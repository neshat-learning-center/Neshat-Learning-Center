import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { requireAdminSession } from "@/lib/admin-guard";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { listRegistrations } from "@/lib/data/registration";
import { getPaymentSettings } from "@/lib/data/registration";
import { deleteRegistration } from "@/lib/actions/admin/registrations";
import { rt } from "@/lib/registration/labels";
import { href } from "@/lib/utils";
import { NotConnected } from "@/components/admin/NotConnected";
import { ConfirmForm } from "@/components/admin/ConfirmForm";
import { RegistrationStatus } from "@/components/admin/RegistrationStatus";

export default async function AdminRegistrationsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const l = locale as Locale;
  await requireAdminSession(l);
  const t = rt(l);
  const dict = getDictionary(l);
  const nf = (n: number) => n.toLocaleString(l === "fa" ? "fa-IR" : "en-US");

  if (!isSupabaseConfigured()) {
    return (
      <div>
        <h1 className="text-2xl font-extrabold text-ink">{t("adminRegistrations")}</h1>
        <div className="mt-6">
          <NotConnected message={dict.admin.notConnected} />
        </div>
      </div>
    );
  }

  const [rows, pay] = await Promise.all([listRegistrations(), getPaymentSettings()]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-ink">{t("adminRegistrations")}</h1>
        <Link href={href(l, "/dashboard/admin/payment")} className="text-sm text-accent-deep hover:underline">
          {t("adminPayment")} →
        </Link>
      </div>
      {!pay.card_number && (
        <p className="mt-4 rounded-lg bg-accent-wash px-4 py-3 text-sm text-accent-deep">
          {t("setupFirst")}{" "}
          <Link href={href(l, "/dashboard/admin/payment")} className="font-bold underline">
            {t("adminPayment")}
          </Link>
        </p>
      )}

      <div className="mt-6 overflow-x-auto rounded-lg border border-line bg-canvas">
        {rows.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">{t("empty")}</p>
        ) : (
          <table className="w-full min-w-[56rem] text-sm">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="px-4 py-3 text-start font-medium">{t("colName")}</th>
                <th className="px-4 py-3 text-start font-medium">{t("colPhone")}</th>
                <th className="px-4 py-3 text-start font-medium">{t("colCourse")}</th>
                <th className="px-4 py-3 text-start font-medium">{t("colAmount")}</th>
                <th className="px-4 py-3 text-start font-medium">{t("colCode")}</th>
                <th className="w-56 px-4 py-3 text-start font-medium">{t("colStatus")}</th>
                <th className="px-4 py-3 text-start font-medium">{t("colDate")}</th>
                <th className="px-4 py-3 text-start font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id} className={r.status === "cancelled" ? "opacity-50" : ""}>
                  <td className="px-4 py-3 align-top">
                    <p className="font-medium text-ink">{r.name}</p>
                    {r.email && (
                      <p className="mt-0.5 text-xs text-muted" dir="ltr">
                        {r.email}
                      </p>
                    )}
                    {r.notes && <p className="mt-1 max-w-xs text-xs text-ink-soft">{r.notes}</p>}
                  </td>
                  <td className="px-4 py-3 align-top text-ink-soft" dir="ltr">
                    {r.phone}
                  </td>
                  <td className="px-4 py-3 align-top text-ink-soft">
                    <p>{r.course_title ?? "—"}</p>
                    {r.class_label && <p className="mt-0.5 text-xs text-muted">{r.class_label}</p>}
                  </td>
                  <td className="px-4 py-3 align-top text-ink-soft">{r.amount != null ? `${nf(r.amount)} ${t("toman")}` : "—"}</td>
                  <td className="px-4 py-3 align-top font-mono text-xs text-ink-soft" dir="ltr">
                    {r.reference}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <RegistrationStatus locale={l} id={r.id} status={r.status} />
                  </td>
                  <td className="px-4 py-3 align-top text-ink-soft" dir="ltr">
                    {new Date(r.created_at).toLocaleDateString(l === "fa" ? "fa-IR" : "en-US")}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <ConfirmForm
                      action={deleteRegistration.bind(null, l, r.id)}
                      confirmText={t("confirmDelete")}
                      cancelLabel={t("cancel")}
                      confirmLabel={t("delete")}
                    >
                      <button type="submit" className="text-red-600 hover:underline">
                        {t("delete")}
                      </button>
                    </ConfirmForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
