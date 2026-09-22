import { CircleAlert, CircleCheckBig, Info } from "lucide-react";

export type StatusTone = "success" | "error" | "info";

const toneClass: Record<StatusTone, string> = {
  success: "ui-status-success",
  error: "ui-status-error",
  info: "ui-status-warning",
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
      className={`flex items-start gap-3 rounded-xl border border-current/15 p-4 text-sm leading-relaxed ${toneClass[tone]}`}
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
    >
      <Icon className="mt-px shrink-0" size={18} aria-hidden="true" />
      <span className="min-w-0 wrap-break-word">{message}</span>
    </p>
  );
}
