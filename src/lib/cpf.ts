export function formatCpf(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  const groups = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 9)]
    .filter(Boolean)
    .join(".");
  return digits.length > 9 ? `${groups}-${digits.slice(9)}` : groups;
}
