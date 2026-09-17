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
      className={`ui-field pr-10 hover:border-forest-3 ${className}`}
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
