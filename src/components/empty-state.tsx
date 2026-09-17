import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="grid justify-items-center gap-4 rounded-[20px] border border-line bg-paper px-5 py-10 text-center sm:px-8 sm:py-12">
      <span className="grid size-16 place-items-center rounded-2xl bg-mint text-forest">
        <Icon size={28} aria-hidden="true" />
      </span>
      <div className="max-w-lg">
        <h3 className="font-display text-xl font-extrabold leading-snug text-forest sm:text-2xl">
          {title}
        </h3>
        <p className="mt-2 text-base leading-relaxed text-copy">
          {description}
        </p>
      </div>
      {children}
    </div>
  );
}
