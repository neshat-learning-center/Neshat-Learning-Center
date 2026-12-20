"use client";

import { useState } from "react";
import type { Locale } from "@/lib/i18n/config";
import { lt } from "@/lib/join/links-labels";

const SAFE_ID = /^[A-Za-z0-9_-]+$/;

/**
 * Filters every list on the teacher dashboard by class without re-rendering the server sections:
 * rows carry `data-class="<id>"`, and picking a class injects a small stylesheet that hides the rest.
 * A section left with nothing for that class shows its "nothing here" message instead of an empty box.
 */
export function ClassFilterBar({
  locale,
  classes,
  scope = "teacher-sections",
}: {
  locale: Locale;
  classes: { id: string; title: string }[];
  /** id of the wrapper element that contains the filterable sections */
  scope?: string;
}) {
  const t = lt(locale);
  const [active, setActive] = useState<string | null>(null);
  if (classes.length < 2) return null;

  const css =
    active && SAFE_ID.test(active)
      ? `#${scope} [data-class]:not([data-class="${active}"]){display:none}` +
        `#${scope} [data-filterable]:not(:has([data-class="${active}"])) > .filter-list{display:none}` +
        `#${scope} [data-filterable]:not(:has([data-class="${active}"])) > .filter-empty{display:block}`
      : "";

  const chip = (on: boolean) =>
    `shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
      on ? "border-accent bg-accent text-slate" : "border-line-strong bg-canvas text-ink hover:border-accent"
    }`;

  return (
    <div role="group" aria-label={t("filterBy")} className="-mt-6">
      {css && <style>{css}</style>}
      <p className="eyebrow">{t("filterBy")}</p>
      <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1 md:mx-0 md:flex-wrap md:px-0">
        <button type="button" aria-pressed={active === null} onClick={() => setActive(null)} className={chip(active === null)}>
          {t("filterAll")}
        </button>
        {classes.map((c) => (
          <button key={c.id} type="button" aria-pressed={active === c.id} onClick={() => setActive(c.id)} className={chip(active === c.id)}>
            {c.title}
          </button>
        ))}
      </div>
    </div>
  );
}
