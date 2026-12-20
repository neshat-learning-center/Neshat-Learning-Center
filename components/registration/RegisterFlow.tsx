"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Locale } from "@/lib/i18n/config";
import { href } from "@/lib/utils";
import { rt } from "@/lib/registration/labels";
import {
  startRegistration,
  chooseTestFirst,
  completeRegistration,
  claimPaid,
  type StartRegState,
  type DetailsState,
} from "@/lib/actions/registration";
import { Select } from "@/components/admin/fields";

const field =
  "w-full border-0 border-b border-line-strong bg-transparent px-0 py-3 text-ink outline-none transition-colors placeholder:text-muted/60 focus:border-accent";
const labelCls = "text-sm font-medium text-ink";
const primaryBtn =
  "inline-flex w-fit items-center gap-2.5 rounded-full bg-accent px-7 py-3.5 font-medium text-slate transition-colors hover:bg-accent-deep disabled:opacity-60";

type ClassOption = { id: string; label: string };

function CopyButton({ value, locale }: { value: string; locale: Locale }) {
  const t = rt(locale);
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1800);
        } catch {
          /* clipboard blocked — the number is still on screen */
        }
      }}
      className="shrink-0 rounded-full border border-line-strong px-3 py-1 text-xs text-ink-soft transition-colors hover:border-ink hover:text-ink"
    >
      {done ? t("copied") : t("copy")}
    </button>
  );
}

const groups4 = (s: string) =>
  s
    .replace(/\D/g, "")
    .replace(/(.{4})/g, "$1 ")
    .trim();

export function RegisterFlow({
  locale,
  courseSlug,
  courseTitle,
  classes,
}: {
  locale: Locale;
  courseSlug: string;
  courseTitle: string;
  classes: ClassOption[];
}) {
  const t = rt(locale);
  const router = useRouter();
  const nf = (n: number) =>
    n.toLocaleString(locale === "fa" ? "fa-IR" : "en-US");

  const [startState, startAction, startPending] = useActionState<
    StartRegState,
    FormData
  >(startRegistration.bind(null, locale, courseSlug), {});
  const regId = startState.id ?? null;

  // "choose" → either leave for the test, or go on to details
  const [choice, setChoice] = useState<"ask" | "details" | "testing">("ask");
  const [testPending, startTest] = useTransition();

  const [detailsState, detailsAction, detailsPending] = useActionState<
    DetailsState,
    FormData
  >(completeRegistration.bind(null, locale, courseSlug, regId ?? ""), {});
  const paid = detailsState.payment !== undefined && !detailsState.error;

  const [claimed, setClaimed] = useState(false);
  const [claiming, startClaim] = useTransition();
  const [classId, setClassId] = useState("");

  // bot trap timestamp (the server ignores forms submitted faster than a person can type)
  const openedRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (openedRef.current) openedRef.current.value = String(Date.now());
  }, []);

  // ---------------- step 1: name + phone ----------------
  if (!regId) {
    return (
      <div>
        <h2 className="text-2xl font-bold text-ink">{t("registerTitle")}</h2>
        <p className="mt-2 text-ink-soft">{courseTitle}</p>
        <p className="mt-1 max-w-lg text-sm text-muted">{t("step1Lead")}</p>

        <form action={startAction} className="mt-8 flex flex-col gap-7">
          <input
            ref={openedRef}
            type="hidden"
            name="opened_at"
            defaultValue=""
          />
          <div
            aria-hidden="true"
            className="absolute -start-[9999px] h-0 w-0 overflow-hidden"
          >
            <label>
              Website
              <input
                type="text"
                name="hp_field"
                tabIndex={-1}
                autoComplete="off"
              />
            </label>
          </div>
          <div className="grid gap-7 sm:grid-cols-2">
            <label className="flex flex-col gap-2">
              <span className={labelCls}>
                {t("name")} <span className="text-accent-deep">*</span>
              </span>
              <input
                required
                name="name"
                autoComplete="name"
                className={field}
                placeholder={t("name")}
              />
            </label>
            <label className="flex flex-col gap-2">
              <span className={labelCls}>
                {t("phone")} <span className="text-accent-deep">*</span>
              </span>
              <input
                required
                name="phone"
                type="tel"
                dir="ltr"
                autoComplete="tel"
                className={`${field} text-start`}
                placeholder="0912…"
              />
            </label>
          </div>
          {startState.error && (
            <p className="text-sm text-red-600">{startState.error}</p>
          )}
          <button
            type="submit"
            disabled={startPending}
            className={`${primaryBtn} mt-1`}
          >
            {startPending ? t("sending") : t("continue")}
          </button>
          <Link
            href={href(locale, "/login")}
            className="w-fit text-sm text-ink-soft underline-offset-4 hover:text-ink hover:underline"
          >
            {t("haveAccount")}
          </Link>
        </form>
      </div>
    );
  }

  // ---------------- step 2: test or no test ----------------
  if (choice === "ask" || choice === "testing") {
    return (
      <div>
        <h2 className="text-2xl font-bold text-ink">{t("chooseTitle")}</h2>
        <p className="mt-2 max-w-lg text-ink-soft">{t("chooseLead")}</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <button
            type="button"
            disabled={testPending || choice === "testing"}
            onClick={() =>
              startTest(async () => {
                setChoice("testing");
                await chooseTestFirst(regId);
                router.push(href(locale, "/placement"));
              })
            }
            className="group flex flex-col items-start gap-2 rounded-xl border border-line-strong bg-paper p-6 text-start transition-all hover:-translate-y-0.5 hover:border-accent hover:shadow-lg disabled:opacity-60"
          >
            <span className="text-lg font-extrabold text-ink">
              {t("takeTest")}
            </span>
            <span className="text-sm text-muted">{t("takeTestNote")}</span>
          </button>
          <button
            type="button"
            onClick={() => setChoice("details")}
            className="group flex flex-col items-start gap-2 rounded-xl border border-accent bg-accent-wash p-6 text-start transition-all hover:-translate-y-0.5 hover:shadow-lg"
          >
            <span className="text-lg font-extrabold text-ink">
              {t("skipTest")}
            </span>
            <span className="text-sm text-ink-soft">{t("skipTestNote")}</span>
          </button>
        </div>
      </div>
    );
  }

  // ---------------- step 3: more details ----------------
  if (!paid) {
    return (
      <div>
        <h2 className="text-2xl font-bold text-ink">{t("detailsTitle")}</h2>
        <p className="mt-2 max-w-lg text-ink-soft">{t("detailsLead")}</p>
        <form action={detailsAction} className="mt-8 flex flex-col gap-7">
          <label className="flex flex-col gap-2">
            <span className={labelCls}>{t("email")}</span>
            <input
              name="email"
              type="email"
              dir="ltr"
              autoComplete="email"
              className={`${field} text-start`}
              placeholder="you@email.com"
            />
          </label>

          {classes.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className={labelCls}>{t("chosenClass")}</span>
              <input type="hidden" name="class_id" value={classId} />
              <Select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
              >
                <option value="">{t("noPreference")}</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <label className="flex flex-col gap-2">
            <span className={labelCls}>{t("notes")}</span>
            <textarea
              name="notes"
              rows={3}
              maxLength={1000}
              className={`${field} resize-none`}
              placeholder={t("notesPlaceholder")}
            />
          </label>

          {detailsState.error && (
            <p className="text-sm text-red-600">{detailsState.error}</p>
          )}
          <button
            type="submit"
            disabled={detailsPending}
            className={primaryBtn}
          >
            {detailsPending ? t("sending") : t("toPayment")}
          </button>
        </form>
      </div>
    );
  }

  // ---------------- step 4: payment instructions ----------------
  const pay = detailsState.payment!;
  const note = locale === "fa" ? pay.note_fa : pay.note_en;
  const receiptDigits = (pay.receipt_phone ?? "").replace(/\D/g, "");
  const waNumber = receiptDigits.startsWith("0")
    ? `98${receiptDigits.slice(1)}`
    : receiptDigits;
  const hasCard = !!pay.card_number;

  return (
    <div>
      <h2 className="text-2xl font-bold text-ink">{t("payTitle")}</h2>
      <p className="mt-2 max-w-xl text-ink-soft">
        {hasCard ? t("payLead") : t("noPaymentInfo")}
      </p>

      {hasCard && (
        <div className="mt-8 overflow-hidden rounded-2xl border border-line bg-paper shadow-sm">
          <div className="h-1.5 bg-gradient-to-l from-accent to-accent-deep" />
          <div className="flex flex-col gap-5 p-6 md:p-8">
            {detailsState.amount != null && (
              <div>
                <p className="text-xs text-muted">{t("amountToPay")}</p>
                <p className="mt-1 text-3xl font-extrabold text-ink">
                  {nf(detailsState.amount)}{" "}
                  <span className="text-base font-bold text-muted">
                    {t("toman")}
                  </span>
                </p>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 rounded-xl bg-sand/70 px-4 py-3">
              <div className="min-w-0">
                <p className="text-xs text-muted">{t("cardNumber")}</p>
                <p
                  className="mt-0.5 truncate text-xl font-extrabold tracking-wider text-ink"
                  dir="ltr"
                >
                  {groups4(pay.card_number!)}
                </p>
              </div>
              <CopyButton
                value={pay.card_number!.replace(/\D/g, "")}
                locale={locale}
              />
            </div>

            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              {pay.holder_name && (
                <div>
                  <dt className="text-xs text-muted">{t("holder")}</dt>
                  <dd className="mt-0.5 font-bold text-ink">
                    {pay.holder_name}
                  </dd>
                </div>
              )}
              {pay.bank_name && (
                <div>
                  <dt className="text-xs text-muted">{t("bank")}</dt>
                  <dd className="mt-0.5 font-bold text-ink">{pay.bank_name}</dd>
                </div>
              )}
              {pay.sheba && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted">{t("sheba")}</dt>
                  <dd className="mt-0.5 flex items-center justify-between gap-3">
                    <span className="truncate font-bold text-ink" dir="ltr">
                      {pay.sheba}
                    </span>
                    <CopyButton value={pay.sheba} locale={locale} />
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-accent bg-accent-wash px-4 py-3">
              <div>
                <p className="text-xs text-accent-deep">{t("yourCode")}</p>
                <p
                  className="mt-0.5 text-lg font-extrabold tracking-wider text-ink"
                  dir="ltr"
                >
                  {detailsState.reference}
                </p>
              </div>
              <CopyButton
                value={detailsState.reference ?? ""}
                locale={locale}
              />
            </div>
          </div>
        </div>
      )}

      {hasCard && (
        <div className="mt-8">
          <h3 className="text-sm font-bold uppercase tracking-wide text-muted">
            {t("sendReceipt")}
          </h3>
          <ol className="mt-3 flex list-decimal flex-col gap-2 ps-5 text-ink-soft marker:font-bold marker:text-accent-deep">
            {hasCard && <li>{t("step1")}</li>}
            <li>
              {t("step2Receipt")}{" "}
              {pay.receipt_phone ? (
                <span className="font-extrabold text-ink" dir="ltr">
                  {pay.receipt_phone}
                </span>
              ) : null}
            </li>
            <li>{t("step3")}</li>
            <li>{t("step4")}</li>
          </ol>
          {note && (
            <p className="mt-4 rounded-lg bg-sand/70 px-4 py-3 text-sm text-ink-soft">
              {note}
            </p>
          )}
        </div>
      )}

      {hasCard && (
        <div className="mt-8 flex flex-wrap items-center gap-3">
          {waNumber && (
            <a
              href={`https://wa.me/${waNumber}?text=${encodeURIComponent(
                locale === "fa"
                  ? `سلام، رسید پرداخت ثبت‌نام (${courseTitle}) — کد پیگیری: ${detailsState.reference}`
                  : `Hello, payment receipt for ${courseTitle} — reference: ${detailsState.reference}`,
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-line-strong px-6 py-3 text-sm font-medium text-ink transition-colors hover:border-ink"
            >
              {t("whatsapp")} ↗
            </a>
          )}
          {claimed ? (
            <p className="rounded-full bg-accent-wash px-5 py-3 text-sm font-medium text-accent-deep">
              {t("paidThanks")}
            </p>
          ) : (
            <button
              type="button"
              disabled={claiming}
              onClick={() =>
                startClaim(async () => {
                  if (await claimPaid(regId)) setClaimed(true);
                })
              }
              className={primaryBtn}
            >
              {t("iPaid")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
