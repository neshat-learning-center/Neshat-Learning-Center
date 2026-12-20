import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, pick, locales, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { courses as seedCourses } from "@/content/courses";
import type { Course } from "@/content/types";
import {
  getCourseBySlug,
  getRelatedCourses,
  getBookBySlug,
  languageLabel,
  categoryLabel,
} from "@/lib/data/public";
import { getCourseIdBySlug, listEnrollableClasses } from "@/lib/data/enrollment";
import { enrollInClass, unenrollFromClass } from "@/lib/actions/enrollment";
import { getSession } from "@/lib/auth";
import { href } from "@/lib/utils";
import { daysLeft, offerBadge } from "@/lib/pricing";
import { Reveal } from "@/components/ui/Reveal";
import { BookCover } from "@/components/ui/BookCover";

export function generateStaticParams() {
  return locales.flatMap((locale) => seedCourses.map((c) => ({ locale, slug: c.slug })));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const course = await getCourseBySlug(slug);
  if (!course) return {};
  return {
    title: pick(course.title, locale),
    description: pick(course.summary, locale),
  };
}

const ageLabel = (c: Course, locale: Locale) =>
  (c.ages ?? [c.age])
    .map((age) => ({
    kids: { fa: "کودکان", en: "Kids" },
    teens: { fa: "نوجوانان", en: "Teens" },
    adults: { fa: "بزرگسالان", en: "Adults" },
  })[age][locale])
    .join("، ");

/** `start_date` is a bare "YYYY-MM-DD" calendar date, not a moment in time —
 * force UTC so it never shifts a day depending on the server's timezone. */
const formatStartDate = (isoDate: string, locale: Locale) =>
  new Date(`${isoDate}T00:00:00Z`).toLocaleDateString(locale === "fa" ? "fa-IR" : "en-US", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

/** `start_time`/`end_time` come back as "HH:MM:SS" — just trim the seconds. */
const formatTime = (time: string) => time.slice(0, 5);

const formatPrice = (price: number, locale: Locale, tomanLabel: string) =>
  `${price.toLocaleString(locale === "fa" ? "fa-IR" : "en-US")} ${tomanLabel}`;

const Arrow = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" className="rtl:-scale-x-100">
    <path d="M3 8h9M8 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <div className="flex items-center gap-3">
    <span className="h-6 w-1 rounded-full bg-accent" />
    <h2 className="text-xl font-extrabold text-ink md:text-2xl">{children}</h2>
  </div>
);

export default async function CourseDetail({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const l = locale as Locale;
  const dict = getDictionary(l);
  const course = await getCourseBySlug(slug);
  if (!course) notFound();

  const related = await getRelatedCourses(course.slug, course.language);
  const books = course.bookSlugs?.length
    ? (await Promise.all(course.bookSlugs.map((s) => getBookBySlug(s)))).filter(
        (b): b is NonNullable<typeof b> => !!b,
      )
    : [];

  /** admin-chosen picture wins; otherwise the first recommended book's cover */
  const heroImage = course.image ?? books.find((b) => b.cover)?.cover;

  const session = await getSession();
  const courseId = await getCourseIdBySlug(course.slug);
  const enrollableClasses = courseId
    ? await listEnrollableClasses(courseId, session?.role === "student" ? session.id : null, l)
    : [];

  const fa = l === "fa";
  const T = (f: string, e: string) => (fa ? f : e);
  const nf = (n: number) => n.toLocaleString(fa ? "fa-IR" : "en-US");

  // Full description, split into readable paragraphs (blank/new lines first,
  // otherwise grouped ~3 sentences so a wall of text becomes digestible).
  const summaryText = pick(course.summary, l).trim();
  const aboutParagraphs: string[] = (() => {
    if (summaryText.length < 140) return [];
    const byLine = summaryText.split(/\n+/).map((x) => x.trim()).filter(Boolean);
    if (byLine.length > 1) return byLine;
    const sentences = summaryText.match(/[^.!؟?]+[.!؟?]+(\s|$)|[^.!؟?]+$/g)?.map((x) => x.trim()) ?? [summaryText];
    const out: string[] = [];
    for (let i = 0; i < sentences.length; i += 3) out.push(sentences.slice(i, i + 3).join(" "));
    return out;
  })();

  const left = course.offer ? daysLeft(course.offer.endsAt) : null;
  const offerNote = course.offer
    ? left == null
      ? T("پیشنهاد ویژه", "Special offer")
      : left <= 1
        ? T("آخرین روز تخفیف!", "Last day of the offer!")
        : T(`${nf(left)} روز تا پایان تخفیف`, `${left} days left on this offer`)
    : null;

  const meta: Array<{ label: string; value: string }> = [
    { label: dict.courses.level, value: pick(course.level, l) },
    { label: dict.courses.age, value: ageLabel(course, l) },
    ...(course.sessionsCount != null
      ? [{ label: dict.courses.sessionsCount, value: `${nf(course.sessionsCount)} ${dict.courses.sessions}` }]
      : []),
    { label: dict.courses.language, value: languageLabel(course.language, l) },
  ];

  const primaryBtn =
    "inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-6 py-3.5 text-sm font-semibold text-slate shadow-[0_10px_24px_-12px_rgba(221,156,12,0.9)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-accent-deep";

  const cta =
    session?.role === "student" ? (
      <a href="#classes" className={primaryBtn}>
        {dict.pages.availableClasses}
        <Arrow />
      </a>
    ) : !session ? (
      <Link href={href(l, "/login")} className={primaryBtn}>
        {dict.pages.loginToEnroll}
        <Arrow />
      </Link>
    ) : (
      <Link href={href(l, "/placement")} className={primaryBtn}>
        {dict.pages.enroll}
        <Arrow />
      </Link>
    );

  const trust: string[] = [
    T("آزمون تعیین سطح رایگان", "Free placement test"),
    T("کلاس حضوری و آنلاین", "In-person & online classes"),
    ...(books.length > 0
      ? [`${nf(books.length)} ${T("کتاب پیشنهادی", "recommended books")}`]
      : []),
  ];

  return (
    <>
      {/* ===== hero ===== */}
      <section
        className={`section-x relative overflow-hidden border-b border-line pb-8 pt-8 md:pb-10 md:pt-10 ${
          heroImage ? "bg-slate" : "bg-gradient-to-b from-accent-wash via-canvas to-canvas"
        }`}
      >
        {heroImage ? (
          <>
            {/* the picture is the hero background: a soft blurred fill + the full, uncropped picture */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={heroImage} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover blur-2xl saturate-125" />
            <span aria-hidden className="pointer-events-none absolute inset-0 bg-slate/25" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={heroImage}
              alt=""
              aria-hidden
              className="pointer-events-none absolute inset-y-0 end-0 h-full w-auto max-w-[70%] object-contain object-right rtl:object-left lg:end-[8%]"
            />
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 from-slate/80 via-slate/35 to-transparent ltr:bg-gradient-to-r rtl:bg-gradient-to-l"
            />
          </>
        ) : (
          <>
            <span aria-hidden className="pointer-events-none absolute -top-28 -end-24 h-80 w-80 rounded-full bg-accent/20 blur-3xl" />
            <span aria-hidden className="pointer-events-none absolute -bottom-24 start-[-5rem] h-64 w-64 rounded-full bg-accent-tint/60 blur-3xl" />
          </>
        )}
        <div className="container-editorial relative">
          <Reveal>
            <nav className={`flex items-center gap-2 text-sm ${heroImage ? "text-white/70" : "text-muted"}`}>
              <Link href={href(l)} className={`transition-colors ${heroImage ? "hover:text-white" : "hover:text-ink"}`}>{dict.pages.breadcrumbHome}</Link>
              <span className={heroImage ? "text-white/40" : "text-line-strong"}>/</span>
              <Link href={href(l, "/courses")} className={`transition-colors ${heroImage ? "hover:text-white" : "hover:text-ink"}`}>{dict.pages.coursesTitle}</Link>
            </nav>
          </Reveal>

          <div className="mt-6 max-w-3xl">
            <Reveal delay={80}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-slate">
                  {languageLabel(course.language, l)}
                </span>
                <span
                  className={`rounded-full border px-3 py-1 text-xs ${
                    heroImage ? "border-white/30 bg-white/10 text-white backdrop-blur" : "border-line-strong bg-paper/80 text-ink-soft"
                  }`}
                >
                  {categoryLabel(course.category, l)}
                </span>
              </div>
            </Reveal>
            <Reveal delay={140}>
              <h1 className={`mt-4 text-[clamp(1.75rem,3.6vw,2.9rem)] font-extrabold leading-[1.25] ${heroImage ? "text-white" : "text-ink"}`}>
                {pick(course.title, l)}
              </h1>
            </Reveal>
            <Reveal delay={200}>
              <p className={`mt-3 line-clamp-2 max-w-xl text-base leading-relaxed md:text-lg ${heroImage ? "text-white/85" : "text-ink-soft"}`}>
                {pick(course.summary, l)}
              </p>
            </Reveal>
          </div>

          <Reveal delay={260}>
            <dl className="mt-6 grid grid-cols-2 gap-2.5 md:grid-cols-4">
              {meta.map((m) => (
                <div
                  key={m.label}
                  className={`rounded-xl border px-4 py-3 backdrop-blur-md ${
                    heroImage ? "border-white/25 bg-slate/70 shadow-lg" : "border-line bg-paper/80 shadow-sm"
                  }`}
                >
                  <dt className={`text-xs ${heroImage ? "text-white/70" : "text-muted"}`}>{m.label}</dt>
                  <dd className={`mt-0.5 text-base font-extrabold ${heroImage ? "text-white" : "text-ink"}`}>{m.value}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
      </section>

      <section className="section-x py-12 pb-28 md:py-16 lg:pb-16">
        <div className="container-editorial grid items-start gap-10 lg:grid-cols-[1.6fr_0.8fr] lg:gap-14">
          <div className="min-w-0">
            {/* about — the full description lives here so the hero stays compact */}
            {aboutParagraphs.length > 0 && (
              <div className="mb-14">
                <SectionTitle>{T("دربارهٔ این دوره", "About this course")}</SectionTitle>
                <div className="mt-6 rounded-2xl border border-line bg-paper p-6 shadow-sm md:p-8">
                  <div className="flex max-w-prose flex-col gap-4 text-[0.98rem] leading-8 text-ink-soft">
                    {aboutParagraphs.map((para, i) => (
                      <p key={i}>{para}</p>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="grid items-start gap-14 xl:grid-cols-[1.5fr_1fr] xl:gap-10">
            {/* classes */}
            <div id="classes" className="min-w-0 scroll-mt-28">
              <SectionTitle>{dict.pages.availableClasses}</SectionTitle>

              {enrollableClasses.length === 0 ? (
                <p className="mt-6 rounded-2xl border border-dashed border-line-strong bg-paper p-6 text-sm text-ink-soft">
                  {dict.pages.noClassesScheduled}
                </p>
              ) : (
                <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-1">
                  {enrollableClasses.map((c) => {
                    const days = (c.schedule ?? "").split(/[،,]\s*/).filter(Boolean);
                    const left = c.capacity != null ? Math.max(0, c.capacity - c.enrolledCount) : null;
                    const pct = c.capacity ? Math.min(100, Math.round((c.enrolledCount / c.capacity) * 100)) : 0;
                    const low = left != null && left > 0 && left <= 3;
                    return (
                      <div
                        key={c.id}
                        className="flex flex-col justify-between rounded-2xl border border-line bg-paper p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex flex-wrap gap-1.5">
                              {days.length > 0 ? (
                                days.map((d) => (
                                  <span key={d} className="rounded-lg bg-ink px-2.5 py-1 text-xs font-medium text-canvas">
                                    {d}
                                  </span>
                                ))
                              ) : (
                                <span className="text-sm text-muted">{T("بدون زمان‌بندی ثابت", "No fixed schedule")}</span>
                              )}
                            </div>
                            <span className="shrink-0 rounded-full bg-accent-wash px-3 py-1 text-xs font-medium text-accent-deep ring-1 ring-accent/30">
                              {c.mode === "online" ? dict.common.online : c.mode === "both" ? dict.common.both : dict.common.offline}
                            </span>
                          </div>

                          {c.timeGroups.length > 1 ? (
                            <ul className="mt-5 flex flex-col gap-2.5">
                              {c.timeGroups.map((g) => (
                                <li key={`${g.start}-${g.end}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2.5 last:border-0 last:pb-0">
                                  <span className="text-sm font-medium text-ink-soft">{g.days.join(locale === "fa" ? "، " : ", ")}</span>
                                  <span className="text-xl font-extrabold tracking-tight text-ink" dir="ltr">
                                    {g.start}
                                    <span className="text-muted"> – {g.end}</span>
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            c.startTime && (
                              <p className="mt-5 text-3xl font-extrabold tracking-tight text-ink" dir="ltr" style={{ textAlign: "start" }}>
                                {formatTime(c.startTime)}
                                {c.endTime && <span className="text-muted"> – {formatTime(c.endTime)}</span>}
                              </p>
                            )
                          )}

                          {c.teacherName && (
                            <div className="mt-5 flex items-center gap-3 rounded-xl bg-sand/70 p-3">
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-slate">
                                {c.teacherName.trim().charAt(0)}
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs text-muted">{dict.courses.teacher}</p>
                                <p className="truncate text-sm font-bold text-ink">{c.teacherName}</p>
                              </div>
                            </div>
                          )}

                          <dl className="mt-4 flex flex-col gap-2 text-sm">
                            {c.startDate && (
                              <div className="flex items-center justify-between gap-2">
                                <dt className="text-muted">{dict.courses.startDate}</dt>
                                <dd className="font-medium text-ink">{formatStartDate(c.startDate, l)}</dd>
                              </div>
                            )}
                            {c.classroom && (
                              <div className="flex items-center justify-between gap-2">
                                <dt className="text-muted">{dict.courses.classroom}</dt>
                                <dd className="font-medium text-ink">{c.classroom}</dd>
                              </div>
                            )}
                          </dl>

                          {c.capacity != null && (
                            <div className="mt-5">
                              <div className="flex items-center justify-between text-xs">
                                <span className={low ? "font-semibold text-accent-deep" : "text-muted"}>
                                  {left === 0
                                    ? dict.pages.classFull
                                    : `${nf(left ?? 0)} ${dict.courses.seats} ${T("باقی‌مانده", "left")}`}
                                </span>
                                <span className="text-muted">
                                  {nf(c.enrolledCount)}/{nf(c.capacity)}
                                </span>
                              </div>
                              <div className="mt-2 h-2 overflow-hidden rounded-full bg-sand-deep">
                                <div
                                  className={`h-full rounded-full transition-all ${low || left === 0 ? "bg-accent-deep" : "bg-accent"}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          )}

                          {c.onlineMeetingUrl && (
                            <a
                              href={c.onlineMeetingUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-4 inline-block text-sm font-medium text-accent-deep hover:underline"
                            >
                              {dict.pages.joinOnlineClass} ↗
                            </a>
                          )}
                        </div>

                        {session?.role === "student" && (
                          <div className="mt-5">
                            {c.enrolled ? (
                              <form action={unenrollFromClass.bind(null, l, course.slug, c.id)} className="flex items-center gap-3">
                                <span className="text-sm font-medium text-accent-deep">{dict.pages.enrolledAlready} ✓</span>
                                <button type="submit" className="text-xs text-muted underline-offset-4 hover:text-ink hover:underline">
                                  {dict.pages.cancelEnrollment}
                                </button>
                              </form>
                            ) : c.full ? (
                              <span className="block w-full rounded-full border border-line-strong px-5 py-2.5 text-center text-sm font-medium text-muted">
                                {dict.pages.classFull}
                              </span>
                            ) : (
                              <form action={enrollInClass.bind(null, l, course.slug, c.id)}>
                                <button type="submit" className={primaryBtn}>
                                  {dict.pages.enrollInClass}
                                </button>
                              </form>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* books — beside the classes on wide screens */}
            {books.length > 0 && (
              <div className="min-w-0">
                <SectionTitle>{dict.courses.books}</SectionTitle>
                <div className="mt-6 flex flex-col gap-4">
                  {books.map((b) => (
                    <Link
                      key={b.slug}
                      href={href(l, `/books/${b.slug}`)}
                      className="group flex items-center gap-4 rounded-2xl border border-line bg-paper p-3 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-lg"
                    >
                      <div className="w-24 shrink-0 overflow-hidden rounded-xl bg-sand/70 p-2">
                        <BookCover book={b} locale={l} />
                      </div>
                      <div className="min-w-0 pe-2">
                        <h3 className="line-clamp-3 font-bold leading-snug text-ink transition-colors group-hover:text-accent-deep">
                          {pick(b.title, l)}
                        </h3>
                        <p className="mt-1.5 text-xs text-muted">
                          {languageLabel(b.language, l)} · {pick(b.level, l)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
            </div>

            {/* related */}
            {related.length > 0 && (
              <div className="mt-16">
                <SectionTitle>{dict.pages.related}</SectionTitle>
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  {related.map((c) => (
                    <Link
                      key={c.slug}
                      href={href(l, `/courses/${c.slug}`)}
                      className="group flex items-center justify-between gap-4 rounded-2xl border border-line bg-paper p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-accent/50 hover:shadow-lg"
                    >
                      <div className="min-w-0">
                        <span className="rounded-full bg-sand px-2.5 py-1 text-xs text-ink-soft">{pick(c.level, l)}</span>
                        <p className="mt-3 truncate text-lg font-extrabold text-ink transition-colors group-hover:text-accent-deep">
                          {pick(c.title, l)}
                        </p>
                        {c.price != null && (
                          <p className="mt-1 text-sm text-muted">{formatPrice(c.price, l, dict.courses.toman)}</p>
                        )}
                      </div>
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sand text-ink transition-colors group-hover:bg-accent">
                        <Arrow />
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* ===== sticky enrolment card ===== */}
          <Reveal delay={120} className="sticky top-28 hidden self-start lg:block">
            <aside>
              <div className="overflow-hidden rounded-2xl border border-line bg-paper shadow-lg">
                <div className="h-1.5 bg-gradient-to-l from-accent to-accent-deep" />
                <div className="p-7">
                  {course.price != null && (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs text-muted">{dict.courses.price}</p>
                        {course.offer && (
                          <span className="rounded-full bg-accent px-3 py-1 text-xs font-extrabold text-slate">
                            {offerBadge(course.offer, l)}
                          </span>
                        )}
                      </div>
                      {course.offer && (
                        <p className="mt-2 text-base text-muted line-through decoration-red-500/70">
                          {nf(course.price)} {dict.courses.toman}
                        </p>
                      )}
                      <p className={`${course.offer ? "mt-0.5" : "mt-1"} text-[2rem] font-extrabold leading-tight ${course.offer ? "text-accent-deep" : "text-ink"}`}>
                        {nf(course.offer?.finalPrice ?? course.price)} <span className="text-base font-bold text-muted">{dict.courses.toman}</span>
                      </p>
                      {offerNote && <p className="mt-2 rounded-lg bg-accent-wash px-3 py-2 text-xs font-medium text-accent-deep">{offerNote}</p>}
                      {course.sessionsCount != null && (
                        <p className="mt-1 text-xs text-muted">
                          {nf(course.sessionsCount)} {dict.courses.sessions}
                        </p>
                      )}
                    </>
                  )}

                  <div className="mt-6">{cta}</div>
                  {session?.role !== "student" && (
                    <Link href={href(l, "/placement")} className="mt-3 block text-center text-sm text-ink-soft hover:text-ink hover:underline">
                      {T("نمی‌دانید کدام سطح؟ آزمون رایگان", "Not sure of your level? Free test")}
                    </Link>
                  )}

                  <ul className="mt-6 flex flex-col gap-3 border-t border-line pt-6 text-sm text-ink-soft">
                    {trust.map((x) => (
                      <li key={x} className="flex items-center gap-3">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-wash text-accent-deep">
                          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M2.5 6.5l2.2 2.2L9.5 3.8" />
                          </svg>
                        </span>
                        {x}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </aside>
          </Reveal>
        </div>
      </section>

      {/* mobile sticky enrol bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 px-5 py-3 shadow-[0_-10px_30px_-18px_rgba(43,42,45,0.4)] backdrop-blur lg:hidden">
        <div className="flex items-center gap-4">
          {course.price != null && (
            <div className="shrink-0">
              <p className="text-[0.7rem] text-muted">{dict.courses.price}</p>
              <p className="text-base font-extrabold text-ink">
                {formatPrice(course.offer?.finalPrice ?? course.price, l, dict.courses.toman)}
                {course.offer && <s className="ms-2 text-xs font-normal text-muted">{nf(course.price)}</s>}
              </p>
            </div>
          )}
          <div className="flex-1">{cta}</div>
        </div>
      </div>
    </>
  );
}
