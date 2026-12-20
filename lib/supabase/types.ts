import type { Localized } from "@/lib/i18n/config";

/**
 * Hand-authored database types mirroring supabase/migrations/0001_init.sql.
 * Regenerate with `supabase gen types typescript` once the CLI is connected.
 */
export type Role = "admin" | "teacher" | "student";
export type ClassMode = "online" | "offline" | "both";
export type ClassStatus = "upcoming" | "active" | "finished" | "cancelled";
export type AttendanceStatus = "present" | "absent" | "late" | "excused";
export type MaterialKind = "pdf" | "document" | "audio" | "video" | "link";

export interface Profile {
  id: string;
  role: Role;
  slug: string | null;
  full_name: string | null;
  /** English name/transliteration — optional, falls back to full_name when blank */
  full_name_en: string | null;
  avatar_url: string | null;
  phone: string | null;
  bio: Localized | null;
  languages: Localized | null;
  specialty: Localized | null;
  created_at: string;
}

export interface CourseRow {
  id: string;
  slug: string;
  title: Localized;
  /** the real language taught: english/german/turkish */
  language: string;
  /** course "type" — general/conversation/ielts/kids/teacher-training */
  category: string;
  level: Localized | null;
  /** CEFR tag (A1-C2), optional — lets the placement test suggest this
   * course to test takers at that level. Independent of the free-text
   * `level` above, which is just display copy. */
  level_code: string | null;
  age_group: string | null;
  cover_url: string | null;
  summary: Localized | null;
  price: number | null;
  discount_percent: number | null;
  discount_amount: number | null;
  discount_ends_at: string | null;
  sessions_count: number | null;
  created_at: string;
}

export interface ClassRow {
  id: string;
  course_id: string | null;
  teacher_id: string | null;
  title: string;
  /** English rendering of `title` (auto-built alongside it) — optional,
   * falls back to `title` when blank */
  title_en: string | null;
  classroom: string | null;
  /** The days the class meets on — the source of truth for the schedule. */
  schedule_days: string[] | null;
  /** One { day, start, end } per meeting day — the source of truth for per-day times (see lib/schedule.ts). */
  schedule_slots: { day: string; start: string; end: string }[] | null;
  /** Persian display text derived from `schedule_days` on save, e.g. "شنبه، دوشنبه" */
  schedule: string | null;
  /** English display text derived from `schedule_days` on save, e.g. "Sat, Mon" */
  schedule_en: string | null;
  mode: ClassMode;
  /** the calendar date the class begins, e.g. "2026-01-10" */
  start_date: string | null;
  /** the time of day a session starts/ends, e.g. "18:00:00" — together the
   * range (e.g. 16:00–17:30) is "the time of the class" */
  start_time: string | null;
  end_time: string | null;
  status: ClassStatus;
  online_meeting_url: string | null;
  capacity: number | null;
  created_at: string;
}

export interface Enrollment {
  id: string;
  student_id: string;
  class_id: string;
  level: string | null;
  progress: number | null;
  created_at: string;
}

export interface Attendance {
  id: string;
  enrollment_id: string;
  session_date: string;
  status: AttendanceStatus;
}

export interface Material {
  id: string;
  class_id: string | null;
  uploaded_by: string | null;
  title: string;
  kind: MaterialKind;
  url: string;
  created_at: string;
}

export interface HomeworkRow {
  id: string;
  class_id: string;
  teacher_id: string;
  title: string;
  description: string | null;
  file_url: string | null;
  due_date: string | null;
  created_at: string;
}

export interface HomeworkSubmissionRow {
  id: string;
  homework_id: string;
  student_id: string;
  file_url: string | null;
  submitted_at: string | null;
  grade: number | null;
  feedback: string | null;
  graded_at: string | null;
  graded_by: string | null;
  created_at: string;
}

export interface Announcement {
  id: string;
  class_id: string | null;
  author_id: string | null;
  title: string;
  body: string | null;
  audience: Role | "all";
  created_at: string;
}

export interface BookRow {
  id: string;
  slug: string;
  title: Localized;
  language: string | null;
  level: Localized | null;
  kind: Localized | null;
  description: Localized | null;
  cover_url: string | null;
  file_url: string | null;
  created_at: string;
}

export interface BlogPostRow {
  id: string;
  slug: string;
  title: Localized;
  category: Localized | null;
  excerpt: Localized | null;
  body: Localized | null;
  min_read: number | null;
  cover_url: string | null;
  published: boolean;
  created_at: string;
}

export interface Lead {
  id: string;
  kind: "placement" | "contact";
  name: string;
  phone: string;
  email: string | null;
  language: string | null;
  level: string | null;
  message: string | null;
  contacted: boolean;
  created_at: string;
}

export interface PlacementAnswer {
  questionId: string;
  selectedIndex: number;
  correct: boolean;
}

export interface PlacementAttempt {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  locale: string;
  /** null until the quiz step is finished — a row can exist from just the
   * info step alone, so a drop-off is still a usable lead. */
  score: number | null;
  total: number | null;
  level_code: string | null;
  answers: PlacementAnswer[] | null;
  student_id: string | null;
  reviewed: boolean;
  created_at: string;
}

export interface Database {
  public: {
    Tables: {
      profiles: { Row: Profile };
      courses: { Row: CourseRow };
      classes: { Row: ClassRow };
      enrollments: { Row: Enrollment };
      attendance: { Row: Attendance };
      materials: { Row: Material };
      homeworks: { Row: HomeworkRow };
      homework_submissions: { Row: HomeworkSubmissionRow };
      announcements: { Row: Announcement };
      books: { Row: BookRow };
      blog_posts: { Row: BlogPostRow };
      leads: { Row: Lead };
      placement_attempts: { Row: PlacementAttempt };
    };
  };
}

export interface PaymentSettings {
  bank_name: string | null;
  card_number: string | null;
  holder_name: string | null;
  sheba: string | null;
  receipt_phone: string | null;
  note_fa: string | null;
  note_en: string | null;
}

export interface CourseRegistration {
  id: string;
  reference: string;
  course_id: string | null;
  course_title: string | null;
  class_id: string | null;
  name: string;
  phone: string;
  email: string | null;
  notes: string | null;
  amount: number | null;
  locale: string;
  status: "new" | "test" | "details" | "paid_claimed" | "confirmed" | "cancelled";
  admin_note: string | null;
  created_at: string;
  updated_at: string;
}
