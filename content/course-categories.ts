import type { CourseCategory } from "./types";

/**
 * Every course "type" to choose from when adding/editing a course — drives
 * the admin dropdown. To offer a new category: add it here AND to the
 * CourseCategory union in content/types.ts. (The homepage's discovery tiles
 * are separate, curated marketing content — see content/categories.ts —
 * and don't need to list every category here.)
 */
export const COURSE_CATEGORIES: { value: CourseCategory; fa: string; en: string }[] = [
  { value: "general", fa: "زبان عمومی", en: "General Language" },
  { value: "conversation", fa: "مکالمه", en: "Conversation" },
  { value: "vocabulary", fa: "واژگان و اصطلاحات", en: "Vocabulary & Idioms" },
  { value: "grammar", fa: "گرامر و دستور زبان", en: "Grammar" },
  { value: "listening", fa: "شنیدار و درک مطلب شنیداری", en: "Listening & Listening Comprehension" },
  { value: "reading", fa: "خواندن و درک مطلب", en: "Reading & Reading Comprehension" },
  { value: "writing", fa: "نوشتار و نگارش", en: "Writing" },
  { value: "pronunciation", fa: "تلفظ و لهجه", en: "Pronunciation & Accent" },
  { value: "communication-skills", fa: "مهارت‌های ارتباطی", en: "Communication Skills" },
  { value: "academic", fa: "زبان آکادمیک", en: "Academic English" },
  { value: "specialized", fa: "زبان تخصصی", en: "Specialized Language (ESP)" },
  { value: "business", fa: "زبان تجاری و کسب‌وکار", en: "Business Language" },
  { value: "immigration", fa: "زبان مهاجرت و زندگی در خارج از کشور", en: "Immigration & Living Abroad" },
  { value: "exam-prep", fa: "آمادگی آزمون‌های بین‌المللی", en: "International Exam Preparation" },
  { value: "entrance-exams", fa: "آمادگی آزمون‌های ورودی و استخدامی", en: "Entrance & Recruitment Exam Preparation" },
  { value: "teacher-training", fa: "تربیت مدرس زبان", en: "Language Teacher Training" },
  { value: "teacher-development", fa: "توسعه حرفه‌ای مدرسان", en: "Teacher Professional Development" },
  { value: "translation", fa: "ترجمه و مترجمی", en: "Translation & Interpreting" },
  { value: "travel", fa: "زبان سفر و گردشگری", en: "Travel & Tourism" },
  { value: "workplace", fa: "زبان کاربردی در محیط کار", en: "Workplace Language" },
  { value: "intensive", fa: "دوره‌های فشرده و کوتاه‌مدت", en: "Intensive & Short-term Courses" },
  { value: "self-study", fa: "دوره‌های خودآموز", en: "Self-study Courses" },
  { value: "kids", fa: "آموزش زبان کودکان", en: "Kids' Language Learning" },
  { value: "teens", fa: "آموزش زبان نوجوانان", en: "Teens' Language Learning" },
  { value: "adults", fa: "آموزش زبان بزرگسالان", en: "Adults' Language Learning" },
  { value: "interview-presentation", fa: "آمادگی مصاحبه و ارائه", en: "Interview & Presentation Preparation" },
  { value: "skill-based", fa: "دوره‌های تخصصی مهارت‌محور", en: "Skill-focused Specialist Courses" },
  { value: "remedial", fa: "دوره‌های تقویتی و رفع اشکال", en: "Booster & Remedial Courses" },
  { value: "placement", fa: "تعیین سطح و ارزیابی زبان", en: "Placement & Language Assessment" },
  { value: "beginner", fa: "دوره‌های آموزش زبان از صفر", en: "Beginner (From Scratch) Courses" },
  { value: "ielts", fa: "آیلتس", en: "IELTS" },
  { value: "toefl", fa: "تافل", en: "TOEFL" },
  { value: "private", fa: "خصوصی", en: "Private (one-on-one)" },
  { value: "offline", fa: "آفلاین", en: "Offline" },
];
