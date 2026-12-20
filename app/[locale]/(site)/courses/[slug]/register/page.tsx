import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, pick, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getCourseBySlug } from "@/lib/data/public";
import { getCourseIdBySlug, listEnrollableClasses } from "@/lib/data/enrollment";
import { rt } from "@/lib/registration/labels";
import { PageHero } from "@/components/layout/PageHero";
import { Reveal } from "@/components/ui/Reveal";
import { RegisterFlow } from "@/components/registration/RegisterFlow";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const course = await getCourseBySlug(slug);
  if (!course) return {};
  return { title: `${rt(locale)("registerTitle")} — ${pick(course.title, locale)}`, robots: { index: false } };
}

export default async function RegisterPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const l = locale as Locale;
  const dict = getDictionary(l);
  const t = rt(l);
  const course = await getCourseBySlug(slug);
  if (!course) notFound();

  const courseId = await getCourseIdBySlug(slug);
  const open = courseId ? await listEnrollableClasses(courseId, null, l) : [];
  const classes = open
    .filter((c) => !c.full)
    .map((c) => {
      const when =
        c.timeGroups.length > 0
          ? c.timeGroups.map((g) => `${g.days.join(l === "fa" ? "، " : ", ")} ${g.start}–${g.end}`).join(" · ")
          : (c.schedule ?? "");
      return { id: c.id, label: [when, c.teacherName].filter(Boolean).join(" — ") || (l === "fa" ? "کلاس" : "Class") };
    });

  return (
    <>
      <PageHero
        locale={l}
        homeLabel={dict.pages.breadcrumbHome}
        crumb={{ label: pick(course.title, l) }}
        label={t("courseLabel")}
        title={t("registerTitle")}
        lead={pick(course.title, l)}
      />
      <section className="section-x py-14 md:py-20">
        <div className="container-editorial container-editorial-2xl">
          <Reveal>
            <RegisterFlow locale={l} courseSlug={slug} courseTitle={pick(course.title, l)} classes={classes} />
          </Reveal>
        </div>
      </section>
    </>
  );
}
