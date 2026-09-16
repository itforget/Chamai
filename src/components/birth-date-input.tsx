"use client";

import { useState } from "react";
import { birthDateToIso, formatBirthDate } from "@/lib/birth-date";

export function BirthDateInput({
  className,
  defaultValue = "",
}: {
  className: string;
  defaultValue?: string;
}) {
  const [value, setValue] = useState(() => formatBirthDate(defaultValue));

  return (
    <>
      <input
        className={className}
        name="birthDateDisplay"
        type="text"
        inputMode="numeric"
        autoComplete="bday"
        placeholder="DD/MM/AAAA"
        title="Informe a data no formato DD/MM/AAAA"
        pattern="[0-9]{2}/[0-9]{2}/[0-9]{4}"
        maxLength={10}
        required
        value={value}
        onChange={(event) => {
          const formatted = formatBirthDate(event.currentTarget.value);
          setValue(formatted);
          event.currentTarget.setCustomValidity(
            formatted.length === 10 && !birthDateToIso(formatted)
              ? "Informe uma data de nascimento válida no formato DD/MM/AAAA."
              : "",
          );
        }}
      />
      <input type="hidden" name="birthDate" value={birthDateToIso(value)} />
    </>
  );
}
