import type { Course } from "@/content/types";
import type { Locale } from "@/lib/i18n/config";

export type CourseOffer = {
  kind: "percent" | "amount";
  /** the figure the admin typed: a percentage or an amount in toman */
  value: number;
  /** last day the offer is valid (inclusive), "YYYY-MM-DD" — absent = no end date */
  endsAt?: string;
  finalPrice: number;
};

/** Today's calendar date in Iran — offers end at midnight Tehran time. */
function todayInTehran(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" });
}

/** The offer, only if it is currently valid; otherwise undefined. */
export function activeOffer(
  price: number | null | undefined,
  percent: number | null | undefined,
  amount: number | null | undefined,
  endsAt: string | null | undefined,
): CourseOffer | undefined {
  if (!price) return undefined;
  if (endsAt && endsAt < todayInTehran()) return undefined;
  if (percent && percent >= 1 && percent <= 99) {
    // percentage offers round to the nearest 1,000 toman
    const raw = (price * (100 - percent)) / 100;
    const finalPrice = Math.round(raw / 1000) * 1000 || Math.round(raw);
    return { kind: "percent", value: percent, endsAt: endsAt ?? undefined, finalPrice };
  }
  if (amount && amount > 0 && amount < price) {
    return { kind: "amount", value: amount, endsAt: endsAt ?? undefined, finalPrice: price - amount };
  }
  return undefined;
}

/** Short badge text: "٪۲۰ تخفیف" / "20% off" or "۵۰۰٬۰۰۰ تومان تخفیف" / "500,000 Toman off". */
export function offerBadge(o: CourseOffer, locale: Locale): string {
  const fa = locale === "fa";
  const n = (x: number) => x.toLocaleString(fa ? "fa-IR" : "en-US");
  if (o.kind === "percent") return fa ? `${n(o.value)}٪ تخفیف` : `${o.value}% off`;
  return fa ? `${n(o.value)} تومان تخفیف` : `${n(o.value)} Toman off`;
}

/** What a visitor should pay right now. */
export const priceNow = (c: Pick<Course, "price" | "offer">) => c.offer?.finalPrice ?? c.price;

/** Whole days left including today (1 = last day), or null when open-ended. */
export function daysLeft(endsAt?: string): number | null {
  if (!endsAt) return null;
  const a = Date.parse(`${todayInTehran()}T00:00:00Z`);
  const b = Date.parse(`${endsAt}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000) + 1;
}
