"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Locale } from "@/lib/i18n/config";

export type HomeworkFormState = { error?: string; success?: boolean };

const MSG = {
  title: ["عنوان تکلیف را بنویس.", "Please enter a title."],
  file: ["فایل واردشده درست نیست.", "That file reference isn't valid."],
  grade: ["نمره باید عددی بین ۰ تا ۱۰۰ باشد.", "The grade must be a number from 0 to 100."],
  notEnrolled: ["این زبان‌آموز عضو این کلاس نیست.", "This student isn't enrolled in the class."],
  denied: ["اجازه‌ی این کار را نداری.", "You're not allowed to do that."],
  generic: ["ذخیره نشد؛ دوباره تلاش کن.", "Couldn't save — please try again."],
} as const;
const say = (l: Locale, k: keyof typeof MSG) => MSG[k][l === "fa" ? 0 : 1];
const friendly = (l: Locale, m: string) => (/row-level security|permission|not allowed/i.test(m) ? say(l, "denied") : say(l, "generic"));
/** a storage path inside this class's folder, or an http(s) link — nothing else (no javascript: etc.) */
const okFileRef = (ref: string, classId: string) => ref === "" || /^https?:\/\//i.test(ref) || ref.startsWith(`${classId}/`);

/** Teacher creates a homework assignment for one of their own classes. */
export async function createHomework(
  locale: Locale,
  classId: string,
  _prev: HomeworkFormState,
  formData: FormData,
): Promise<HomeworkFormState> {
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const fileUrl = String(formData.get("file_url") ?? "").trim();
  const dueDate = String(formData.get("due_date") ?? "").trim();
  if (!title || title.length > 200) return { error: say(locale, "title") };
  if (!okFileRef(fileUrl, classId)) return { error: say(locale, "file") };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "not-authenticated" };

  const { error } = await supabase.from("homeworks").insert({
    class_id: classId,
    teacher_id: user.id,
    title,
    description: description || null,
    file_url: fileUrl || null,
    due_date: dueDate || null,
  });
  if (error) return { error: friendly(locale, error.message) };

  revalidatePath(`/${locale}/dashboard/classes/${classId}`);
  return { success: true };
}

/** Removes the homework row; also removes the underlying storage object when
 * the teacher attached an uploaded file (path-only, not an external link). */
export async function deleteHomework(locale: Locale, classId: string, homeworkId: string, fileUrl: string | null): Promise<void> {
  const supabase = await createClient();
  await supabase.from("homeworks").delete().eq("id", homeworkId);
  if (fileUrl && !fileUrl.startsWith("http")) {
    await supabase.storage.from("homework").remove([fileUrl]);
  }
  revalidatePath(`/${locale}/dashboard/classes/${classId}`);
}

/** Student submits (or re-submits) their work for a homework assignment. */
export async function submitHomework(
  locale: Locale,
  homeworkId: string,
  _prev: HomeworkFormState,
  formData: FormData,
): Promise<HomeworkFormState> {
  const fileUrl = String(formData.get("file_url") ?? "").trim();
  if (!fileUrl) return { error: say(locale, "file") };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "not-authenticated" };
  // a student's file must sit in their own folder:  <class>/submissions/<me>/…
  if (!/^[0-9a-f-]{36}\/submissions\//i.test(fileUrl) && !/^https?:\/\//i.test(fileUrl)) return { error: say(locale, "file") };
  if (!/^https?:\/\//i.test(fileUrl) && fileUrl.split("/")[2] !== user.id) return { error: say(locale, "file") };

  const { error } = await supabase
    .from("homework_submissions")
    .upsert(
      { homework_id: homeworkId, student_id: user.id, file_url: fileUrl, submitted_at: new Date().toISOString() },
      { onConflict: "homework_id,student_id" },
    );
  if (error) return { error: friendly(locale, error.message) };

  revalidatePath(`/${locale}/dashboard`);
  return { success: true };
}

/** Teacher grades one student's submission (creating the submission row first
 * if the student hadn't uploaded anything yet — e.g. an in-person hand-in). */
export async function gradeSubmission(
  locale: Locale,
  homeworkId: string,
  studentId: string,
  _prev: HomeworkFormState,
  formData: FormData,
): Promise<HomeworkFormState> {
  const gradeRaw = String(formData.get("grade") ?? "").trim();
  const feedback = String(formData.get("feedback") ?? "").trim();
  const grade = gradeRaw === "" ? null : Number(gradeRaw);
  if (grade !== null && (!Number.isFinite(grade) || grade < 0 || grade > 100)) return { error: say(locale, "grade") };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "not-authenticated" };

  // grade only students who are actually in this homework's class
  const { data: hw } = await supabase.from("homeworks").select("class_id").eq("id", homeworkId).maybeSingle();
  if (!hw) return { error: say(locale, "denied") };
  const { data: enr } = await supabase
    .from("enrollments")
    .select("id")
    .eq("class_id", hw.class_id)
    .eq("student_id", studentId)
    .maybeSingle();
  if (!enr) return { error: say(locale, "notEnrolled") };

  const { error } = await supabase.from("homework_submissions").upsert(
    {
      homework_id: homeworkId,
      student_id: studentId,
      grade,
      feedback: feedback || null,
      graded_at: new Date().toISOString(),
      graded_by: user.id,
    },
    { onConflict: "homework_id,student_id" },
  );
  if (error) return { error: friendly(locale, error.message) };

  revalidatePath(`/${locale}/dashboard/homework/${homeworkId}`);
  revalidatePath(`/${locale}/dashboard`);
  return { success: true };
}
