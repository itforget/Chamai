import type { ReactNode } from "react";

export type StatusBadgeTone = "success" | "warning" | "info" | "error";

const toneClass: Record<StatusBadgeTone, string> = {
  success: "ui-status-success",
  warning: "ui-status-warning",
  info: "ui-status-info",
  error: "ui-status-error",
};

export function StatusBadge({
  children,
  tone,
}: {
  children: ReactNode;
  tone: StatusBadgeTone;
}) {
  return <span className={`ui-badge ${toneClass[tone]}`}>{children}</span>;
}
