import type { ComponentProps } from "react";
import type { ServiceGroup, ServiceType } from "@/modules/marketplace/types";

type ServiceSelectProps = Omit<
  ComponentProps<"select">,
  "onChange" | "value"
> & {
  includeAll?: boolean;
  onValueChange: (value: ServiceType | "all") => void;
  serviceGroups: ServiceGroup[];
  value: ServiceType | "all";
};

export function ServiceSelect({
  className = "",
  includeAll = false,
  onValueChange,
  serviceGroups,
  value,
  ...props
}: ServiceSelectProps) {
  return (
    <select
      {...props}
      className={`min-h-11 w-full appearance-none rounded-lg border border-line bg-paper px-3 py-2.5 pr-10 text-ink outline-none transition hover:border-forest-3 focus:border-forest-3 focus:ring-3 focus:ring-forest-3/15 disabled:cursor-not-allowed disabled:bg-cream-2 disabled:text-muted ${className}`}
      value={value}
      onChange={(event) =>
        onValueChange(event.target.value as ServiceType | "all")
      }
    >
      {includeAll && <option value="all">Todos os serviços</option>}
      {serviceGroups.map((group) => (
        <optgroup key={group.id} label={group.label}>
          {group.services.map((service) => (
            <option key={service.id} value={service.id}>
              {service.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
