"use client";

import { useActionState } from "react";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { Locale } from "@/lib/i18n/config";
import type { CourseRow } from "@/lib/supabase/types";
import { LANGUAGES } from "@/content/languages";
import { COURSE_CATEGORIES } from "@/content/course-categories";
import { CEFR_LEVELS } from "@/content/cefr";
import { Field, TextInput, TextArea, Select, MultiSelect, SubmitButton } from "@/components/admin/fields";
import { FileUploadField } from "@/components/admin/FileUploadField";
import { createCourse, updateCourse, type AdminFormState } from "@/lib/actions/admin/courses";

const AGE_GROUPS = [
  { value: "kids", fa: "کودکان", en: "Kids" },
  { value: "teens", fa: "نوجوانان", en: "Teens" },
  { value: "adults", fa: "بزرگسالان", en: "Adults" },
];

export function CourseForm({
  dict,
  locale,
  course,
  books,
  selectedBookIds = [],
}: {
  dict: Dictionary;
  locale: Locale;
  course?: CourseRow;
  books: { id: string; title: string }[];
  selectedBookIds?: string[];
}) {
  const action = course ? updateCourse.bind(null, locale, course.id) : createCourse.bind(null, locale);
  const [state, formAction, pending] = useActionState<AdminFormState, FormData>(action, {});
  const a = dict.admin;

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <div className="grid gap-6 sm:grid-cols-2">
        <Field label={a.titleFa}>
          <TextInput name="title_fa" required defaultValue={course?.title?.fa ?? ""} />
        </Field>
        <Field label={a.titleEn}>
          <TextInput name="title_en" dir="ltr" className="text-start" defaultValue={course?.title?.en ?? ""} />
        </Field>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field label={a.language}>
          <Select name="language" required defaultValue={course?.language ?? ""}>
            <option value="" disabled>
              {a.language}
            </option>
            {LANGUAGES.map((lang) => (
              <option key={lang.value} value={lang.value}>
                {lang[locale]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={a.category}>
          <Select name="category" required defaultValue={course?.category ?? "general"}>
            {COURSE_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c[locale]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field label={a.levelFa}>
          <TextInput name="level_fa" defaultValue={course?.level?.fa ?? ""} />
        </Field>
        <Field label={a.levelEn}>
          <TextInput name="level_en" dir="ltr" className="text-start" defaultValue={course?.level?.en ?? ""} />
        </Field>
      </div>

      <Field label={a.levelCode} note={a.levelCodeNote}>
        <Select name="level_code" dir="ltr" defaultValue={course?.level_code ?? ""}>
          <option value="">—</option>
          {CEFR_LEVELS.map((level) => (
            <option key={level} value={level}>
              {level}
            </option>
          ))}
        </Select>
      </Field>

      <Field label={a.ageGroup}>
        <MultiSelect
          name="age_group"
          options={AGE_GROUPS.map((g) => ({ value: g.value, label: g[locale] }))}
          defaultValues={(course?.age_group ?? "").split(",").map((s) => s.trim()).filter(Boolean)}
        />
      </Field>

      {books.length > 0 && (
        <Field label={a.books}>
          <MultiSelect
            name="book_ids"
            options={books.map((b) => ({ value: b.id, label: b.title }))}
            defaultValues={selectedBookIds}
            placeholder={a.noBooksSelected}
            searchPlaceholder={a.searchBooks}
          />
        </Field>
      )}

      <div className="grid gap-6 sm:grid-cols-2">
        <Field label={a.price}>
          <TextInput name="price" type="number" min={0} dir="ltr" className="text-start" defaultValue={course?.price ?? ""} />
        </Field>
        <Field label={a.sessionsCount}>
          <TextInput
            name="sessions_count"
            type="number"
            min={0}
            dir="ltr"
            className="text-start"
            defaultValue={course?.sessions_count ?? ""}
          />
        </Field>
      </div>

      <FileUploadField
        bucket="books"
        pathPrefix={`courses/${course?.id ?? "new"}/hero`}
        accept="image/*"
        hiddenInputName="cover_url"
        currentUrl={course?.cover_url}
        previewAsImage
        label={locale === "fa" ? "تصویر صفحهٔ دوره (اختیاری)" : "Course page picture (optional)"}
        chooseLabel={a.chooseFile}
        changeLabel={a.changeFile}
        removeLabel={a.removePicture}
        uploadingLabel={a.uploading}
      />
      <p className="-mt-4 text-xs text-muted">
        {locale === "fa"
          ? "اگر تصویری انتخاب نکنید و برای دوره کتاب تعیین شده باشد، تصویر جلد کتاب نمایش داده می‌شود."
          : "If left empty and the course has a book, the book's cover is shown automatically."}
      </p>

      <Field label={a.summaryFa}>
        <TextArea name="summary_fa" rows={3} defaultValue={course?.summary?.fa ?? ""} />
      </Field>
      <Field label={a.summaryEn}>
        <TextArea name="summary_en" dir="ltr" className="text-start" rows={3} defaultValue={course?.summary?.en ?? ""} />
      </Field>

      <Field label="Slug" note="/courses/…">
        <TextInput name="slug" dir="ltr" className="text-start" defaultValue={course?.slug ?? ""} placeholder="english-conversation-adults" />
      </Field>

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      <SubmitButton pending={pending}>{pending ? a.saving : a.save}</SubmitButton>
    </form>
  );
}
