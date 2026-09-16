import Image from "next/image";
import { ArrowRight, Check, Clock3, Heart, MapPin, Star } from "lucide-react";
import {
  durationLabel,
  formatDay,
  formatTime,
  money,
} from "@/modules/availability/engine";
import type { Professional } from "@/modules/marketplace/types";

export function ProfessionalCard({
  pro,
  slots,
  serviceName,
  day,
  neighborhood,
  neighborhoodCount,
  favorite,
  onFavorite,
  onBook,
  onGallery,
}: {
  pro: Professional;
  slots: string[];
  serviceName: string;
  day: string;
  neighborhood: string;
  neighborhoodCount: number;
  favorite: boolean;
  onFavorite: () => void;
  onBook: (slot?: string) => void;
  onGallery: () => void;
}) {
  const gallery = pro.gallery || [];
  const buttonFocus =
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-3 focus-visible:ring-offset-2";

  return (
    <article
      aria-labelledby={`professional-card-${pro.id}`}
      className="flex min-w-0 flex-col rounded-2xl border border-line bg-paper p-5 shadow-soft transition-colors hover:border-forest-3/50"
    >
      <div className="flex items-start gap-3">
        <div className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-mint font-display text-xl font-extrabold text-forest">
          {pro.avatarUrl ? (
            <Image
              src={pro.avatarUrl}
              alt={`Foto de ${pro.name}`}
              fill
              sizes="64px"
              className="object-cover"
            />
          ) : (
            pro.initials
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h3
            id={`professional-card-${pro.id}`}
            className="font-display text-lg font-extrabold leading-snug text-forest wrap-break-word"
          >
            {pro.name}
          </h3>
          <p className="mt-1 text-sm font-bold leading-snug text-forest-3">
            {serviceName}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1 text-sm text-copy">
            <Star
              aria-hidden="true"
              size={14}
              className="shrink-0 text-[#946715]"
              fill={pro.reviewCount ? "currentColor" : "none"}
            />
            {pro.reviewCount ? (
              <>
                <span className="font-bold text-forest">
                  {new Intl.NumberFormat("pt-BR", {
                    maximumFractionDigits: 1,
                    minimumFractionDigits: 1,
                  }).format(pro.rating)}
                </span>
                <span>
                  ({pro.reviewCount}{" "}
                  {pro.reviewCount === 1 ? "avaliação" : "avaliações"})
                </span>
              </>
            ) : (
              <span>Novo no Chamaí</span>
            )}
          </div>
        </div>
        <button
          type="button"
          className={`grid size-11 shrink-0 place-items-center rounded-full border bg-paper transition-colors hover:bg-mint ${buttonFocus} ${favorite ? "border-coral-dark text-coral-dark" : "border-line text-copy"}`}
          aria-label={`${favorite ? "Remover" : "Adicionar"} ${pro.name} ${favorite ? "dos" : "aos"} favoritos`}
          aria-pressed={favorite}
          onClick={onFavorite}
        >
          <Heart
            aria-hidden="true"
            size={19}
            fill={favorite ? "currentColor" : "none"}
          />
        </button>
      </div>
      <div className="my-4 flex flex-wrap items-center justify-between gap-2 border-y border-line py-3">
        <div>
          <strong className="font-display text-2xl font-extrabold tracking-tight text-forest tabular-nums">
            {money(pro.price)}
          </strong>
          <span className="ml-1 text-sm text-copy">
            {pro.duration === 480
              ? "/ dia"
              : `/ ${durationLabel(pro.duration)}`}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-mint px-2.5 py-1 text-xs font-bold text-forest">
          <Check aria-hidden="true" size={13} />
          Disponível
        </span>
      </div>
      <p className="line-clamp-2 text-sm leading-relaxed text-copy">
        {pro.title.split(" · ")[0]}
      </p>
      <details className="group relative mt-3 max-w-full text-sm text-copy">
        <summary
          className={`flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-lg text-left ${buttonFocus} [&::-webkit-details-marker]:hidden`}
        >
          <MapPin aria-hidden="true" className="shrink-0" size={15} />
          <span className="min-w-0 truncate">
            {neighborhood !== "all"
              ? `Atende em ${neighborhood}`
              : pro.neighborhoods.length === neighborhoodCount
                ? "Atende em todo o DF"
                : `${pro.neighborhoods.slice(0, 2).join(" · ")}${pro.neighborhoods.length > 2 ? ` +${pro.neighborhoods.length - 2} regiões` : ""}`}
          </span>
        </summary>
        <div className="mt-1 rounded-lg border border-line bg-cream p-3 text-xs leading-relaxed">
          <strong className="text-forest">Regiões de atendimento</strong>
          <p className="mt-1">{pro.neighborhoods.join(" · ")}</p>
        </div>
      </details>
      {gallery.length ? (
        <button
          type="button"
          aria-label={`Ver fotos dos trabalhos de ${pro.name}`}
          onClick={onGallery}
          className={`mt-3 rounded-lg text-left ${buttonFocus}`}
        >
          <span
            className={`grid gap-2 ${gallery.length === 1 ? "grid-cols-1" : gallery.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}
          >
            {gallery.slice(0, 3).map((image) => (
              <span
                key={image.id}
                className="relative aspect-4/3 overflow-hidden rounded-lg bg-cream"
              >
                <Image
                  src={image.url}
                  alt={`Trabalho realizado por ${pro.name}`}
                  fill
                  sizes={
                    gallery.length === 1
                      ? "(max-width: 768px) calc(100vw - 80px), 350px"
                      : gallery.length === 2
                        ? "(max-width: 768px) 43vw, 180px"
                        : "(max-width: 768px) 27vw, 120px"
                  }
                  className="object-cover"
                />
              </span>
            ))}
          </span>
          <span className="mt-2 inline-flex min-h-8 items-center gap-1 text-xs font-bold text-forest">
            Ver{" "}
            {gallery.length === 1
              ? "foto do trabalho"
              : `as ${gallery.length} fotos`}
            <ArrowRight aria-hidden="true" size={14} />
          </span>
        </button>
      ) : null}
      <div className="mt-auto pt-5">
        <p className="flex items-center gap-1.5 text-xs font-bold text-copy">
          <Clock3 aria-hidden="true" size={14} />
          {pro.duration === 480 ? "Disponível em " : "Horários em "}
          {formatDay(day)}
        </p>
        <div className="mb-4 mt-3 flex flex-wrap gap-2">
          {pro.duration === 480 ? (
            <button
              type="button"
              className={`min-h-11 rounded-lg border border-line bg-cream px-3 text-sm font-bold text-forest transition-colors hover:border-forest-3 hover:bg-mint ${buttonFocus}`}
              onClick={() => onBook()}
            >
              Escolher este dia
            </button>
          ) : (
            slots.slice(0, 3).map((slot) => (
              <button
                type="button"
                key={slot}
                className={`min-h-11 rounded-lg border border-line bg-cream px-3 text-sm font-bold text-forest transition-colors hover:border-forest-3 hover:bg-mint ${buttonFocus}`}
                aria-label={`Agendar com ${pro.name} às ${formatTime(slot)}`}
                onClick={() => onBook(slot)}
              >
                {formatTime(slot)}
              </button>
            ))
          )}
          {pro.duration !== 480 && slots.length > 3 && (
            <button
              type="button"
              className={`min-h-11 rounded-lg border border-dashed border-line px-3 text-sm font-bold text-copy transition-colors hover:bg-mint ${buttonFocus}`}
              aria-label={`Ver mais ${slots.length - 3} ${slots.length === 4 ? "horário" : "horários"} de ${pro.name}`}
              onClick={() => onBook()}
            >
              +{slots.length - 3}
            </button>
          )}
        </div>
        <button
          type="button"
          className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-coral px-4 py-3 font-bold text-ink transition-colors hover:bg-[#f58c6c] ${buttonFocus}`}
          onClick={() => onBook()}
        >
          Ver e agendar
          <ArrowRight aria-hidden="true" size={18} />
        </button>
      </div>
    </article>
  );
}
