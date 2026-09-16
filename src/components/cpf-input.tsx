"use client";

import { useState } from "react";
import { formatCpf } from "@/lib/cpf";

export function CpfInput({
  className,
  defaultValue = "",
}: {
  className: string;
  defaultValue?: string;
}) {
  const [value, setValue] = useState(() => formatCpf(defaultValue));

  return (
    <input
      className={className}
      name="cpf"
      type="text"
      inputMode="numeric"
      autoComplete="off"
      required
      minLength={14}
      maxLength={14}
      pattern={"[0-9]{3}\\.[0-9]{3}\\.[0-9]{3}-[0-9]{2}"}
      placeholder="123.456.789-00"
      title="Informe o CPF no formato 123.456.789-00"
      value={value}
      onChange={(event) => setValue(formatCpf(event.currentTarget.value))}
    />
  );
}
