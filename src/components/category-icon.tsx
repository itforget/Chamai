import {
  Car,
  CookingPot,
  Dog,
  Drill,
  GraduationCap,
  Hammer,
  HeartPulse,
  House,
  PartyPopper,
  Scissors,
  Sparkles,
  Trees,
} from "lucide-react";
import type { Category } from "@/modules/marketplace/types";

const icons = {
  limpeza_organizacao: Sparkles,
  cuidados_saude: HeartPulse,
  alimentacao: CookingPot,
  reparos_construcao: Hammer,
  instalacoes_tecnologia: Drill,
  jardim_piscina: Trees,
  beleza_bem_estar: Scissors,
  aulas: GraduationCap,
  pets: Dog,
  eventos: PartyPopper,
  transporte_automotivo: Car,
} as const;

export function CategoryIcon({
  category,
  size = 24,
}: {
  category: Category;
  size?: number;
}) {
  const Icon = icons[category as keyof typeof icons] ?? House;
  return <Icon size={size} strokeWidth={1.6} aria-hidden="true" />;
}
