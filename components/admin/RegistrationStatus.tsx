"use client";

import { useState, useTransition } from "react";
import type { Locale } from "@/lib/i18n/config";
import { REG_STATUSES, rt, type RegKey } from "@/lib/registration/labels";
import { Select } from "@/components/admin/fields";
import { setRegistrationStatus } from "@/lib/actions/admin/registrations";

export function RegistrationStatus({ locale, id, status }: { locale: Locale; id: string; status: string }) {
  const t = rt(locale);
  const [value, setValue] = useState(status);
  const [pending, start] = useTransition();
  return (
    <div className={pending ? "opacity-60" : ""}>
      <Select
        value={value}
        onChange={(e) => {
          const next = e.target.value;
          setValue(next);
          start(() => setRegistrationStatus(locale, id, next));
        }}
      >
        {REG_STATUSES.map((s) => (
          <option key={s} value={s}>
            {t(`s_${s}` as RegKey)}
          </option>
        ))}
      </Select>
    </div>
  );
}
