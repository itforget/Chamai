"use client";

import { useState } from "react";
import { Check, Link2, Pencil, UserRound } from "lucide-react";
import type {
  Professional,
  Schedule,
  Viewer,
} from "@/modules/marketplace/types";

export function ProfessionalProfileChecklist({
  viewer,
  services,
  schedules,
  onEdit,
}: {
  viewer: Viewer;
  services: Professional[];
  schedules: Schedule[];
  onEdit?: () => void;
}) {
  const regions = new Set(services.flatMap((service) => service.neighborhoods));
  const checks = [
    {
      label: "Dados de contato",
      done: Boolean(viewer.phone && viewer.birthDate),
    },
    { label: "Foto do perfil", done: Boolean(services[0]?.avatarUrl) },
    {
      label: "Serviço publicado",
      done: services.some((service) => service.status === "active"),
    },
    {
      label: "Horários configurados",
      done: schedules.some(
        (schedule) => schedule.professionalId === viewer.professionalId,
      ),
    },
    { label: "Regiões escolhidas", done: regions.size > 0 },
    {
      label: "Fotos no portfólio",
      done: services.some((service) => (service.gallery?.length || 0) > 0),
    },
  ];
  const [copied, setCopied] = useState(false);
  const done = checks.filter((item) => item.done).length;
  const percent = Math.round((done / checks.length) * 100);

  return (
    <section
      className="grid gap-4 rounded-2xl border border-line bg-paper p-5 shadow-soft"
      aria-labelledby="profile-checklist-title"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-mint text-forest">
            <UserRound size={18} aria-hidden="true" />
          </span>
          <div>
            <h2
              id="profile-checklist-title"
              className="font-display text-lg font-extrabold text-forest"
            >
              Deixe seu perfil pronto para receber clientes
            </h2>
            <p className="mt-1 text-sm text-copy">
              {done} de {checks.length} itens concluídos · {percent}% completo
            </p>
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className="ui-button ui-button-secondary min-h-10 px-3 py-2"
            onClick={async () => {
              await navigator.clipboard.writeText(
                `${window.location.origin}/?q=${encodeURIComponent(services[0]?.name || viewer.name)}`,
              );
              setCopied(true);
              window.setTimeout(() => setCopied(false), 2000);
            }}
          >
            <Link2 size={15} />{" "}
            {copied ? "Link copiado" : "Compartilhar perfil"}
          </button>
          {onEdit && (
            <button
              type="button"
              className="ui-button ui-button-secondary min-h-10 px-3 py-2"
              onClick={onEdit}
            >
              <Pencil size={15} /> Editar perfil
            </button>
          )}
        </div>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-cream"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Perfil ${percent}% completo`}
      >
        <div
          className="h-full rounded-full bg-forest transition-all"
          style={{ width: `${percent}%` }}
        />
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {checks.map((item) => (
          <li
            key={item.label}
            className={`flex items-center gap-2 text-sm ${item.done ? "text-forest" : "text-muted"}`}
          >
            <Check
              size={16}
              className={item.done ? "text-forest-3" : "text-muted"}
              aria-hidden="true"
            />
            {item.label}
          </li>
        ))}
      </ul>
    </section>
  );
}
