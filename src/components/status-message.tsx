import { CircleAlert, CircleCheckBig, Info } from "lucide-react";

export type StatusTone = "success" | "error" | "info";

const toneClass: Record<StatusTone, string> = {
  success: "bg-[#e6f0e9] text-[#3e6559]",
  error: "bg-[#f9e5df] text-[#7d3e32]",
  info: "bg-[#fff4d6] text-[#8a6510]",
};

export function StatusMessage({
  message,
  tone,
}: {
  message: string;
  tone: StatusTone;
}) {
  const Icon =
    tone === "success" ? CircleCheckBig : tone === "error" ? CircleAlert : Info;

  return (
    <p
      className={`flex items-start gap-2.5 rounded-lg p-3 text-sm ${toneClass[tone]}`}
      role={tone === "error" ? "alert" : "status"}
      aria-live="polite"
    >
      <Icon className="mt-px shrink-0" size={18} aria-hidden="true" />
      {message}
    </p>
  );
}
