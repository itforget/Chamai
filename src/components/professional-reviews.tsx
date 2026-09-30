import { MessageSquare, Star } from "lucide-react";
import type { Booking } from "@/modules/marketplace/types";
import { formatDay } from "@/modules/availability/engine";

export function ProfessionalReviews({ bookings }: { bookings: Booking[] }) {
  const reviews = bookings
    .filter((booking) => booking.rating !== undefined)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const average = reviews.length
    ? reviews.reduce((sum, review) => sum + (review.rating || 0), 0) /
      reviews.length
    : 0;
  return (
    <section className="grid gap-5" aria-labelledby="reviews-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-copy">Feedback dos clientes</p>
          <h2 id="reviews-title" className="ui-section-title mt-1">
            Avaliações
          </h2>
        </div>
        {reviews.length > 0 && (
          <div className="flex items-center gap-2 rounded-full bg-warning-bg px-3 py-2 text-sm font-bold text-warning-text">
            <Star size={16} fill="currentColor" />{" "}
            {average.toLocaleString("pt-BR", {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            })}{" "}
            · {reviews.length}
          </div>
        )}
      </div>
      {reviews.length ? (
        <div className="grid gap-3">
          {reviews.map((review) => (
            <article
              key={review.id}
              className="rounded-2xl border border-line bg-paper p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold text-forest">
                    {review.customerName || "Cliente"}
                  </h3>
                  <p className="mt-1 text-xs text-muted">
                    {formatDay(review.updatedAt)} · {review.serviceTitle}
                  </p>
                </div>
                <span
                  className="inline-flex items-center gap-1 text-warning-text"
                  aria-label={`${review.rating} de 5 estrelas`}
                >
                  {Array.from({ length: review.rating || 0 }, (_, index) => (
                    <Star key={index} size={15} fill="currentColor" />
                  ))}
                </span>
              </div>
              <p className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-copy">
                <MessageSquare
                  size={16}
                  className="mt-0.5 shrink-0 text-coral-dark"
                />
                {review.review || "O cliente não deixou um comentário."}
              </p>
            </article>
          ))}
        </div>
      ) : (
        <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed border-line bg-paper p-10 text-center">
          <Star size={32} className="text-muted" />
          <h3 className="font-display text-xl font-extrabold text-forest">
            As primeiras avaliações virão depois dos atendimentos
          </h3>
          <p className="max-w-lg text-sm leading-relaxed text-copy">
            Conclua bons serviços e convide seus clientes a deixarem um
            comentário. Ele aparecerá aqui.
          </p>
        </div>
      )}
    </section>
  );
}
