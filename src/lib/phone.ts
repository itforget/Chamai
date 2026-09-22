export function formatBrazilianPhone(value: string) {
  const phone = value.replace(/\D/g, "");
  if (phone.length === 11)
    return `(${phone.slice(0, 2)}) ${phone.slice(2, 7)}-${phone.slice(7)}`;
  if (phone.length === 10)
    return `(${phone.slice(0, 2)}) ${phone.slice(2, 6)}-${phone.slice(6)}`;
  return value;
}

export function whatsappUrl(value: string) {
  return `https://wa.me/55${value.replace(/\D/g, "")}`;
}
