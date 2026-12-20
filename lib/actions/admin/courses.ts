"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";
import type { Locale } from "@/lib/i18n/config";

export type AdminFormState = { error?: string };

function readCourseFields(formData: FormData) {
  const title_fa = String(formData.get("title_fa") ?? "").trim();
  const title_en = String(formData.get("title_en") ?? "").trim();
  const price = String(formData.get("price") ?? "").trim();
  const sessionsCount = String(formData.get("sessions_count") ?? "").trim();

  return {
    slug: String(formData.get("slug") ?? "").trim() || slugify(title_en || title_fa),
    title: { fa: title_fa, en: title_en },
    language: String(formData.get("language") ?? "").trim(),
    category: String(formData.get("category") ?? "general").trim(),
    level: {
      fa: String(formData.get("level_fa") ?? "").trim(),
      en: String(formData.get("level_en") ?? "").trim(),
    },
    level_code: String(formData.get("level_code") ?? "").trim() || null,
    age_group: formData.getAll("age_group").map(String).filter(Boolean).join(",") || null,
    summary: {
      fa: String(formData.get("summary_fa") ?? "").trim(),
      en: String(formData.get("summary_en") ?? "").trim(),
    },
    ...((): { discount_percent: number | null; discount_amount: number | null } => {
      const kind = String(formData.get("discount_kind") ?? "percent");
      const n = Number(String(formData.get("discount_value") ?? "").replace(/[,٬\s]/g, "").trim());
      if (!Number.isFinite(n) || n <= 0) return { discount_percent: null, discount_amount: null };
      return kind === "amount"
        ? { discount_percent: null, discount_amount: Math.round(n) }
        : { discount_percent: n <= 99 ? Math.round(n) : null, discount_amount: null };
    })(),
    discount_ends_at: String(formData.get("discount_ends_at") ?? "").trim() || null,
    cover_url: String(formData.get("cover_url") ?? "").trim() || null,
    price: price ? Number(price) : null,
    sessions_count: sessionsCount ? Number(sessionsCount) : null,
  };
}

/** Returns an error message on failure instead of swallowing it — a silent
 * failure here used to look identical to "no books were ever selected". */
async function syncCourseBooks(courseId: string, formData: FormData): Promise<string | null> {
  const supabase = await createClient();
  const bookIds = formData.getAll("book_ids").map(String);
  const { error: deleteError } = await supabase.from("course_books").delete().eq("course_id", courseId);
  if (deleteError) return deleteError.message;
  if (bookIds.length > 0) {
    const { error: insertError } = await supabase
      .from("course_books")
      .insert(bookIds.map((book_id) => ({ course_id: courseId, book_id })));
    if (insertError) return insertError.message;
  }
  return null;
}

export async function createCourse(
  locale: Locale,
  _prev: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("courses").insert(readCourseFields(formData)).select("id").single();
  if (error) return { error: error.message };
  const booksError = await syncCourseBooks(data.id, formData);
  revalidatePath(`/${locale}/dashboard/admin/courses`);
  if (booksError) return { error: booksError };
  redirect(`/${locale}/dashboard/admin/courses/${data.id}/edit`);
}

export async function updateCourse(
  locale: Locale,
  id: string,
  _prev: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  const supabase = await createClient();
  const fields = readCourseFields(formData);
  const { error } = await supabase.from("courses").update(fields).eq("id", id);
  if (error) return { error: error.message };
  const booksError = await syncCourseBooks(id, formData);
  revalidatePath(`/${locale}/dashboard/admin/courses`);
  revalidatePath(`/${locale}/courses/${fields.slug}`);
  if (booksError) return { error: booksError };
  redirect(`/${locale}/dashboard/admin/courses/${id}/edit`);
}

export async function deleteCourse(locale: Locale, id: string): Promise<void> {
  const supabase = await createClient();
  await supabase.from("courses").delete().eq("id", id);
  revalidatePath(`/${locale}/dashboard/admin/courses`);
  redirect(`/${locale}/dashboard/admin/courses`);
}
