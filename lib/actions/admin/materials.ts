"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Locale } from "@/lib/i18n/config";
import type { MaterialKind } from "@/lib/supabase/types";

export type AdminFormState = { error?: string };

export async function createMaterial(
  locale: Locale,
  classId: string,
  _prev: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  const title = String(formData.get("title") ?? "").trim();
  const kind = String(formData.get("kind") ?? "pdf") as MaterialKind;
  const url = String(formData.get("url") ?? "").trim();
  const KINDS: MaterialKind[] = ["pdf", "document", "audio", "video", "link"];
  const bi = (fa: string, en: string) => (locale === "fa" ? fa : en);
  if (!title || !url) return { error: bi("عنوان و فایل یا لینک را وارد کن.", "Please add a title and a file or link.") };
  if (!KINDS.includes(kind)) return { error: bi("نوع فایل درست نیست.", "Invalid file type.") };
  // a link must be http(s); an uploaded file must live in this class's folder — nothing else (no javascript: URLs)
  if (!/^https?:\/\//i.test(url) && !url.startsWith(`${classId}/`)) return { error: bi("لینک یا فایل درست نیست.", "That link or file isn't valid.") };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { error } = await supabase
    .from("materials")
    .insert({ class_id: classId, title, kind, url, uploaded_by: user?.id ?? null });
  if (error) {
    return { error: /row-level security|permission/i.test(error.message) ? bi("اجازه‌ی افزودن فایل به این کلاس را نداری.", "You're not allowed to add files to this class.") : bi("ذخیره نشد؛ دوباره تلاش کن.", "Couldn't save — please try again.") };
  }

  // used from both the admin class-edit page and the teacher's own class page
  revalidatePath(`/${locale}/dashboard/admin/classes/${classId}/edit`);
  revalidatePath(`/${locale}/dashboard/classes/${classId}`);
  return {};
}

/** Removes the DB row; also removes the underlying storage object when the
 * material is an uploaded file (path-only, not an external link). */
export async function deleteMaterial(
  locale: Locale,
  classId: string,
  materialId: string,
  path: string,
): Promise<void> {
  const supabase = await createClient();
  await supabase.from("materials").delete().eq("id", materialId);

  if (path && !path.startsWith("http")) {
    await supabase.storage.from("materials").remove([path]);
  }

  revalidatePath(`/${locale}/dashboard/admin/classes/${classId}/edit`);
  revalidatePath(`/${locale}/dashboard/classes/${classId}`);
}
